// The logic of scripts/run-gate. Host-neutral: HOSTS holds the only host formats.
"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawnSync } = require("child_process");
const { basename, changeOpen, frontmatter, parseLog } = require("./task-state.cjs");

const MODES = ["interactive", "critical", "autonomous"];
const KINDS = ["requirement", "design", "technical", "consent", "version"];
const ASKABLE = KINDS.filter((k) => k !== "version");
const STOPS = ["tests", "other"];
const ATTEMPTS = 3;
const RANK = { todo: 0, "in progress": 1, implemented: 2, "in review": 3, done: 4 };
const LIMIT = 3;
const MAX_AGE = 14 * 24 * 60 * 60 * 1000;

const SKILLS = {
  doit: {
    expected: "implemented",
    agents: ["implementer"],
    complete: (r) => RANK[r.step] >= RANK.implemented,
  },
  runit: {
    expected: "done",
    agents: ["architect", "implementer", "reviewer"],
    complete: (r) => r.step === "done",
  },
  checkit: {
    expected: "done, or in progress after a review with ❌",
    agents: ["reviewer"],
    complete: (r) => r.step === "done" || (r.step === "in progress" && r.from === "in review"),
  },
};

// What a host sends to its hooks and what it reads back. Hosts without a hook
// protocol of their own (OpenCode, OMP) run an adapter file that speaks the
// Claude shape; it passes `busy` itself.
const claudeLike = (root) => ({
  read: (input) => ({
    session: input.session_id,
    prompt: input.prompt,
    cwd: input.cwd,
    root: root ? process.env.CLAUDE_PROJECT_DIR : undefined,
    busy:
      input.busy === true ||
      (input.background_tasks || []).length > 0 ||
      (input.session_crons || []).length > 0,
  }),
  context: (text) => ({ hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: text } }),
  block: (reason) => ({ decision: "block", reason }),
  warn: (text) => ({ systemMessage: text }),
});

const HOSTS = {
  "claude-code": claudeLike(true),
  codex: claudeLike(false),
  opencode: claudeLike(false),
  omp: claudeLike(false),
  cursor: {
    read: (input) => ({
      session: input.session_id,
      prompt: input.prompt,
      cwd: (input.workspace_roots || [])[0] || input.cwd,
      // A stop with status aborted or error is an interrupt or a failure.
      busy: input.status !== undefined && input.status !== "completed",
    }),
    context: (text) => ({ continue: true, additional_context: text }),
    block: (reason) => ({ followup_message: reason }),
    warn: (text) => ({ user_message: text }),
  },
};

class Blocked extends Error {
  constructor(what, todo) {
    super(`BLOCKED: ${what} — ${todo}`);
  }
}

