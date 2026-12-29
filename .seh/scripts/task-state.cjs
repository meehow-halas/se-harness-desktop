"use strict";

// The logic of set-status and close-task; the sh scripts of those names select
// the project and call it. Output is the OK / UNCHANGED / BLOCKED: contract.

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawnSync } = require("child_process");
const { home, load } = require("./config.cjs");
const versionFiles = require("./version-files.cjs");
const gates = require("./gate.cjs");

const { Blocked, Relay } = gates;

const STEPS = ["todo", "in progress", "implemented", "in review", "done"];
const TRACKER_STEP = {
  todo: "todo",
  "in progress": "inProgress",
  implemented: "codeReview",
  "in review": "inReview",
  done: "done",
};
// Target step: the steps it may be reached from.
const FROM = {
  "in progress": ["todo", "implemented", "in review", "in progress"],
  implemented: ["in progress"],
  "in review": ["implemented", "in review"],
  done: ["in review"],
};
const FOLDERS = [
  ["features", "feature"],
  ["prompt", "prompt"],
  ["feature-log", "log"],
];

const exists = (file) => fs.existsSync(file);
const readText = (file) => (exists(file) ? fs.readFileSync(file, "utf8") : null);

function git(dir, ...args) {
  const r = spawnSync("git", ["-C", dir, ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return r.status === 0 ? r.stdout.replace(/\n$/, "") : null;
}

function writeAtomic(file, body) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, body);
  fs.renameSync(tmp, file);
}

const FRONTMATTER = /^﻿?---\r?\n([\s\S]*?)\r?\n---/;

