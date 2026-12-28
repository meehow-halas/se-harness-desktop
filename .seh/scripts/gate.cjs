"use strict";

// The gates of a task: what the spec asks to be shown, and what the receipt
// holds about it. The logic of the sh script `gate`; task-state.cjs uses the
// same for set-status. Output is the OK / UNCHANGED / BLOCKED: contract.

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawn, spawnSync } = require("child_process");
const versionFiles = require("./version-files.cjs");

// Required late: task-state.cjs requires this file.
const state = () => require("./task-state.cjs");

class Blocked extends Error {
  constructor(what, todo) {
    super(`BLOCKED: ${what} — ${todo}`);
  }
}

// A BLOCKED: line of another seh script is passed on as it is.
class Relay extends Error {}

const sha = (data) => crypto.createHash("sha256").update(data).digest("hex");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const readOr = (file, fallback) => {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return fallback;
  }
};

// ---- gates of the spec ----

const KINDS = ["command", "source", "human"];
const IMPLIED = { id: "G1", kind: "command", text: "the change" };

// Lines of the "## Gates" section, or null without one. Code blocks and HTML
// comments are not part of the spec.
function section(text) {
  let fence = null;
  let lines = null;
  for (const line of text.replace(/<!--[\s\S]*?-->/g, "").split(/\r?\n/)) {
    const mark = /^\s*(`{3,}|~{3,})/.exec(line);
    if (fence) {
      if (mark && mark[1].startsWith(fence)) fence = null;
      continue;
    }
    if (mark) {
      fence = mark[1];
      if (lines) lines.push(line);
      continue;
    }
    if (lines && /^#{1,2}[ \t]/.test(line)) break;
    if (lines) lines.push(line);
    else if (/^##[ \t]+Gates[ \t]*#*[ \t]*$/.test(line)) lines = [];
  }
  return lines;
}

// Links and paths a gate line names.
function links(text) {
  const found = [];
  let rest = text.replace(/\[[^\]]*\]\(<?([^()\s>]*(?:\([^()\s]*\)[^()\s>]*)*)>?\)/g, (all, to) => {
    found.push(to);
    return " ";
  });
  rest = rest.replace(/`([^`]+)`/g, (all, inner) => {
    if (!/[/]|\.[A-Za-z][A-Za-z0-9]*$/.test(inner)) return all;
    found.push(inner);
    return " ";
  });
  rest = rest.replace(/https?:\/\/[^\s<>"'`]+/g, (url) => {
    let out = url.replace(/[.,;:!?\]]+$/, "");
    while (out.endsWith(")") && out.split("(").length < out.split(")").length) out = out.slice(0, -1);
    found.push(out);
    return " ";
  });
  const file = /(?:^|[\s(])((?:\.{0,2}\/)?(?:[\w.@-]+\/)+[\w.@-]*\.[A-Za-z0-9]+|[\w@-][\w.@-]*\.(?:pen|fig|png|jpe?g|svg|pdf|md|ya?ml|json))(?=$|[\s,;:.)])/g;
  for (const m of rest.matchAll(file)) found.push(m[1]);
  return [...new Set(found.filter(Boolean))];
}

// { list, none }: none is the reason of "- none — <reason>".
function parseGates(text) {
  const lines = section(text);
  if (lines === null) return { list: [{ ...IMPLIED }], none: null };
  const list = [];
  let none = null;
  const bad = (what, line) => new Blocked(`${what} in the spec: ${line.trim()}`, "fix the Gates section of the spec");
  for (const line of lines) {
    if (!line.trim()) continue;
    const empty = /^[-*][ \t]+none\b(.*)$/i.exec(line);
    if (empty) {
      const reason = /^[ \t]*[—–-]+[ \t]*(\S.*)$/.exec(empty[1]);
      if (!reason) throw bad("a gate line with no reason after none", line);
      if (list.length || none !== null) throw bad("none beside another gate line", line);
      none = reason[1].trim();
      continue;
    }
    const m = /^[-*][ \t]+(G[1-9]\d*)[ \t]+(command|source|human):[ \t]*(\S.*?)[ \t]*$/.exec(line);
    if (!m) throw bad("a malformed gate line", line);
    if (none !== null) throw bad("a gate beside none", line);
    const [, id, kind, what] = m;
    if (list.some((g) => g.id === id)) throw bad(`a repeated gate id ${id}`, line);
    if (kind === "source" && !links(what).length) throw bad("a source gate that links nothing", line);
    list.push({ id, kind, text: what });
  }
  if (!list.length && none === null) {
    throw new Blocked("the Gates section of the spec is empty", "name the gates, or write - none — <reason>");
  }
  return { list, none };
}

// agents.gates.always, as far as it applies to this task.
function standingGates(ctx, facts) {
  const gates = ctx.agents.gates;
  const always = gates && gates.always;
  if (always === undefined || always === null) return [];
  const fail = (what) => new Blocked(`agents.gates.always${what}`, "fix the config or run /_setit");
  if (!Array.isArray(always)) throw fail(" must be a list");
  const filled = (v) => typeof v === "string" && v.trim() !== "";
  return always.flatMap((gate, i) => {
    const at = `[${i}]`;
    if (!gate || !KINDS.includes(gate.kind) || !filled(gate.text)) throw fail(`${at} needs a kind and a text`);
    if (gate.kind === "command" && !filled(gate.command)) throw fail(`${at} needs a command`);
    if (gate.kind === "source" && !links(gate.text).length) throw fail(`${at} links nothing`);
    if (![undefined, "ui", "bug"].includes(gate.when)) throw fail(`${at}.when must be ui or bug`);
    if ((gate.when === "ui" && !facts.ui) || (gate.when === "bug" && !facts.bug)) return [];
    const command = gate.kind === "command" ? gate.command : undefined;
    return [{ id: `P${i + 1}`, kind: gate.kind, text: gate.text, standing: true, ...(command && { command }) }];
  });
}

// The gates of the task, from the spec in its store and the config.
function gatesOf(ctx) {
  const { frontmatter, item, specPath, writes } = state();
  const file = specPath(ctx);
  const local = file ? fs.readFileSync(file, "utf8") : "";
  let body = local;
  let type = frontmatter(local, "type");
  if (writes(ctx, "spec")) {
    const remote = item(ctx);
    // A tracker's markdown escapes punctuation. An empty body: not moved yet.
    if (remote.spec.trim()) body = remote.spec.replace(/\\([\\`*_[\]()#+\-.!|>~<])/g, "$1");
    const bug = (ctx.tracker.workItemTypes || {}).bug;
    if (!type && bug && remote.type === bug) type = "bug";
  } else if (!file) {
    throw new Blocked(`${ctx.task} has no spec`, "pass the task basename or issue key");
  }
  const parsed = parseGates(body);
  const facts = { ui: frontmatter(local, "ui") === "true", bug: type === "bug" };
  return { list: [...parsed.list, ...standingGates(ctx, facts)], none: parsed.none };
}

const textHash = (gate) => sha(JSON.stringify([gate.kind, gate.text, gate.command || ""]));

// ---- state of the code ----

const SEH_DOCS = /^docs\/(features|prompt|feature-log|designs|tests|archive|backlog|plans|brainstorm|run-reports|lessons)\//;

const skipped = (rel) => rel === ".seh" || rel.startsWith(".seh/") || SEH_DOCS.test(rel) || path.posix.basename(rel) === "CHANGELOG.md";

// The text with the project's own version taken out: every occurrence that the
// version parser reads, so a dependency with the same number stays.
function withoutVersion(rel, text) {
  if (path.posix.basename(rel) === "package-lock.json") {
    try {
      const data = JSON.parse(text);
      delete data.version;
      for (const [key, entry] of Object.entries(data.packages || {})) {
        if (!key.includes("node_modules/")) delete entry.version;
      }
      return JSON.stringify(data);
    } catch {
      return text;
    }
  }
  const parse = versionFiles.parserFor(rel);
  if (!parse) return text;
  let found;
  try {
    found = parse(text);
  } catch {
    return text;
  }
  const mark = "seh-own-version";
  const values = [...new Set(Object.values(found).flatMap((v) => v.split(", ")))].filter(Boolean);
  let out = text;
  let seen = JSON.stringify(found);
  for (const value of values) {
    for (let at = out.indexOf(value); at !== -1; at = out.indexOf(value, at + 1)) {
      const probe = out.slice(0, at) + mark + out.slice(at + value.length);
      let now;
      try {
        now = JSON.stringify(parse(probe));
      } catch {
        continue;
      }
      if (now !== seen) {
        out = probe;
        seen = now;
      }
    }
  }
  return out;
}

function lsFiles(dir, ...args) {
  const r = spawnSync("git", ["-C", dir, "ls-files", "-z", ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Blocked("git cannot list the files of the task", "check the repository and retry");
  return r.stdout.split("\0").filter(Boolean);
}

function digest(rel, file) {
  let stat;
  try {
    stat = fs.lstatSync(file);
  } catch {
    return null; // deleted: the same before and after the commit of it
  }
  if (stat.isSymbolicLink()) return `link ${fs.readlinkSync(file)}`;
  if (stat.isDirectory()) {
    // A submodule or a repository inside.
    const run = (...args) => spawnSync("git", ["--no-optional-locks", "-C", file, ...args], { encoding: "utf8" }).stdout || "";
    return `repo ${run("rev-parse", "HEAD")}${run("status", "--porcelain")}`;
  }
  if (!stat.isFile()) return null;
  let body = fs.readFileSync(file);
  if (path.posix.basename(rel) === "package-lock.json" || versionFiles.parserFor(rel)) {
    body = withoutVersion(rel, body.toString("utf8"));
  }
  return `${stat.mode & 0o111 ? "x" : "-"} ${sha(body)}`;
}

// Reads only: nothing is written to the index or the object store.
function snapshot(ctx) {
  const listed = ctx.gitOn ? lsFiles(ctx.work, "--cached", "--others", "--exclude-standard") : versionFiles.walk(ctx.work);
  const files = new Map();
  for (const rel of [...new Set(listed)].sort()) {
    if (skipped(rel)) continue;
    const found = digest(rel, path.join(ctx.work, rel));
    if (found !== null) files.set(rel, found);
  }
  return files;
}

const treeHash = (files) => sha([...files].map(([rel, d]) => `${rel}\0${d}\n`).join(""));

// ---- results ----

const OF_THE_CODE = ["met", "red", "timed-out", "pre-existing"];

function stateOf(gate, result, tree) {
  if (!result || !result.state) return "open";
  if (result.hash !== textHash(gate)) return "stale";
  if (gate.kind === "command" && OF_THE_CODE.includes(result.state) && result.tree !== tree()) return "stale";
  if (result.state !== "read") return result.state;
  const read = new Set(result.items.map((i) => i.source));
  return links(gate.text).every((l) => read.has(l)) ? "met" : "open";
}

// { list: [{ gate, state, result }], none }
function evaluate(ctx) {
  const { list, none } = gatesOf(ctx);
  const results = ctx.receipt.gates || {};
  let hash = null;
  const tree = () => hash || (hash = treeHash(snapshot(ctx)));
  return {
    none,
    list: list.map((gate) => ({ gate, result: results[gate.id], state: stateOf(gate, results[gate.id], tree) })),
  };
}

// Read again: another call may have written while this one ran.
function record(ctx, id, result) {
  const { writeAtomic } = state();
  let receipt;
  try {
    receipt = JSON.parse(readOr(ctx.receiptFile, "{}"));
  } catch {
    throw new Blocked(`${ctx.receiptFile} is unreadable`, "remove it and record the gates again");
  }
  const old = (receipt.gates || {})[id];
  // A failure on the base stays until a green run of the gate.
  const proof = result.state !== "met" && old && old.proof;
  const gates = { ...receipt.gates, [id]: { ...result, time: new Date().toISOString(), ...(proof && { proof }) } };
  writeAtomic(ctx.receiptFile, `${JSON.stringify({ ...receipt, task: ctx.name, gates }, null, 2)}\n`);
}

// ---- running commands ----

function timeLimit(ctx) {
  const value = ctx.agents.gates && ctx.agents.gates.timeLimit;
  if (value === undefined || value === null) return 180;
  if (typeof value !== "number" || !(value > 0)) {
    throw new Blocked("agents.gates.timeLimit must be a positive number of seconds", "fix the config");
  }
  return value;
}

function alive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === "EPERM";
  }
}

function signalGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
  } catch {
    // no process of the group is left
  }
}

async function terminate(pid) {
  signalGroup(pid, "SIGTERM");
  for (let i = 0; i < 20 && alive(-pid); i++) await sleep(50);
  signalGroup(pid, "SIGKILL");
  for (let i = 0; i < 40 && alive(-pid); i++) await sleep(50);
}

const lockFile = () => path.join(os.tmpdir(), `seh-gate-${process.getuid ? process.getuid() : "user"}.lock`);
const holderOf = (file) => readOr(file, null);

// A link appears with its content at once, so a lock is never seen half made.
async function acquire(limit, stopped) {
  const lock = lockFile();
  const mine = String(process.pid);
  const own = `${lock}.${mine}`;
  fs.writeFileSync(own, mine);
  const until = Date.now() + limit * 1000;
  try {
    while (!stopped()) {
      try {
        fs.linkSync(own, lock);
        return () => {
          if (holderOf(lock) === mine) fs.rmSync(lock, { force: true });
        };
      } catch (err) {
        if (err.code !== "EEXIST") {
          throw new Blocked(`the gate lock cannot be made (${err.message})`, "check the system temp directory");
        }
      }
      const holder = holderOf(lock);
      if (holder === null) continue;
      if (!(Number(holder) > 0 && alive(Number(holder)))) {
        takeOver(lock, holder);
        continue;
      }
      if (Date.now() >= until) {
        throw new Blocked(
          `another gate command (process ${holder}) did not finish in ${limit} s`,
          `retry when it ends; the lock is ${lock}`
        );
      }
      await sleep(100);
    }
    return () => {};
  } finally {
    fs.rmSync(own, { force: true });
  }
}

// Moved aside first: only one of the waiting processes gets the dead lock.
function takeOver(lock, dead) {
  const aside = `${lock}.stale.${process.pid}`;
  try {
    fs.renameSync(lock, aside);
  } catch {
    return;
  }
  if (holderOf(aside) !== dead) {
    try {
      fs.linkSync(aside, lock);
    } catch {
      // a newer lock is there
    }
  }
  fs.rmSync(aside, { force: true });
}

// Runs <work> while holding the machine-wide lock. work(run, stopped):
// run(command, dir, log) resolves to { status, signal, timedOut }, stopped()
// names the signal this process got. An interrupt ends the running group.
async function exclusive(ctx, work) {
  const limit = timeLimit(ctx);
  const signals = ["SIGINT", "SIGTERM", "SIGHUP"];
  let caught = null;
  let kill = null;
  const note = (signal) => {
    caught = signal;
    if (kill) kill();
  };
  const stopped = () => caught;

  async function run(command, dir, log) {
    fs.mkdirSync(path.dirname(log), { recursive: true });
    const out = fs.openSync(log, "w");
    const env = { ...process.env };
    delete env.SEH_WS_ROOT;
    // A group of its own, so that all of it can be ended.
    const child = spawn("nice", ["-n", "10", "sh", "-c", command], { cwd: dir, env, detached: true, stdio: ["ignore", out, out] });
    fs.closeSync(out);
    let ending = null;
    let timedOut = false;
    kill = () => ending || (ending = terminate(child.pid));
    const timer = setTimeout(() => {
      timedOut = true;
      kill();
    }, limit * 1000);
    try {
      const [status, signal] = await new Promise((resolve, reject) => {
        child.on("error", reject);
        child.on("exit", (code, sig) => resolve([code, sig]));
      });
      // A signal to this process may still be on its way.
      await sleep(20);
      if (ending) await ending;
      return { status, signal, timedOut };
    } finally {
      clearTimeout(timer);
      kill = null;
    }
  }

  signals.forEach((s) => process.on(s, note));
  let release = null;
  try {
    // Time spent waiting is not part of the limit of the command.
    release = await acquire(limit * 5, stopped);
    if (caught) throw new Blocked(`stopped by ${caught} while waiting for the gate lock`, "retry");
    return await work(run, stopped, limit);
  } finally {
    if (release) release();
    signals.forEach((s) => process.removeListener(s, note));
  }
}

const logFile = (ctx, id) => path.join(ctx.outputDir, `${ctx.name}.${id}.log`);

// ---- the gate script ----

const USAGE = "usage: gate list|run|read|accept|waive|unmet <task> [<G>] [--command|--source|--took|--words|--reason <value>]";
const OPTIONS = { list: [], run: ["command"], read: ["source", "took"], accept: ["words"], waive: ["words"], unmet: ["reason"] };
const ONLY = { run: "command", read: "source", accept: "human" };

function parseArgs(args) {
  const rest = [];
  const options = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith("--")) {
      const value = args[i + 1];
      if (value === undefined || !value.trim()) throw new Blocked(`missing value for ${args[i]}`, USAGE);
      options[args[i].slice(2)] = value;
      i += 1;
    } else {
      rest.push(args[i]);
    }
  }
  const [action, task, id] = rest;
  if (!Object.prototype.hasOwnProperty.call(OPTIONS, action) || rest.length !== (action === "list" ? 2 : 3)) {
    throw new Blocked("missing or unknown gate call", USAGE);
  }
  for (const name of Object.keys(options)) {
    if (!OPTIONS[action].includes(name)) throw new Blocked(`unknown option --${name}`, USAGE);
  }
  for (const name of OPTIONS[action]) {
    if (name !== "command" && !options[name]) throw new Blocked(`missing --${name}`, USAGE);
  }
  return { action, task, id, options };
}

function listed(ctx) {
  const { list, none } = evaluate(ctx);
  return [
    "OK",
    `task: ${ctx.name}`,
    ...(none === null ? [] : [`none: ${none}`]),
    ...list.flatMap(({ gate, state: at, result }) => {
      const read = new Set(at !== "stale" && result && result.items ? result.items.map((i) => i.source) : []);
      return [
        `gate: ${gate.id} ${gate.kind} ${at} — ${gate.text}`,
        ...(gate.standing && gate.command ? [`command: ${gate.id} ${gate.command}`] : []),
        ...(gate.kind === "source" ? links(gate.text).map((l) => `link: ${gate.id} ${read.has(l) ? "read" : "unread"} ${l}`) : []),
        ...(result && result.log ? [`output: ${gate.id} ${result.log}`] : []),
      ];
    }),
  ];
}

const answer = (ctx, gate, at, more = [], word = "OK") => [word, `task: ${ctx.name}`, `gate: ${gate.id} ${gate.kind} ${at}`, ...more];

async function runGate(ctx, gate, given) {
  if (gate.standing && given !== undefined) {
    throw new Blocked(`${gate.id} is a standing gate, its command is in the config`, "call gate run without --command");
  }
  const command = gate.standing ? gate.command : given;
  if (!command) throw new Blocked("missing --command", USAGE);
  const log = logFile(ctx, gate.id);
  const old = (ctx.receipt.gates || {})[gate.id];
  if (old && old.command === command && stateOf(gate, old, () => treeHash(snapshot(ctx))) === "met") {
    return answer(ctx, gate, "met", [`output: ${old.log}`], "UNCHANGED");
  }

  return exclusive(ctx, async (run, stopped, limit) => {
    const before = snapshot(ctx);
    const r = await run(command, ctx.work, log);
    if (stopped()) throw new Blocked(`${gate.id} was stopped by ${stopped()}`, "retry gate run");
    const after = snapshot(ctx);
    // A command that rewrote tracked files did not check what is there now.
    const rewrote = ctx.gitOn && lsFiles(ctx.work).some((rel) => before.has(rel) && before.get(rel) !== after.get(rel));
    const at = r.timedOut ? "timed-out" : r.status === 0 ? "met" : "red";
    const exit = r.status === null ? r.signal : r.status;
    record(ctx, gate.id, { kind: gate.kind, hash: textHash(gate), state: at, command, tree: treeHash(rewrote ? before : after), exit, log });
    if (at === "timed-out") {
      throw new Blocked(
        `${gate.id} is timed-out: over ${limit} s`,
        gate.standing
          ? `a standing gate cannot be narrowed: gate unmet ${ctx.name} ${gate.id} --reason "<text>"; see ${log}`
          : `narrow the command once, else gate unmet ${ctx.name} ${gate.id} --reason "<text>"; see ${log}`
      );
    }
    if (at === "red") throw new Blocked(`${gate.id} is red (exit ${exit})`, `see ${log}, fix and run it again`);
    const note = rewrote ? ["note: the command changed tracked files; run it again"] : [];
    return answer(ctx, gate, rewrote ? "stale" : "met", [`output: ${log}`, ...note]);
  });
}

async function gate(args) {
  const { action, task, id, options } = parseArgs(args);
  const ctx = state().context(task);
  if (action === "list") return listed(ctx);

  const { list } = gatesOf(ctx);
  const found = list.find((g) => g.id === id);
  if (!found) {
    throw new Blocked(`${ctx.name} has no gate ${id}`, `its gates: ${list.map((g) => g.id).join(", ") || "none"}`);
  }
  const kind = ONLY[action];
  if (kind && found.kind !== kind) {
    throw new Blocked(`${id} is a ${found.kind} gate`, `gate ${action} takes a ${kind} gate`);
  }
  if (action === "run") return runGate(ctx, found, options.command);

  const old = (ctx.receipt.gates || {})[id];
  const base = { kind: found.kind, hash: textHash(found) };
  if (action === "read") {
    const source = options.source.trim().replace(/^[<`]|[>`]$/g, "");
    const all = links(found.text);
    if (!all.includes(source)) {
      throw new Blocked(`${id} does not link ${source}`, `record one of: ${all.join(" ")}`);
    }
    const kept = old && old.hash === base.hash && old.items ? old.items.filter((i) => i.source !== source) : [];
    const result = { ...base, state: "read", items: [...kept, { source, took: options.took }] };
    record(ctx, id, result);
    const read = new Set(result.items.map((i) => i.source));
    return answer(ctx, found, stateOf(found, result), all.filter((l) => !read.has(l)).map((l) => `unread: ${l}`));
  }
  if (action === "unmet") {
    if (found.kind === "command" && old && old.hash === base.hash && ["red", "pre-existing"].includes(old.state)) {
      throw new Blocked(`${id} is red`, "a red check is fixed, or proven with set-status --pre-existing");
    }
    record(ctx, id, { ...base, state: "unmet", reason: options.reason });
    return answer(ctx, found, "unmet");
  }
  const at = action === "accept" ? "met" : "waived";
  record(ctx, id, { ...base, state: at, words: options.words });
  return answer(ctx, found, at);
}

// Prints the lines of <run>, or the one BLOCKED: line.
function cli(run) {
  run().then(
    (lines) => process.stdout.write(`${lines.join("\n")}\n`),
    (err) => {
      const known = err instanceof Relay || err instanceof Blocked;
      process.stdout.write(known ? `${err.message}\n` : `BLOCKED: ${err.message} — fix that and retry\n`);
      process.exitCode = 1;
    }
  );
}

module.exports = { Blocked, Relay, cli, evaluate, exclusive, links, logFile, parseGates };

if (require.main === module) cli(() => gate(process.argv.slice(2)));