const exists = (file) => fs.existsSync(file);
const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`);
  fs.renameSync(tmp, file);
}

// The directory that holds .seh/: the launch checkout, or the workspace root.
function findRoot(start) {
  let dir = fs.realpathSync(start);
  const git = spawnSync("git", ["-C", dir, "rev-parse", "--git-common-dir"], { encoding: "utf8" });
  if (git.status === 0) {
    const common = fs.realpathSync(path.resolve(dir, git.stdout.trim()));
    if (dir.startsWith(path.join(common, "seh-worktrees") + path.sep)) dir = path.dirname(common);
  }
  for (;;) {
    if (exists(path.join(dir, ".seh"))) return dir;
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
}

const runsDir = (root) => path.join(root, ".seh", "local", "runs");
const runFile = (root, id) => path.join(runsDir(root), `${id}.json`);

function listRuns(root) {
  const dir = runsDir(root);
  if (!exists(dir)) return [];
  return fs.readdirSync(dir).filter((n) => n.endsWith(".json")).map((n) => path.join(dir, n));
}

// The newest run of the session. An unreadable run file of another run is left alone.
function sessionRun(root, session) {
  let found = null;
  let broken = null;
  for (const file of listRuns(root)) {
    let run;
    try {
      run = readJson(file);
    } catch {
      broken = file;
      continue;
    }
    if (run.session === session && (!found || run.seq > found.seq)) found = run;
  }
  if (!found && broken) throw new Error(`${broken} is unreadable; remove it`);
  return found;
}

function loadRun(root, id) {
  if (!/^[a-z0-9-]+$/.test(id || "")) throw new Blocked("missing or invalid run id", "pass the run id the prompt gave you");
  const file = runFile(root, id);
  if (!exists(file)) throw new Blocked(`no run ${id}`, "pass the run id the prompt gave you");
  return readJson(file);
}

const save = (root, run) => writeJson(runFile(root, run.run), run);

function prefixOf(root) {
  try {
    return fs.readFileSync(path.join(root, ".seh", "PREFIX"), "utf8").split(/\r?\n/)[0] || "_";
  } catch {
    return "_";
  }
}

function hostInfo(root, host) {
  const data = readJson(path.join(root, ".seh", "references", "hosts.json"));
  return data.hosts.find((h) => h.id === host) || {};
}

function cleanUp(root) {
  for (const file of listRuns(root)) {
    try {
      if (Date.now() - fs.statSync(file).mtimeMs > MAX_AGE) fs.rmSync(file);
    } catch {
      // Removed by a parallel session.
    }
  }
}

const gate = (root) => `${root === process.cwd() ? "" : `${root}/`}.seh/scripts/run-gate`;

function howToStop(root, run) {
  const cmd = `${gate(root)} stop ${run.run}`;
  return [
    `blocked: ${cmd} --blocked "<what stopped>" --evidence "<the failing line>" --kind ${STOPS.join("|")} (tests: also --attempt "<what you tried>" three times, or --base-output <file>)`,
    ...(run.mode === "autonomous" ? [] : [`question: ${cmd} --question Q<n> --kind ${ASKABLE.join("|")} --text "<question>"`]),
    `fan-out: ${cmd} --handed-off <session>...`,
  ].join("; ");
}

// The line that holds the command. Normally the first one. A session started by
// another Claude session (start_session) gets its brief wrapped, and the command
// is the line after "Task:" (captured 2026-12-17, Claude desktop app).
const WRAPPED = /^Background \(from the session that started this one\):/;

function commandLine(text) {
  const lines = text.trimStart().split(/\r?\n/);
  if (WRAPPED.test(lines[0])) {
    const at = lines.indexOf("Task:");
    if (at >= 0 && lines[at + 1] !== undefined) return lines[at + 1];
  }
  return lines[0];
}

function prompt(host, input) {
  const root = findRoot(input.root || input.cwd || process.cwd());
  const text = typeof input.prompt === "string" ? input.prompt : "";
  if (!root || !input.session) return null;
  // A host notice (a finished background task) is not a prompt of the user.
  if (text.startsWith("<task-notification>")) return null;

  const info = hostInfo(root, host);
  const invoke = info.invokePrefix || "/";
  const prefix = prefixOf(root);
  const first = commandLine(text);
  const skill = Object.keys(SKILLS).find(
    (name) => first === `${invoke}${prefix}${name}` || first.startsWith(`${invoke}${prefix}${name} `)
  );

  if (!skill) {
    const run = sessionRun(root, input.session);
    if (!run || run.state !== "paused" || run.noticed) return null;
    save(root, { ...run, noticed: true });
    return HOSTS[host].context(
      `seh run ${run.run} is paused: ${run.stop.text}. If this message answers it, run \`${gate(root)} resume ${run.run}\` before you continue the run.`
    );
  }

  cleanUp(root);
  const previous = sessionRun(root, input.session);
  if (previous && previous.state !== "closed") save(root, { ...previous, state: "closed", replaced: true });
  const mode = (/^Mode:[ \t]*(interactive|critical|autonomous)[ \t]*$/m.exec(text) || [])[1] || null;
  const run = {
    run: crypto.randomBytes(5).toString("hex"),
    session: input.session,
    host,
    skill,
    seq: Date.now(),
    time: new Date().toISOString(),
    root,
    args: first.split(/\s+/).slice(1),
    mode,
    tasks: [],
    state: "armed",
    blocks: 0,
    progress: "",
  };
  save(root, run);

  const spec = SKILLS[skill];
  const agentsDir = info.agentsDir || ".claude/agents";
  const ext = agentExt(info);
  const script = `${gate(root)}`;
  return HOSTS[host].context(
    [
      `seh run gate: run ${run.run} (${invoke}${prefix}${skill}). This turn may not end before every task of the run is at: ${spec.expected}.`,
      `Read before work: .seh/references/orchestration.md (R12), ${spec.agents.map((a) => `${agentsDir}/${a}${ext}`).join(", ")}.`,
      `As soon as the task keys are known: \`${script} tasks ${run.run} <key>... --mode <interactive|critical|autonomous>\`.`,
      `Pass \`--run ${run.run}\` to every set-status call and \`Run: ${run.run}\` to every agent launch.`,
      `To end earlier, register why first: ${howToStop(root, run)}.`,
    ].join("\n")
  );
}

const agentExt = (info) => (info.agentFormat === "codex-toml" ? ".toml" : ".md");