function frontmatter(text, key) {
  const block = FRONTMATTER.exec(text || "");
  const line = block && new RegExp(`^${key}:[ \\t]*(.*)$`, "m").exec(block[1]);
  if (!line) return "";
  const raw = line[1].trim();
  const quoted = /^(["'])(.*?)\1/.exec(raw);
  return quoted ? quoted[2] : raw.replace(/(^|\s+)#.*$/, "");
}

function taskFile(dir, folder, kind, name, archived) {
  return path.join(dir, "docs", archived ? "archive" : "", folder, `${name}.${kind}.md`);
}

// Basename of the task: the argument, or the spec that holds it in tracker:.
function basename(dirs, task) {
  for (const dir of dirs) {
    if ([false, true].some((a) => exists(taskFile(dir, "features", "feature", task, a)))) return task;
  }
  for (const dir of dirs) {
    for (const folder of ["docs/features", "docs/archive/features"]) {
      const at = path.join(dir, folder);
      if (!exists(at)) continue;
      const hit = fs
        .readdirSync(at)
        .filter((n) => n.endsWith(".feature.md"))
        .find((n) => frontmatter(fs.readFileSync(path.join(at, n), "utf8"), "tracker") === task);
      if (hit) return hit.slice(0, -".feature.md".length);
    }
  }
  return task;
}

// Where the task lives. launch: the checkout seh runs in (config, receipts).
// work: the task worktree, or the launch checkout without one (code, git).
// art: where the seh files are: work, or the project's artifacts dir.
function context(task) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(task)) {
    throw new Blocked(`invalid task ${task}`, "pass the task basename or issue key");
  }
  // In a workspace .seh/ exists only in the root. A project without a repo of
  // its own must not be taken for the repo around it.
  const ws = process.env.SEH_WS_ROOT;
  const registry = ws ? require("./workspace.cjs") : null;
  const list = registry ? registry.projects(ws) : [];
  const cwd = fs.realpathSync(process.cwd());
  const plain = registry && registry.plainProject(list, cwd);
  const top = plain ? null : git(cwd, "rev-parse", "--show-toplevel");
  const here = plain ? plain.dir : fs.realpathSync(top || cwd);
  const rawCommon = top === null ? null : git(here, "rev-parse", "--git-common-dir");
  const common = rawCommon === null ? null : fs.realpathSync(path.resolve(here, rawCommon));
  const worktrees = common && path.join(common, "seh-worktrees") + path.sep;
  const launch = common && here.startsWith(worktrees) ? path.dirname(common) : here;

  let config;
  let store;
  try {
    config = load(launch).config;
    store = home(launch);
  } catch (err) {
    throw new Blocked(err.message, err.hint || "fix the config and retry");
  }
  const agents = (config && config.agents) || {};
  const base = typeof agents.baseBranch === "string" ? agents.baseBranch.trim() : "";
  const gitOn = Boolean(common) && base !== "";

  const apart = store !== launch;
  const name = basename(apart ? [store] : [here, launch], task);
  const taskWorktree = common && path.join(common, "seh-worktrees", name);
  const work = gitOn && exists(taskWorktree) ? fs.realpathSync(taskWorktree) : launch;

  let local = path.join(launch, ".seh", "local");
  let project = "";
  const hit = plain || (common && list.find((p) => p.common === common));
  if (hit) {
    local = path.join(ws, ".seh", "local");
    project = hit.name;
  }

  const ctx = { task, name, common, launch, work, art: apart ? store : work, agents, base, gitOn };
  ctx.receiptFile = path.join(local, "receipts", project, `${name}.json`);
  ctx.outputDir = path.join(local, "test-output", project);
  try {
    ctx.receipt = JSON.parse(readText(ctx.receiptFile) || "{}");
  } catch {
    throw new Blocked(`${ctx.receiptFile} is unreadable`, `remove it, then run set-status ${task} "in progress"`);
  }
  bind(ctx);
  return ctx;
}

// The active spec, else the archived one.
function specPath(ctx) {
  return [false, true]
    .map((a) => taskFile(ctx.art, "features", "feature", ctx.name, a))
    .find(exists);
}

function bind(ctx) {
  const tracker = ctx.agents.tracker;
  ctx.tracker = tracker && typeof tracker === "object" ? tracker : null;
  ctx.key = null;
  if (!ctx.tracker) return;
  const t = ctx.tracker;
  ctx.kind = t.kind === "ado" ? "ado" : "jira";
  const spec = specPath(ctx);
  const held = spec ? frontmatter(fs.readFileSync(spec, "utf8"), "tracker") : "";
  const shape = ctx.kind === "ado" ? /^\d+$/ : /^[A-Z][A-Z0-9_]*-\d+$/;
  ctx.key = held || (shape.test(ctx.name) ? ctx.name : null);
}

const writes = (ctx, action) => Boolean(ctx.key && ctx.tracker.write && ctx.tracker.write[action] === true);

function script(ctx, name, args) {
  const env = { ...process.env };
  delete env.SEH_WS_ROOT;
  const r = spawnSync("sh", [path.join(__dirname, name), ...args], {
    cwd: ctx.work,
    env,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.status !== 0) {
    const out = `${r.stdout || ""}${r.stderr || ""}`.trim();
    const at = out.indexOf("BLOCKED: ");
    if (at === -1) throw new Blocked(`${name} failed (${out || r.status})`, "check that error and retry");
    throw new Relay(out.slice(at));
  }
  return r.stdout.replace(/\n$/, "").split("\n");
}

// The work item: status and the three bodies.
function item(ctx) {
  if (!ctx.item) {
    const text = script(ctx, ctx.kind, ["get", ctx.key]).join("\n");
    const section = (from, to) => {
      const open = `${from}\nBEGIN ${to}\n`;
      const start = text.indexOf(open);
      const end = text.indexOf(`\nEND ${to}`, start + open.length - 1);
      return start === -1 || end === -1 ? "" : text.slice(start + open.length, end);
    };
    const last = text.lastIndexOf("\nEND prompt\nBEGIN log\n");
    ctx.item = {
      status: (/^status: (.*)$/m.exec(text) || [])[1] || "",
      type: (/^issuetype: (.*)$/m.exec(text) || [])[1] || "",
      spec: section(/^issuetype: .*$/m.exec(text)?.[0] || "", "spec"),
      prompt: section("END spec", "prompt"),
      log: last === -1 ? "" : text.slice(last + "\nEND prompt\nBEGIN log\n".length).replace(/\n?END log$/, ""),
    };
  }
  return ctx.item;
}

function logText(ctx) {
  if (writes(ctx, "log")) return item(ctx).log;
  for (const archived of [false, true]) {
    const text = readText(taskFile(ctx.art, "feature-log", "log", ctx.name, archived));
    if (text !== null) return text;
  }
  return "";
}

// Entries in log order: { agent, action, items }. Reads the file table and the
// "<agent> · <entry kind>" entries of a tracker.
function parseLog(text) {
  const entries = [];
  let current = null;
  const split = (s) => s.split(/<br\s*\/?>/i).map((i) => i.trim()).filter(Boolean);
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("|")) {
      current = null;
      const cells = line.replace(/\|$/, "").split(/(?<!\\)\|/).slice(1);
      if (cells.length < 4) continue;
      entries.push({
        agent: cells[1].trim().toLowerCase(),
        action: cells[2].trim().toLowerCase(),
        items: split(cells.slice(3).join("|")),
      });
      continue;
    }
    const head = /^(architect|designer|critic|implementer|consultant|reviewer) · (.+)$/i.exec(line);
    if (head) {
      current = { agent: head[1].toLowerCase(), action: head[2].trim().toLowerCase(), items: [] };
      entries.push(current);
    } else if (current && line) {
      current.items.push(...split(line));
    }
  }
  return entries;
}