function receiptsFor(root, run) {
  const base = path.join(root, ".seh", "local", "receipts");
  return run.tasks.map((key) => {
    const slash = key.indexOf("/");
    const project = slash > 0 ? key.slice(0, slash) : "";
    const task = slash > 0 ? key.slice(slash + 1) : key;
    const name = basename(taskDirs(root, project, task), task);
    let projects = [project];
    if (!project && exists(base)) {
      projects = ["", ...fs.readdirSync(base).filter((n) => fs.statSync(path.join(base, n)).isDirectory())];
    }
    const found = projects
      .map((p) => path.join(base, p, `${name}.json`))
      .filter(exists)
      .map(readJson);
    const own = found.find((r) => r.run === run.run);
    return { key, name, project, own, latest: own || found[0] };
  });
}

function registered(root, project) {
  if (!project || !exists(path.join(root, "seh.workspace.json"))) return undefined;
  const { projects } = require("./workspace.cjs");
  return projects(root).find((p) => p.name === project);
}

// The artifacts dir of a project that keeps its seh files apart, else "".
function artifactsOf(root, project) {
  const hit = registered(root, project);
  return hit && hit.artifacts !== hit.dir ? hit.artifacts : "";
}

// Where the specs of a task may be: the checkout and the task worktree, or only
// the artifacts dir.
function taskDirs(root, project, task) {
  const apart = artifactsOf(root, project);
  if (apart) return [apart].filter(exists);
  const hit = registered(root, project);
  const dir = hit ? path.resolve(root, hit.dir) : root;
  return [dir, path.join(dir, ".git", "seh-worktrees", task)].filter(exists);
}

function specStatus(root, project, task) {
  const name = basename(taskDirs(root, project, task), task);
  for (const dir of taskDirs(root, project, name)) {
    const file = path.join(dir, "docs", "features", `${name}.feature.md`);
    if (exists(file)) return frontmatter(fs.readFileSync(file, "utf8"), "status");
  }
  return "";
}

// A change recorded in the task's log file after its newest work. A log kept on a
// tracker is not read: the hook makes no network call.
function hasOpenChange(root, project, task) {
  const name = basename(taskDirs(root, project, task), task);
  const file = taskDirs(root, project, name)
    .reverse() // the task worktree first
    .map((dir) => path.join(dir, "docs", "feature-log", `${name}.log.md`))
    .find(exists);
  return Boolean(file) && changeOpen(parseLog(fs.readFileSync(file, "utf8")));
}

function statusStrings(root) {
  try {
    return require("./config.cjs").load(root).config.agents.statuses || {};
  } catch {
    return {};
  }
}

function stepOf(root, value) {
  const map = statusStrings(root);
  return Object.keys(RANK).find((step) => map[step] === value) || "";
}

// What is missing, in words the agent can act on.
function reason(root, run, receipts, info) {
  const spec = SKILLS[run.skill];
  const agentsDir = info.agentsDir || ".claude/agents";
  const ext = agentExt(info);
  const stageOf = (step, key) => {
    const finished = step === "implemented" || step === "in review";
    if (finished && run.skill !== "checkit") {
      const slash = key.indexOf("/");
      const project = slash > 0 ? key.slice(0, slash) : "";
      if (hasOpenChange(root, project, key.slice(slash + 1))) return "implementer";
    }
    if (run.skill === "checkit" || finished) return "reviewer";
    if (!step) return run.skill === "runit" ? "architect" : "implementer";
    return "implementer";
  };
  const keys = receipts.length ? receipts.map((r) => r.key) : run.args.slice(0, 1);
  const lines = keys.map((key) => {
    const hit = receipts.find((r) => r.key === key);
    if (hit && hit.own && spec.complete(hit.own)) return null;
    const slash = key.indexOf("/");
    const project = slash > 0 ? key.slice(0, slash) : "";
    const apart = artifactsOf(root, project);
    const value = specStatus(root, apart ? project : "", key.slice(slash + 1));
    const step = (hit && hit.latest && hit.latest.step) || stepOf(apart || root, value);
    const stage = stageOf(step, key);
    let line = `${key}: status ${value || step || "unknown"}; next stage: ${stage} (${agentsDir}/${stage}${ext})`;
    if (hit && hit.latest && !hit.own) line += "; its receipt is not from this run, call set-status with --run";
    return line;
  }).filter(Boolean);
  return [
    `seh run gate: run ${run.run} is not finished. Expected: ${spec.expected}.`,
    ...(receipts.length ? [] : [`No task named yet: \`${gate(root)} tasks ${run.run} <key>...\`.`]),
    ...(lines.length ? lines : [`next stage: ${stageOf("")} (${agentsDir}/${stageOf("")}${ext})`]),
    `Do the next stage now; every status change is \`.seh/scripts/set-status <task> <step> --run ${run.run}\`.`,
    `If the run cannot go on, register why: ${howToStop(root, run)}.`,
  ].join("\n");
}

function check(host, input) {
  const root = findRoot(input.root || input.cwd || process.cwd());
  if (!root || !input.session) return null;
  const run = sessionRun(root, input.session);
  if (!run || run.state !== "armed") return null;
  const spec = SKILLS[run.skill];
  if (!spec) throw new Error(`run ${run.run} has an unknown skill`);

  const receipts = receiptsFor(root, run);
  if (receipts.length && receipts.every((r) => r.own && spec.complete(r.own))) {
    save(root, { ...run, state: "closed" });
    return null;
  }
  if (input.busy) return null;

  const progress = JSON.stringify([
    run.tasks,
    receipts.map((r) => r.own && [r.name, r.own.step, r.own.time]),
  ]);
  const blocks = progress === run.progress ? run.blocks : 0;
  if (blocks >= LIMIT) {
    save(root, { ...run, state: "gave-up" });
    const last = receipts.length
      ? receipts.map((r) => `${r.key}: ${(r.latest && r.latest.step) || "no receipt"}`).join(", ")
      : "no task named";
    return HOSTS[host].warn(
      `seh run gate gave up on run ${run.run} after ${LIMIT} blocks without progress. The run is NOT finished. Last known status: ${last}.`
    );
  }
  save(root, { ...run, blocks: blocks + 1, progress });
  return HOSTS[host].block(reason(root, run, receipts, hostInfo(root, host)));
}

function options(args, names) {
  const out = { rest: [] };
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith("--")) out.rest.push(args[i]);
    else {
      const name = args[i].slice(2);
      if (!names.includes(name)) throw new Blocked(`unknown option ${args[i]}`, "see the usage in run-gate");
      if (!args[i + 1] || args[i + 1].startsWith("--")) throw new Blocked(`missing value for ${args[i]}`, "pass it");
      if (name === "attempt") (out.attempt = out.attempt || []).push(args[++i]);
      else out[name] = args[++i];
    }
  }
  return out;
}

function agentRoot() {
  const root = findRoot(process.cwd());
  if (!root) throw new Blocked("seh install has not been run here", "run seh install");
  return root;
}

function tasks(args) {
  const opt = options(args, ["mode"]);
  const [id, ...keys] = opt.rest;
  const root = agentRoot();
  const run = loadRun(root, id);
  if (!keys.length) throw new Blocked("no task key", "tasks <run> <key>...");
  if (keys.some((k) => !/^(?:[A-Za-z0-9][A-Za-z0-9._-]*\/)?[A-Za-z0-9][A-Za-z0-9._-]*$/.test(k))) {
    throw new Blocked("invalid task key", "pass task basenames or issue keys");
  }
  if (opt.mode && !MODES.includes(opt.mode)) throw new Blocked(`unknown mode ${opt.mode}`, `use ${MODES.join(", ")}`);
  // A mode is only tightened: autonomous stays autonomous.
  const mode = run.mode === "autonomous" ? run.mode : opt.mode || run.mode;
  save(root, { ...run, tasks: [...new Set(keys)], mode });
  return ["OK", `run: ${run.run}`, `tasks: ${[...new Set(keys)].join(", ")}`, `mode: ${mode || "not set"}`];
}

// A stop over red tests needs different attempts, or the output of the base.
function testsProof(opt) {
  const todo = `add ${ATTEMPTS} different --attempt "<what you tried>", or --base-output <file>`;
  if (opt["base-output"] !== undefined) {
    const file = path.resolve(opt["base-output"]);
    const stat = exists(file) ? fs.statSync(file) : null;
    if (!stat || !stat.isFile() || !stat.size) throw new Blocked(`no output of the base in ${file}`, todo);
    return { baseOutput: file };
  }
  const attempts = [...new Set((opt.attempt || []).map((a) => a.trim().replace(/\s+/g, " ")).filter(Boolean))];
  if (attempts.length < ATTEMPTS) {
    throw new Blocked(`${attempts.length} different attempts, ${ATTEMPTS} are needed`, todo);
  }
  return { attempts };
}