const lastIndex = (list, test) => list.reduce((found, e, i) => (test(e) ? i : found), -1);

// Phase numbers of the newest phases: item.
function plannedPhases(entries) {
  const next = /^(C\d|spec change:|ux change:|open:|design:|target:|repro:|Q\d|D\d|review:|phases:|❌)/;
  let phases = [];
  for (const { items } of entries) {
    items.forEach((text, i) => {
      if (!/^phases:/.test(text)) return;
      let plan = text.slice("phases:".length);
      for (const more of items.slice(i + 1)) {
        if (next.test(more)) break;
        plan += ` ${more}`;
      }
      phases = plan.split(";").map((p) => (/^\s*(\d+)\b/.exec(p) || [])[1]).filter(Boolean);
    });
  }
  return phases;
}

const isReport = (e) => e.agent === "reviewer" && e.items.some((i) => /^review:\s*(accepted|rejected)\b/i.test(i));
const isCloseOut = (e) => e.agent === "implementer" && e.action === "implemented";

// A change of the spec the user asked for: the Architect's or the Designer's row.
const CHANGE = { architect: /^spec change:/i, designer: /^ux change:/i };
const isChange = (e) => Object.prototype.hasOwnProperty.call(CHANGE, e.agent) && e.items.some((i) => CHANGE[e.agent].test(i));

// Open: no close-out and no Reviewer report came after the newest change.
function changeOpen(entries) {
  const change = lastIndex(entries, isChange);
  return change > lastIndex(entries, isCloseOut) && change > lastIndex(entries, isReport);
}

// The newest Reviewer report, only when it is later than the newest close-out
// and the newest change.
function currentReport(entries) {
  const report = lastIndex(entries, isReport);
  const newest = Math.max(lastIndex(entries, isCloseOut), lastIndex(entries, isChange));
  if (report === -1 || report < newest) return null;
  const { items } = entries[report];
  const open =
    items.some((i) => /^review:\s*rejected\b/i.test(i)) || items.some((i) => i.startsWith("❌"));
  return { open };
}

function hasBody(ctx, action, folder, kind) {
  if (writes(ctx, action)) return item(ctx)[action].trim() !== "";
  return exists(taskFile(ctx.art, folder, kind, ctx.name, false));
}

function configured(ctx, step) {
  const value = ctx.agents.statuses && ctx.agents.statuses[step];
  if (typeof value !== "string" || !value) {
    throw new Blocked(`agents.statuses["${step}"] is not set`, "run /_setit");
  }
  return value;
}

// Where the status lives and which step it is at.
function currentStatus(ctx, target) {
  const spec = specPath(ctx);
  const text = spec ? fs.readFileSync(spec, "utf8") : "";
  const local = frontmatter(text, "status");
  // A status: line not moved to the tracker yet is still the task's status.
  if (writes(ctx, "status") && !local) {
    const value = item(ctx).status;
    const map = ctx.tracker.statuses || {};
    let steps = STEPS.filter((s) => map[TRACKER_STEP[s]] === value);
    const r = ctx.receipt;
    if (r.store === ctx.kind && r.seen === value && r.step) steps = [r.step];
    if (!steps.length && map.todo == null) steps = ["todo"];
    return { store: ctx.kind, value, steps };
  }
  if (!spec) throw new Blocked(`${ctx.task} has no spec`, "pass the task basename or issue key");
  if (!local) {
    throw new Blocked(`${ctx.task} has no status`, `set status: in ${path.relative(ctx.art, spec)}`);
  }
  return {
    store: "file",
    spec,
    value: local,
    steps: STEPS.filter((s) => configured(ctx, s) === local),
  };
}