function stop(args) {
  let handed = null;
  const at = args.indexOf("--handed-off");
  if (at >= 0) {
    handed = args.slice(at + 1);
    args = args.slice(0, at);
  }
  const opt = options(args, ["blocked", "evidence", "question", "kind", "text", "attempt", "base-output"]);
  const root = agentRoot();
  const run = loadRun(root, opt.rest[0]);
  if (run.state === "closed") throw new Blocked(`run ${run.run} is closed`, "nothing to register");
  if ([handed, opt.blocked, opt.question].filter((v) => v !== undefined && v !== null).length !== 1) {
    throw new Blocked("one reason is needed", "pass --blocked, --question or --handed-off");
  }
  let record;
  if (handed) {
    if (!handed.length || handed.some((s) => !s || s.startsWith("--"))) {
      throw new Blocked("no session named", "--handed-off <session>...");
    }
    record = { type: "handed-off", sessions: handed, text: `keys run in ${handed.join(", ")}` };
  } else if (opt.blocked) {
    if (!opt.evidence || !opt.evidence.trim()) {
      throw new Blocked("no evidence of the attempt", 'add --evidence "<the failing line>"');
    }
    if (!STOPS.includes(opt.kind)) {
      throw new Blocked(opt.kind ? `unknown kind ${opt.kind}` : "missing --kind", `use --kind ${STOPS.join(" or --kind ")}`);
    }
    const proof = opt.kind === "tests" ? testsProof(opt) : {};
    record = { type: "blocked", kind: opt.kind, text: opt.blocked, evidence: opt.evidence, ...proof };
  } else {
    const kinds = `use one of ${KINDS.join(", ")}`;
    if (!/^Q\d+$/.test(opt.question)) throw new Blocked("invalid question id", "--question Q<n>");
    if (!opt.kind) throw new Blocked("missing --kind", kinds);
    if (!KINDS.includes(opt.kind)) throw new Blocked(`unknown kind ${opt.kind}`, kinds);
    if (opt.kind === "version") {
      throw new Blocked(
        "nobody asks about a version during a task",
        "the Reviewer sets the version after acceptance; go on with the run"
      );
    }
    if (run.mode === "autonomous") {
      throw new Blocked("autonomous mode asks no questions", "decide, record Q<n> in the log and go on");
    }
    if (!opt.text || !opt.text.trim()) throw new Blocked("missing --text", 'add --text "<question>"');
    record = { type: "question", id: opt.question, kind: opt.kind, text: `${opt.question}: ${opt.text}` };
  }
  save(root, { ...run, state: "paused", noticed: false, stop: { ...record, time: new Date().toISOString() } });
  return ["OK", `run: ${run.run}`, `paused: ${record.text}`];
}

function resume(args) {
  const root = agentRoot();
  const run = loadRun(root, args[0]);
  if (run.state === "armed") return ["UNCHANGED", `run: ${run.run}`];
  if (run.state !== "paused") throw new Blocked(`run ${run.run} is ${run.state}`, "start the skill again");
  const { stop: _done, ...kept } = run;
  save(root, { ...kept, state: "armed", blocks: 0, progress: "" });
  return ["OK", `run: ${run.run}`, `expected: ${SKILLS[run.skill].expected}`];
}

// A hook never traps the user: any failure allows the end and says so.
function hook(command, args) {
  let name = "";
  try {
    const opt = options(args, ["host"]);
    name = opt.host;
    const host = HOSTS[name];
    if (!host) throw new Error(`unknown host ${name}`);
    const raw = JSON.parse(fs.readFileSync(0, "utf8"));
    if (!raw || typeof raw !== "object" || !raw.session_id) throw new Error("unknown hook input");
    // Cursor also runs the hooks of .claude/settings.json, with its own input; its own hooks handle it.
    if (name !== "cursor" && raw.cursor_version) return;
    const out = (command === "prompt" ? prompt : check)(name, host.read(raw));
    if (out) process.stdout.write(`${JSON.stringify(out)}\n`);
  } catch (err) {
    const text = `seh run gate is off for this turn: ${err.message}`;
    process.stdout.write(`${JSON.stringify((HOSTS[name] || HOSTS["claude-code"]).warn(text))}\n`);
    process.stderr.write(`${text}\n`);
  }
}

function main([command, ...args]) {
  if (command === "prompt" || command === "check") return hook(command, args);
  const run = { tasks, stop, resume }[command];
  try {
    if (!run) throw new Blocked(`unknown command ${command}`, "use prompt, check, tasks, stop or resume");
    process.stdout.write(`${run(args).join("\n")}\n`);
  } catch (err) {
    process.stdout.write(err instanceof Blocked ? `${err.message}\n` : `BLOCKED: ${err.message} — fix that and retry\n`);
    process.exitCode = 1;
  }
}

main(process.argv.slice(2));