function writeFileStatus(spec, value) {
  const text = fs.readFileSync(spec, "utf8");
  const block = FRONTMATTER.exec(text)[0];
  const next = block.replace(/^status:[ \t]*(["']?)[^\r\n]*/m, (line, quote) => {
    const q = quote || (/^[\s"'[\]{}&*!|>%@`#]|: | #|:$/.test(value) ? '"' : "");
    return `status: ${q}${value}${q}`;
  });
  writeAtomic(spec, text.replace(block, () => next));
}

function scanVersions(ctx) {
  const tracked = ctx.gitOn ? git(ctx.work, "ls-files", "-z") : null;
  const files = tracked === null ? versionFiles.walk(ctx.work) : tracked.split("\0").filter(Boolean);
  return versionFiles.scan(files, (rel) => readText(path.join(ctx.work, rel)));
}

// Branch the task is cut from: the logged target, else agents.baseBranch.
function baseRefs(ctx, entries) {
  const target = entries
    .flatMap((e) => e.items)
    .map((i) => (/^target:\s*(\S+)/.exec(i) || [])[1])
    .find(Boolean);
  const branch = target || ctx.base;
  return [`refs/remotes/origin/${branch}`, `refs/heads/${branch}`].filter(
    (ref) => git(ctx.work, "rev-parse", "--verify", "--quiet", ref) !== null
  );
}

const readRef = (ctx, ref) => (rel) => git(ctx.work, "show", `${ref}:${rel}`);

// BLOCKED when a version recorded at the start differs, unless the base has it.
function checkVersions(ctx, entries) {
  const refs = ctx.gitOn ? baseRefs(ctx, entries) : [];
  let stored = ctx.receipt.versions;
  const notes = [];
  if (!stored) {
    const from = refs.map((ref) => git(ctx.work, "merge-base", "HEAD", ref)).find(Boolean);
    if (!from) return ["no recorded start; the version is not checked"];
    const files = (git(ctx.work, "ls-tree", "-r", "-z", "--name-only", from) || "").split("\0");
    stored = versionFiles.scan(files.filter(Boolean), readRef(ctx, from)).versions;
  }
  const changed = [];
  for (const [rel, before] of Object.entries(stored)) {
    const text = readText(path.join(ctx.work, rel));
    if (text === null) continue; // moved or deleted by the task
    let now;
    try {
      now = versionFiles.parserFor(rel)(text);
    } catch {
      notes.push(`could not parse ${rel}; its version is not checked`);
      continue;
    }
    const props = Object.keys(before).filter((p) => p in now && now[p] !== before[p]);
    if (!props.length) continue;
    const fromBase = refs.some((ref) => {
      const source = readRef(ctx, ref)(rel);
      if (source === null) return false;
      try {
        const there = versionFiles.parserFor(rel)(source);
        return props.every((p) => there[p] === now[p]);
      } catch {
        return false;
      }
    });
    if (!fromBase) {
      changed.push(`${rel} (${props.map((p) => `${before[p]} -> ${now[p]}`).join(", ")})`);
    }
  }
  if (changed.length) {
    throw new Blocked(
      `the project version changed during the task: ${changed.join("; ")}`,
      "restore it; the Reviewer bumps after acceptance"
    );
  }
  return notes;
}

// Every name must be in the output of one of the gates, and every gate needs a
// name in its own output. found: the names each gate has so far.
function checkNames(names, runs, where, found) {
  const texts = runs.map((r) => fs.readFileSync(r.log, "utf8"));
  const next = runs.map((r, i) => found[i].filter((n) => texts[i].includes(n)));
  const missing = names.filter((n) => !next.some((list) => list.includes(n)));
  const see = `see ${runs.map((r) => r.log).join(", ")}; name only tests that fail on the task and on the base`;
  if (missing.length) throw new Blocked(`${missing.join(", ")} is not in the ${where} output`, see);
  const bare = runs.filter((r, i) => !next[i].length).map((r) => r.id);
  if (bare.length) throw new Blocked(`${bare.join(", ")} has no given name in the ${where} output`, see);
  return next;
}

// The commit the task branch started from. The local branch and origin may
// differ: the newest of their merge-bases is the start.
function startCommit(ctx, entries) {
  const found = baseRefs(ctx, entries)
    .map((ref) => git(ctx.work, "merge-base", "HEAD", ref))
    .filter(Boolean);
  const newest = (a) => found.every((b) => git(ctx.work, "merge-base", "--is-ancestor", b, a) !== null);
  return found.find(newest) || found[0];
}

// Runs the command of each red gate on a clean checkout of the base, in a
// worktree of its own beside the task worktrees. The user's checkouts are not
// touched. Returns the proof of each gate by id.
async function proveOnBase(ctx, red, names, entries) {
  const runs = red.map(({ gate, result }) => ({ id: gate.id, command: gate.command || result.command, log: result.log }));
  const see = `see ${runs.map((r) => r.log).join(", ")}`;
  if (!ctx.gitOn) throw new Blocked("git is off, so there is no base to prove the failure on", see);
  const found = checkNames(names, runs, "task", runs.map(() => names));
  const from = startCommit(ctx, entries);
  if (!from) throw new Blocked("the base commit of the task is not found", `check agents.baseBranch; ${see}`);

  const bases = await gates.exclusive(ctx, async (run, stopped, limit) => {
    const done = [];
    for (const { id, command } of runs) {
      const dir = path.join(ctx.common, "seh-worktrees", `.base-${ctx.name}-${process.pid}`);
      const log = gates.logFile(ctx, `${id}.base`);
      let r;
      try {
        if (git(ctx.work, "worktree", "add", "--quiet", "--detach", dir, from) === null) {
          throw new Blocked(`the base ${from} cannot be checked out`, `see git worktree list; ${see}`);
        }
        if (!stopped()) r = await run(command, dir, log);
      } finally {
        if (git(ctx.work, "worktree", "remove", "--force", dir) === null) {
          fs.rmSync(dir, { recursive: true, force: true });
          git(ctx.work, "worktree", "prune");
        }
      }
      const signal = stopped() || (!r.timedOut && r.signal);
      if (signal) throw new Blocked(`the test run on the base was stopped by ${signal}`, "retry set-status");
      if (r.timedOut) throw new Blocked(`${id} on the base is over ${limit} s`, `there is no proof; see ${log}`);
      if (r.status === 0) {
        throw new Blocked(`${id}: the tests pass on the base ${from}`, `the failure is from this task: fix it; ${see}`);
      }
      done.push({ id, log });
    }
    return done;
  });
  const both = checkNames(names, bases, "base", found);

  // The next run overwrites the logs, so what the receipt points to is a copy.
  const keep = (file, id, kind) => {
    const copy = gates.logFile(ctx, `${id}.proof-${kind}`);
    fs.copyFileSync(file, copy);
    return copy;
  };
  return Object.fromEntries(
    runs.map(({ id, log }, i) => [
      id,
      { names: both[i], base: from, testLog: keep(log, id, "task"), baseLog: keep(bases[i].log, id, "base") },
    ])
  );
}

// With git or a git operation up to the PR off there is no open PR to end on.
function endsInPr(ctx) {
  const ops = ctx.agents.git || {};
  return ctx.gitOn && ["worktree", "commit", "push", "pr"].every((op) => ops[op] !== false);
}

// What to do about an unsettled gate.
function remedy(ctx, { gate, state }) {
  const at = `${ctx.name} ${gate.id}`;
  if (state === "unmet") return `a person meets it or runs gate waive ${at} --words "<verbatim>"`;
  if (state === "red") return `fix it and run gate run ${at}, or prove it with --pre-existing "<failing test>"`;
  if (state === "timed-out") return `narrow it once with gate run ${at}, else gate unmet ${at} --reason "<text>"`;
  if (gate.kind === "command") return `run gate run ${at}${gate.standing ? "" : ' --command "<cmd>"'}`;
  if (gate.kind === "source") return `run gate read ${at} --source <link> --took "<values>"`;
  return `run gate accept ${at} --words "<verbatim>"`;
}

// { line, proofs }: BLOCKED unless every gate the step needs is settled.
async function checkGates(ctx, target, names, entries) {
  const { list } = gates.evaluate(ctx);
  const needed = list.filter((g) => target === "done" || g.gate.kind !== "human");
  const settled = ["met", "waived", "pre-existing"];
  if (target === "implemented" || endsInPr(ctx)) settled.push("unmet");
  const red = names.length ? needed.filter((g) => g.state === "red") : [];
  const open = needed.filter((g) => !settled.includes(g.state) && !red.includes(g));
  if (open.length) {
    throw new Blocked(
      open.map((g) => `gate ${g.gate.id} is ${g.state}`).join("; "),
      open.map((g) => remedy(ctx, g)).join("; ")
    );
  }
  const proofs = red.length ? await proveOnBase(ctx, red, names, entries()) : {};
  const line = needed.map((g) => `${g.gate.id} ${proofs[g.gate.id] ? "pre-existing" : g.state}`).join(", ");
  return { line: line || "none", proofs };
}

function checkClosed(ctx) {
  const missing = [];
  if (!ctx.receipt.closed) missing.push("no closed entry in the receipt");
  for (const [folder, kind] of FOLDERS) {
    const file = taskFile(ctx.art, folder, kind, ctx.name, false);
    if (exists(file)) missing.push(`${path.relative(ctx.art, file)} is not archived`);
  }
  if (missing.length) {
    throw new Blocked(
      `${ctx.task} is not closed: ${missing.join("; ")}`,
      `run .seh/scripts/close-task ${ctx.task} --text <one line: what changed>`
    );
  }
}

async function setStatus(args) {
  const usage =
    'usage: set-status <task> "in progress"|implemented|"in review"|done [--run <id>] [--pre-existing <failing test>]...';
  const rest = [];
  const names = [];
  let run = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--run") {
      run = args[++i];
      if (!run) throw new Blocked("missing value for --run", usage);
    } else if (args[i] === "--pre-existing") {
      const name = args[++i];
      if (!name || !name.trim()) throw new Blocked("missing value for --pre-existing", usage);
      names.push(name);
    } else if (args[i].startsWith("-")) {
      throw new Blocked(`unknown option ${args[i]}`, usage);
    } else {
      rest.push(args[i]);
    }
  }
  const [task, target] = rest;
  if (rest.length !== 2 || !Object.prototype.hasOwnProperty.call(FROM, target)) {
    throw new Blocked("missing or unknown step", usage);
  }

  const ctx = context(task);
  const status = currentStatus(ctx, target);
  let from = status.steps.find((s) => FROM[target].includes(s));
  if (!from) {
    const at = status.steps[0] || `the unknown status ${status.value}`;
    throw new Blocked(`${task} cannot go to ${target} from ${at}`, `allowed from: ${FROM[target].join(", ")}`);
  }

  const notes = [];
  const needsTests = target === "implemented" || target === "done";
  if (names.length && !needsTests) {
    throw new Blocked(`--pre-existing is not used by ${target}`, "pass it with implemented or done");
  }
  let log = null;
  const entries = () => {
    if (log === null) log = logText(ctx);
    return parseLog(log);
  };

  if (target === "in progress") {
    for (const [action, folder, kind] of [["spec", "features", "feature"], ["prompt", "prompt", "prompt"]]) {
      if (!hasBody(ctx, action, folder, kind)) {
        throw new Blocked(`${task} has no ${action}`, `run /_planit ${task}`);
      }
    }
    // Back from finished work: a change round, or a fix round after ❌.
    if ((from === "implemented" || from === "in review") && !changeOpen(entries())) {
      // A tracker may use one status name for both steps.
      const reviewed = status.steps.includes("in review");
      const found = reviewed ? currentReport(entries()) : null;
      if (!(found && found.open)) {
        throw new Blocked(
          reviewed ? `${task} is in review without an open ❌` : `${task} is implemented without an open change`,
          reviewed
            ? `the Reviewer logs its report row (review: rejected) first; a change the user asks for goes through /_planit ${task}`
            : `record the change with /_planit ${task} first`
        );
      }
      from = "in review";
    }
  }
  if (target === "implemented") {
    const list = entries();
    const phases = plannedPhases(list);
    if (!phases.length) throw new Blocked("the log has no phases: entry", "write the phase plan first");
    const verdicts = new Set(
      list.flatMap((e) => e.items).map((i) => (/^C(\d+):\s*\S/.exec(i) || [])[1]).filter(Boolean)
    );
    const open = phases.filter((p) => !verdicts.has(p));
    if (open.length) {
      throw new Blocked(
        `no Consultant verdict for phase ${open.join(", ")}`,
        "run the Consultant and log C<phase>: <verdict> first"
      );
    }
    if (lastIndex(list, isCloseOut) <= Math.max(lastIndex(list, isReport), lastIndex(list, isChange))) {
      throw new Blocked(
        "the log has no close-out row for this round",
        "append the implementer row with action implemented first"
      );
    }
  }
  if (target === "done") {
    checkClosed(ctx);
    const found = currentReport(entries());
    if (!found) {
      throw new Blocked(
        "the log has no Reviewer report row for the newest work",
        "the Reviewer logs review: accepted first"
      );
    }
    if (found.open) throw new Blocked("the newest Reviewer report has an open ❌", "fix it and review again");
  }

  let versions = ctx.receipt.versions;
  if (target === "in progress" && (!versions || ctx.receipt.step === "done")) {
    const found = scanVersions(ctx);
    versions = found.versions;
    notes.push(...found.notes);
  }
  if (target === "implemented") notes.push(...checkVersions(ctx, entries()));
  const checked = needsTests ? await checkGates(ctx, target, names, entries) : null;
  const proofs = checked ? Object.entries(checked.proofs) : [];
  if (names.length && !proofs.length) notes.push("--pre-existing is not used; no command gate is red");
  const logHash = crypto.createHash("sha256").update(log === null ? logText(ctx) : log).digest("hex");

  // Everything passed: change the status.
  let unchanged = from === target;
  let value = status.value;
  if (!unchanged && status.store === "file") {
    value = configured(ctx, target);
    writeFileStatus(status.spec, value);
  } else if (!unchanged) {
    const lines = script(ctx, ctx.kind, ["transition", ctx.key, TRACKER_STEP[target]]);
    const wanted = (ctx.tracker.statuses || {})[TRACKER_STEP[target]];
    unchanged = lines[0] === "UNCHANGED";
    if (wanted) value = wanted;
  }

  // The step this one came from; a repeated call of the same run keeps it.
  const came = unchanged && run && ctx.receipt.run === run && ctx.receipt.from ? ctx.receipt.from : from;
  // Read again: a gate call may have written while the base run went.
  const held = JSON.parse(readText(ctx.receiptFile) || "{}");
  const receipt = {
    ...held,
    task: ctx.name,
    step: target,
    from: came,
    store: status.store,
    seen: value,
    time: new Date().toISOString(),
    run,
    logHash,
    versions,
  };
  if (target === "in progress") delete receipt.closed;
  for (const [id, proof] of proofs) {
    receipt.gates = { ...receipt.gates, [id]: { ...receipt.gates[id], state: "pre-existing", proof } };
  }
  writeAtomic(ctx.receiptFile, `${JSON.stringify(receipt, null, 2)}\n`);

  return [
    unchanged ? "UNCHANGED" : "OK",
    `task: ${ctx.name}`,
    `step: ${target}`,
    `store: ${status.store}`,
    `status: ${value}`,
    ...(checked ? [`gates: ${checked.line}`] : []),
    ...proofs.flatMap(([, p]) => [`base: ${p.base}`, `test-output: ${p.testLog}`, `base-output: ${p.baseLog}`]),
    ...notes.map((n) => `note: ${n}`),
    `receipt: ${ctx.receiptFile}`,
  ];
}

// Without a repo of the project, only an artifacts dir is in a repo to ask.
const tracked = (ctx, rel) =>
  (ctx.common !== null || ctx.art !== ctx.launch) && git(ctx.art, "ls-files", "--error-unmatch", "--", rel) !== null;
const relative = (ctx, file) => path.relative(ctx.art, file);

// Moves one task file to docs/archive/, content unchanged. false: nothing to do.
function archive(ctx, folder, kind) {
  const from = taskFile(ctx.art, folder, kind, ctx.name, false);
  if (!exists(from)) return false;
  const to = taskFile(ctx.art, folder, kind, ctx.name, true);
  if (exists(to) && !fs.readFileSync(to).equals(fs.readFileSync(from))) {
    throw new Blocked(
      `${relative(ctx, to)} already exists with other content`,
      `keep one of it and ${relative(ctx, from)}, then retry close-task`
    );
  }
  try {
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(from, to);
  } catch (err) {
    throw new Blocked(`could not move ${relative(ctx, from)} (${err.message})`, "fix that and retry close-task");
  }
  return true;
}

// What a commit has to carry, read from the checkout: a run that follows an
// interrupted one lists the same paths.
function closedPaths(ctx, designs) {
  const archived = [];
  const removed = [];
  for (const [folder, kind] of FOLDERS) {
    const from = relative(ctx, taskFile(ctx.art, folder, kind, ctx.name, false));
    const to = taskFile(ctx.art, folder, kind, ctx.name, true);
    if (exists(path.join(ctx.art, from)) || !exists(to)) continue;
    archived.push(relative(ctx, to));
    if (tracked(ctx, from)) removed.push(from);
  }
  const dir = path.join(ctx.art, "docs", "archive", "designs");
  for (const design of designs) {
    if (exists(path.join(ctx.art, design))) continue; // kept for another task
    const slug = path.basename(design, ".design.md");
    for (const name of exists(dir) ? fs.readdirSync(dir).sort() : []) {
      const same = name === `${slug}.design.md` ||
        (name.startsWith(`${slug}-`) && /^\d+\.design\.md$/.test(name.slice(slug.length + 1)));
      const rel = `docs/archive/designs/${name}`;
      if (same && !tracked(ctx, rel)) archived.push(rel);
    }
    if (tracked(ctx, design)) removed.push(design);
  }
  return { archived, removed };
}

function closeTask(args) {
  const usage = "usage: close-task <task> --text <one line: what changed> [--done <other-task>]";
  const rest = [];
  const done = [];
  let text = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--text") text = args[++i];
    else if (args[i] === "--done") {
      if (!args[i + 1]) throw new Blocked("missing value for --done", usage);
      done.push("--done", args[++i]);
    } else if (args[i].startsWith("-")) throw new Blocked(`unknown option ${args[i]}`, usage);
    else rest.push(args[i]);
  }
  if (rest.length !== 1 || !text) throw new Blocked("missing task or --text", usage);
  const ctx = context(rest[0]);
  let changed = !ctx.receipt.closed;

  const record = script(ctx, "record-change", [ctx.name, "--text", text]);
  if (record[0] === "OK") changed = true;
  const recorded = record[0] === "OK" || record.includes("entry: exists");
  const lines = [`record: ${record.filter((l) => !l.startsWith("task: ")).join(", ")}`];

  for (const [folder, kind] of FOLDERS) {
    if (archive(ctx, folder, kind)) changed = true;
  }

  const designs = [
    ...new Set(
      parseLog(logText(ctx))
        .flatMap((e) => e.items)
        .map((i) => (/^design:\s*`?(docs\/designs\/[^/\s`]+\.design\.md)/.exec(i) || [])[1])
        .filter(Boolean)
    ),
  ];
  for (const design of designs) {
    const out = script(ctx, "archive-design", [ctx.name, design, ...done]);
    lines.push(...out.filter((l) => /^(design|path|used_by): /.test(l)));
    if (out[0] === "OK") changed = true;
  }

  const paths = closedPaths(ctx, designs);
  if (changed) {
    const closed = { record: record[0], ...paths, time: new Date().toISOString() };
    writeAtomic(ctx.receiptFile, `${JSON.stringify({ ...ctx.receipt, task: ctx.name, closed }, null, 2)}\n`);
  }

  return [
    changed ? "OK" : "UNCHANGED",
    `task: ${ctx.name}`,
    ...lines,
    ...(recorded ? ["changelog: CHANGELOG.md"] : []),
    ...paths.archived.map((p) => `archived: ${p}`),
    ...paths.removed.map((p) => `removed: ${p}`),
    `receipt: ${ctx.receiptFile}`,
  ];
}

// For merge-pr: what keeps the task's PR from being merged by a script.
function held([task]) {
  // A name set-status refuses has no receipt.
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(task)) return [];
  const { receipt } = context(task);
  const results = Object.entries(receipt.gates || {});
  if (receipt.preExisting || results.some(([, r]) => r.proof)) return ["pre-existing"];
  const unmet = results.filter(([, r]) => r.state === "unmet").map(([id]) => id);
  return unmet.length ? [`unmet ${unmet.join(", ")}`] : [];
}

async function main([command, ...args]) {
  const run = { "set-status": setStatus, "close-task": closeTask, held }[command];
  if (!run) throw new Blocked(`unknown command ${command}`, "use set-status or close-task");
  return run(args);
}

module.exports = {
  basename,
  changeOpen,
  context,
  frontmatter,
  item,
  parseLog,
  specPath,
  writeAtomic,
  writes,
};

if (require.main === module) gates.cli(() => main(process.argv.slice(2)));
