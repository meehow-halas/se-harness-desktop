"use strict";

// The logic of .seh/scripts/move-artifacts. CommonJS on purpose: it may run
// inside a project with "type": "module". Output is the OK / UNCHANGED /
// BLOCKED: contract. No file content is ever printed.

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawnSync } = require("child_process");
const { upsertRulesSection } = require("../references/codex-adapters.cjs");
const { compose, merge } = require("./config.cjs");

const USAGE =
  "usage: move-artifacts <plan|copy|clean|finish> <source> <destination> [--to seh-repo|project] [--keep-prd] [--with-old] [--closed <task>]";

const CONFIG = "harness.config.json";
const PROJECT_CONFIG = "harness.config.project.json";
const LOCAL_CONFIG = "harness.config.local.json";
const PROJECT_LOCAL = "harness.config.project.local.json";
const CHANGELOG = "CHANGELOG.md";
const REGISTRY = "seh.workspace.json";
const CREDENTIALS = "harness.credentials.local.json";
const PRD = "docs/prd.md";

class Blocked extends Error {
  constructor(what, todo) {
    super(`BLOCKED: ${what} — ${todo}`);
  }
}

// ---- small helpers ----

function lstat(file) {
  try {
    return fs.lstatSync(file);
  } catch (err) {
    if (err.code === "ENOENT" || err.code === "ENOTDIR") return null;
    throw err;
  }
}

const readText = (file) => {
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    return null;
  }
};

function readJson(file) {
  const text = readText(file);
  if (text === null) return null;
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    // The parser's message quotes the file.
    throw new Blocked(`${file} is not valid JSON`, "fix the file, then retry move-artifacts");
  }
}

const list = (dir) => {
  try {
    return fs.readdirSync(dir).sort();
  } catch {
    return [];
  }
};

const isObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const within = (file, dir) => file === dir || file.startsWith(dir + path.sep);
const posix = (file) => file.split(path.sep).join("/");
const oneLine = (text) => String(text).replace(/\s*\n\s*/g, " ").trim();

// Physical path of a file that may not exist yet. The last part is followed.
function physical(file) {
  if (fs.existsSync(file)) return fs.realpathSync(file);
  const up = path.dirname(file);
  return up === file ? file : path.join(physical(up), path.basename(file));
}

function gitRun(dir, args, input) {
  return spawnSync("git", ["-C", dir, ...args], { encoding: "utf8", input, maxBuffer: 64 * 1024 * 1024 });
}

function git(dir, ...args) {
  const r = gitRun(dir, args);
  return r.status === 0 ? r.stdout.replace(/\n$/, "") : null;
}

const hasRef = (dir, ref) => git(dir, "rev-parse", "--verify", "--quiet", `${ref}^{commit}`) !== null;
const behind = (dir) => Number(git(dir, "rev-list", "--count", "HEAD..@{upstream}") || 0) > 0;
const upstreamName = (dir) => git(dir, "rev-parse", "--abbrev-ref", "@{upstream}");

function writeAtomic(file, body, mode, tmp = `${file}.${process.pid}.tmp`) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.mkdirSync(path.dirname(tmp), { recursive: true });
  fs.rmSync(tmp, { force: true });
  fs.writeFileSync(tmp, body, { mode: mode === undefined ? 0o666 : mode });
  if (mode !== undefined) fs.chmodSync(tmp, mode);
  fs.renameSync(tmp, file);
}

function frontmatter(text, key) {
  const block = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/.exec(text || "");
  const line = block && new RegExp(`^${key}:[ \\t]*(.*)$`, "m").exec(block[1]);
  return line ? line[1].trim().replace(/^(["'])(.*)\1$/, "$2") : "";
}

// ---- the files seh writes in docs/ ----

const direct = (test) => (rel) => !rel.includes("/") && test(rel);
const ends = (suffix) => direct((name) => name.endsWith(suffix));
const design = direct((name) => name.endsWith(".design.md") || name === "ux-conventions.md");

const RECOGNISED = {
  "docs/features": ends(".feature.md"),
  "docs/prompt": ends(".prompt.md"),
  "docs/feature-log": ends(".log.md"),
  "docs/designs": design,
  "docs/archive/features": ends(".feature.md"),
  "docs/archive/prompt": ends(".prompt.md"),
  "docs/archive/feature-log": ends(".log.md"),
  "docs/archive/designs": design,
  "docs/tests": (rel, read) => ends(".test.md")(rel) && frontmatter(read(), "id") !== "",
  "docs/lessons": (rel, read) =>
    rel === "LESSONS.md" ||
    (/^[^/]+\/[^/]+\.md$/.test(rel) && frontmatter(read(), "group") !== "" && frontmatter(read(), "topic") !== ""),
  "docs/run-reports": direct((name) => /^\d{4}-\d{2}-\d{2}-\d{4}-shipit\.md$/.test(name)),
  "docs/brainstorm": direct((name) => /^.+-\d{4}-\d{2}-\d{2}\.md$/.test(name)),
};
const SEH_DIRS = Object.keys(RECOGNISED);
const inSehDirs = (rel) => SEH_DIRS.some((dir) => rel.startsWith(`${dir}/`));

// By name only: for files of a worktree.
function isSehPath(rel) {
  if (rel === PRD) return true;
  return SEH_DIRS.some(
    (dir) => rel.startsWith(`${dir}/`) && RECOGNISED[dir](rel.slice(dir.length + 1), () => "---\nid: x\ngroup: x\ntopic: x\n---")
  );
}

// Files and links below <dir>, links to directories not followed.
function walk(dir, prefix = "") {
  const out = [];
  for (const name of list(path.join(dir, prefix))) {
    const rel = prefix ? `${prefix}/${name}` : name;
    const at = lstat(path.join(dir, rel));
    if (at && at.isDirectory()) out.push(...walk(dir, rel));
    else if (at) out.push(rel);
  }
  return out;
}

function linkTargets(text) {
  const prose = text.replace(/^(```|~~~)[\s\S]*?^\1/gm, "").replace(/`[^`\n]*`/g, "");
  const out = [];
  for (const re of [
    /\]\(\s*(<[^>\n]*>|[^)\s]+)(?:\s+["'][^"'\n]*["'])?\s*\)/g,
    /^ {0,3}\[[^\]\n]+\]:\s*(<[^>\n]*>|\S+)/gm,
    /<(?:img|a)\s[^>]*?(?:src|href)="([^"]+)"/g,
  ]) {
    for (const m of prose.matchAll(re)) {
      let target = m[1].replace(/^<|>$/g, "").replace(/[#?].*$/, "");
      if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("/")) continue;
      try {
        target = decodeURIComponent(target);
      } catch {
        // A literal % is part of the name.
      }
      out.push(target);
    }
  }
  return out;
}

// The files of <source> to move, the ones that only look like it, and the links
// that will break.
function scanFiles(source, keepPrd) {
  const move = new Set();
  const unsure = new Map();
  const links = [];
  const symlinks = [];
  const obstacles = [];
  const escapes = (rel) => {
    const full = path.join(source, rel);
    const target = path.resolve(path.dirname(full), fs.readlinkSync(full));
    return !within(physical(target), source);
  };
  const reported = new Set();
  const outside = (rel) => {
    if (reported.has(rel)) return;
    reported.add(rel);
    obstacles.push(new Blocked(`${rel} is a symlink that points outside the project`, "replace it with the file, then retry"));
  };

  const take = (rel) => {
    const at = lstat(path.join(source, rel));
    if (!at) return;
    if (!at.isSymbolicLink()) move.add(rel);
    else if (escapes(rel)) outside(rel);
    else symlinks.push(rel);
  };

  // A directory that is itself a link is never walked: clean would delete
  // through it.
  const linked = (rel) => {
    const parts = rel.split("/");
    for (let i = 1; i <= parts.length; i += 1) {
      const at = parts.slice(0, i).join("/");
      const stat = lstat(path.join(source, at));
      if (stat && stat.isSymbolicLink()) return at;
    }
    return "";
  };
  for (const dir of SEH_DIRS) {
    const link = linked(dir);
    if (link) {
      if (escapes(link)) outside(link);
      else unsure.set(link, "a symlinked directory");
      continue;
    }
    for (const sub of walk(path.join(source, dir))) {
      const rel = `${dir}/${sub}`;
      const full = path.join(source, rel);
      const symlink = lstat(full).isSymbolicLink();
      // Do not read through a link that leaves the project.
      const gone = symlink && escapes(rel);
      if (RECOGNISED[dir](sub, () => (gone ? "---\nid: x\ngroup: x\ntopic: x\n---" : readText(full)))) take(rel);
      else unsure.set(rel, "does not look like a seh file");
    }
  }
  for (const rel of [CONFIG, CREDENTIALS]) take(rel);
  if (!keepPrd && !linked("docs")) take(PRD);

  // Files a moved file links to. A Set visits what is added while it is walked.
  for (const rel of move) {
    if (!rel.endsWith(".md")) continue;
    for (const target of linkTargets(readText(path.join(source, rel)) || "")) {
      const full = path.resolve(source, path.dirname(rel), target);
      if (!within(full, source) || !lstat(full)) continue;
      const to = posix(path.relative(source, full));
      if (move.has(to)) continue;
      const stat = lstat(full);
      if (inSehDirs(to) && !linked(path.posix.dirname(to)) && !stat.isDirectory()) {
        unsure.delete(to);
        take(to);
        if (symlinks.includes(to)) links.push([rel, to]);
      } else {
        links.push([rel, to]);
      }
    }
  }
  for (const rel of symlinks) {
    const full = path.join(source, rel);
    const target = posix(path.relative(source, physical(path.resolve(path.dirname(full), fs.readlinkSync(full)))));
    if (move.has(target)) move.add(rel);
    else unsure.set(rel, "a symlink to a file that stays in the project");
  }
  return { move: [...move].sort(), unsure, links: links.filter(([, to]) => !move.has(to)), obstacles };
}

// ---- generated files ----

const sectionMarkers = /<!-- seh:rules:(start|end) -->/;

function withoutSection(text) {
  if (!sectionMarkers.test(text)) return text;
  return upsertRulesSection(text, []);
}

// New text of a JSON file without seh's entries; "" when nothing is left.
function withoutEntries(text, edit) {
  const data = JSON.parse(text);
  if (!isObject(data) || !edit(data)) return text;
  return Object.keys(data).length ? `${JSON.stringify(data, null, 2)}\n` : "";
}

function dropFrom(holder, key, drop) {
  if (!isObject(holder) || !Array.isArray(holder[key])) return false;
  const kept = holder[key].filter((v) => !drop.includes(v));
  if (kept.length === holder[key].length) return false;
  if (kept.length) holder[key] = kept;
  else delete holder[key];
  return true;
}

function sharedEdits(hosts, prefixes, skills) {
  const edits = [];
  if (hosts.some((h) => h.rulesIndex === "agents-md")) edits.push(["AGENTS.md", withoutSection]);
  for (const host of hosts) {
    if (host.id === "opencode") {
      const glob = `${host.rulesDir.replace(/\/+$/, "")}/*${host.rulesExt}`;
      const file = `${path.posix.dirname(host.skillsDir)}/opencode.json`;
      edits.push([file, (text) => withoutEntries(text, (d) => dropFrom(d, "instructions", [glob]))]);
    }
    if (host.skillDedupe === "omp-settings") {
      const aliases = prefixes.flatMap((p) =>
        [...skills, "setit", "setit-se"].flatMap((name) => [`claude/${p}${name}`, `agents/${p}${name}`])
      );
      const file = `${path.posix.dirname(host.skillsDir)}/settings.json`;
      edits.push([
        file,
        (text) =>
          withoutEntries(text, (d) => {
            const changed = dropFrom(d.skills, "ignoredSkills", aliases);
            if (changed && !Object.keys(d.skills).length) delete d.skills;
            return changed;
          }),
      ]);
    }
  }
  return edits;
}

const agentExt = (host) => (host.agentFormat === "codex-toml" ? "toml" : "md");
const roleNames = (dir) => list(dir).filter((n) => n.endsWith(".md")).map((n) => n.slice(0, -3));

function adapter(seh, file, args) {
  const r = spawnSync(process.execPath, [path.join(seh, "references", file), ...args], { encoding: "utf8" });
  return r.status === 0 ? r.stdout : null;
}

// True when <file> is what seh generates for <role> on <host>, whatever model.
function sameAgent(seh, host, role, text, prefix) {
  const template = path.join(seh, "agents", `${role}.md`);
  const invoke = host.invokePrefix && host.invokePrefix !== "/" ? host.invokePrefix : "";
  // A host with another invoke prefix has it in place of the slash.
  const norm = (s) => {
    // Installed templates have the prefix already.
    const out = s.replace(/\r\n/g, "\n").split("_").join(prefix);
    return invoke ? out.split(`${invoke}${prefix}`).join(`/${prefix}`) : out;
  };
  if (host.agentFormat === "codex-toml") {
    const model = /^model = "(.*)"$/m.exec(text);
    const readOnly = role === "consultant" || role === "critic";
    const made = adapter(seh, "codex-adapters.cjs", [
      "agent",
      template,
      ...(model ? ["--model", model[1]] : []),
      ...(readOnly ? ["--read-only"] : []),
    ]);
    return made !== null && norm(made) === norm(text);
  }
  if (host.agentFormat === "omp-md") {
    const model = /^model: (".*")$/m.exec(text);
    if (!model) return false;
    const made = adapter(seh, "omp-adapters.cjs", ["agent", template, "--model", JSON.parse(model[1])]);
    return made !== null && norm(made) === norm(text);
  }
  const body = (s) => norm(s).replace(/^\uFEFF?---\n[\s\S]*?\n---\n?/, "").trim();
  const made = readText(template);
  return made !== null && body(made) === body(text);
}

// The names lessons-render gives the lessons under <dirs>.
const lessonRules = (dirs) =>
  new Set(
    dirs.flatMap((dir) =>
      walk(path.join(dir, "docs", "lessons")).flatMap((rel) => {
        const found = /^([^/]+)\/([^/]+)\.md$/.exec(rel);
        return found ? [`lesson-${found[1]}-${found[2]}`] : [];
      })
    )
  );

// What seh generated in <source>, told by its own .seh/. <dest> holds the
// lessons once the project's own are gone.
function scanGenerated(source, dest, config) {
  const out = { generated: [], old: [], unsure: new Map(), edits: [], ignoreLines: [] };
  const seh = path.join(source, ".seh");
  const table = readJson(path.join(seh, "references", "hosts.json"));
  if (!table) return out;
  const hosts = table.hosts;
  const first = (file) => (readText(path.join(seh, file)) || "").split(/\r?\n/)[0].trim();
  const prefix = first("PREFIX");
  const generatedPrefix = config && config.seh && config.seh.generatedPrefix;
  const prefixes = [...new Set([prefix, ...(typeof generatedPrefix === "string" ? [generatedPrefix] : [])])];
  const skills = list(path.join(seh, "skills")).filter((n) => n !== "setit" && n !== "setit-se");
  const roles = roleNames(path.join(seh, "agents"));
  const outdated = first("VERSION") !== first(path.join("local", "agents-version"));
  const members = (config && config.agents && config.agents.brainstorm && config.agents.brainstorm.members) || [];

  const lessons = lessonRules([source, dest]);
  // Never delete through a directory that leads out of the project.
  const own = (rel) => within(physical(path.dirname(path.join(source, rel))), source);
  const has = (rel) => Boolean(lstat(path.join(source, rel)));
  const add = (rel, into = out.generated) => {
    if (!has(rel) || into.includes(rel)) return;
    if (own(rel)) into.push(rel);
    else out.unsure.set(rel, "reached through a symlink that leaves the project");
  };

  for (const host of hosts) {
    if (host.agentsDir) {
      for (const role of roles) {
        const rel = `${host.agentsDir}/${role}.${agentExt(host)}`;
        out.ignoreLines.push(rel);
        const text = readText(path.join(source, rel));
        if (text === null) continue;
        if (sameAgent(seh, host, role, text, prefix)) add(rel);
        else if (outdated && text.includes(".seh/")) add(rel, out.old);
        else out.unsure.set(rel, "changed by hand or not from seh");
      }
    }
    for (const p of prefixes) {
      for (const name of skills) {
        add(`${host.skillsDir}/${p}${name}`);
        if (!host.commandsDir) continue;
        const rel = `${host.commandsDir}/${p}${name}.md`;
        const text = readText(path.join(source, rel));
        if (text === null) continue;
        if (/^Host: /m.test(text)) add(rel);
        else out.unsure.set(rel, "a command without the Host: line of seh");
      }
    }
    if (host.commandsDir && host.agentCommands) {
      for (const role of roles) {
        const rel = `${host.commandsDir}/${role}.md`;
        if (!has(rel)) continue;
        const template = path.join(seh, "agents", `${role}.md`);
        const made = adapter(seh, "omp-adapters.cjs", ["agent-command", template, "--target", path.join(source, rel)]);
        if (made !== null) add(rel);
        else out.unsure.set(rel, "not a seh agent command");
      }
    }
    if (host.rulesDir) {
      for (const name of list(path.join(source, host.rulesDir))) {
        if (!/^(seh|lesson)-/.test(name) || !name.endsWith(host.rulesExt)) continue;
        const rel = `${host.rulesDir}/${name}`;
        if (name.startsWith("seh-") || lessons.has(name.slice(0, -host.rulesExt.length))) add(rel);
        else out.unsure.set(rel, "a lesson rule that no lesson in docs/lessons renders");
      }
    }
    if (host.brainstormDir) {
      for (const member of members) {
        const id = member && member.id;
        if (typeof id === "string" && /^[^/\\]+$/.test(id)) add(`${host.brainstormDir}/members/${id}.md`);
      }
      for (const sub of walk(path.join(source, host.brainstormDir))) {
        const rel = `${host.brainstormDir}/${sub}`;
        if (!out.generated.includes(rel)) out.unsure.set(rel, "not a persona listed in the config");
      }
    }
  }
  for (const [rel, edit] of sharedEdits(hosts, prefixes, skills)) {
    const full = path.join(source, rel);
    const text = readText(full);
    if (text === null) continue;
    try {
      if (edit(text) === text) continue;
    } catch {
      out.unsure.set(rel, "seh could not read its own part of this file");
      continue;
    }
    if (lstat(full).isSymbolicLink() || !own(rel)) out.unsure.set(rel, "a symlink: take the seh part out by hand");
    else out.edits.push([rel, edit]);
  }
  return out;
}

// The .gitignore text without the lines of the live agents, or null without one.
function withoutAgentLines(source, lines) {
  const text = readText(path.join(source, ".gitignore"));
  if (text === null) return null;
  const drop = new Set(lines.flatMap((l) => [l, `/${l}`]));
  const kept = text.split("\n").filter((l) => !drop.has(l.trim()));
  const next = kept.join("\n");
  return next === text ? null : next;
}

// ---- open tasks ----

const taskFileName = (rel) => {
  const m = /^docs\/(archive\/)?(?:prompt\/([^/]+)\.prompt|feature-log\/([^/]+)\.log)\.md$/.exec(rel);
  return m && { name: m[2] || m[3], archived: Boolean(m[1]) };
};

const specName = (rel) => {
  const m = /^docs\/(archive\/)?features\/([^/]+)\.feature\.md$/.exec(rel);
  return m && { name: m[2], archived: Boolean(m[1]) };
};

const TASK_DIRS = ["features", "prompt", "feature-log"].flatMap((d) => [`docs/${d}`, `docs/archive/${d}`]);

// path -> blob of the specs, prompts and logs of a ref, read once per ref: a
// run asks for the same fork point for many branches.
function treeReader(dir) {
  const read = new Map();
  return (ref) => {
    if (!read.has(ref)) {
      const specs = new Map();
      const files = new Map();
      const listed = git(dir, "ls-tree", "-r", "-z", ref, "--", ...TASK_DIRS) || "";
      for (const entry of listed.split("\0").filter(Boolean)) {
        const tab = entry.indexOf("\t");
        const file = entry.slice(tab + 1);
        const sha = entry.slice(0, tab).split(" ")[2];
        if (specName(file)) specs.set(file, sha);
        else if (taskFileName(file)) files.set(file, sha);
      }
      read.set(ref, { specs, files });
    }
    return read.get(ref);
  };
}

function worktrees(dir) {
  return (git(dir, "worktree", "list", "--porcelain") || "")
    .split("\n\n")
    .map((block) => ({
      dir: (/^worktree (.*)$/m.exec(block) || [])[1],
      branch: (/^branch refs\/heads\/(.*)$/m.exec(block) || [])[1] || "",
    }))
    .filter((w) => w.dir && fs.existsSync(w.dir));
}

// Uncommitted paths, without the links start-task makes.
function dirtyPaths(dir) {
  const fields = (git(dir, "status", "--porcelain", "-z", "--untracked-files=all") || "").split("\0");
  const out = [];
  for (let i = 0; i < fields.length; i += 1) {
    if (fields[i] === "") continue;
    const rel = fields[i].slice(3);
    // A rename or copy is followed by its old name.
    if (/[RC]/.test(fields[i].slice(0, 2))) i += 1;
    const at = lstat(path.join(dir, rel));
    if (!at || !at.isSymbolicLink()) out.push(rel);
  }
  return out;
}

function prStates(source, tasks) {
  const env = { ...process.env };
  delete env.SEH_WS_ROOT;
  delete env.SEH_CONFIG_JSON;
  const r = spawnSync("sh", [path.join(__dirname, "pr-state"), ...tasks, "--delivered"], {
    cwd: source,
    env,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  const lines = (r.stdout || "").split("\n");
  if (r.status !== 0 || lines[0] !== "OK") {
    const text = `${r.stdout || ""}${r.stderr || ""}`;
    const at = text.indexOf("BLOCKED: ");
    return { failed: oneLine(at === -1 ? text || `exit ${r.status}` : text.slice(at + "BLOCKED: ".length)) };
  }
  const states = new Map();
  let block = null;
  for (const line of lines.slice(1)) {
    const m = /^([a-z_]+): (.*)$/.exec(line);
    if (!m) continue;
    if (m[1] === "task") states.set(m[2], (block = {}));
    else if (block) block[m[1]] = m[2];
  }
  return { states };
}

// <files> holds the specs, <source> the branches and worktrees.
// { task: { kind: "open"|"unknown", why } } for every task that stands in the way.
function findTasks(files, source, config, useGit) {
  const agents = (config && config.agents) || {};
  const statuses = agents.statuses || {};
  const settled = [statuses.todo || "todo", statuses.done || "done"];
  const found = new Map();
  const note = (task, kind, why) => {
    const before = found.get(task);
    if (!before || (before.kind === "unknown" && kind === "open")) found.set(task, { kind, why });
  };
  const judge = (status) => {
    if (status === "") return ["unknown", "its spec has no status:"];
    return settled.includes(status) ? null : ["open", `status ${status}`];
  };

  const known = new Set();
  const here = new Map();
  for (const folder of ["docs/features", "docs/archive/features"]) {
    for (const file of list(path.join(files, folder))) {
      const spec = specName(`${folder}/${file}`);
      const text = spec && readText(path.join(files, folder, file));
      if (!spec || text === null) continue;
      known.add(spec.name);
      here.set(spec.name, frontmatter(text, "status"));
      if (!spec.archived && judge(frontmatter(text, "status"))) note(spec.name, ...judge(frontmatter(text, "status")));
    }
  }
  if (!useGit) return found;

  // A tracker task may have no spec: its prompt or log names it too.
  for (const folder of TASK_DIRS.filter((d) => !d.endsWith("features"))) {
    for (const file of list(path.join(files, folder))) {
      const written = taskFileName(`${folder}/${file}`);
      if (written) known.add(written.name);
    }
  }

  const base = agents.baseBranch.trim();
  const baseRefs = [`refs/remotes/origin/${base}`, `refs/heads/${base}`].filter((r) => hasRef(source, r));
  const treeOf = treeReader(source);
  const none = { specs: new Map(), files: new Map() };
  const { specs: baseSpecs, files: baseFiles } = baseRefs.length ? treeOf(baseRefs[0]) : none;
  const archived = new Set();
  for (const file of baseSpecs.keys()) {
    const spec = specName(file);
    known.add(spec.name);
    if (spec.archived) archived.add(spec.name);
  }
  for (const file of baseFiles.keys()) {
    known.add(taskFileName(file).name);
    if (taskFileName(file).archived) archived.add(taskFileName(file).name);
  }
  const blobs = new Map();
  const blob = (sha) => {
    if (!blobs.has(sha)) blobs.set(sha, git(source, "cat-file", "blob", sha) || "");
    return blobs.get(sha);
  };

  const branches = [];
  const refs = git(source, "for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes") || "";
  for (const ref of refs.split("\n").filter(Boolean)) {
    const local = ref.startsWith("refs/heads/");
    const name = local ? ref.slice("refs/heads/".length) : ref.replace(/^refs\/remotes\/[^/]+\//, "");
    if (name === "HEAD" || name === base || !baseRefs.length) continue;
    if (Number(git(source, "rev-list", "--count", ref, ...baseRefs.map((r) => `^${r}`), "--") || 0) === 0) continue;
    const { specs: tree, files: taskFiles } = treeOf(ref);
    // Only what the branch itself changed: an older copy of another task's spec
    // is not news.
    const fork = git(source, "merge-base", baseRefs[0], ref);
    const before = fork ? treeOf(fork) : none;
    const specs = new Map();
    for (const [file, sha] of tree) {
      const spec = specName(file);
      known.add(spec.name);
      if (sha !== before.specs.get(file) && sha !== baseSpecs.get(file)) {
        specs.set(spec.name, { status: frontmatter(blob(sha), "status"), archived: spec.archived });
      }
    }
    // Prompts and logs the branch wrote: a tracker task may have no spec file.
    const files = new Set();
    for (const [file, sha] of taskFiles) {
      if (sha === before.files.get(file) || sha === baseFiles.get(file)) continue;
      files.add(taskFileName(file).name);
      known.add(taskFileName(file).name);
    }
    branches.push({ name, local, specs, tree, files });
  }

  const linked = worktrees(source).filter((w) => fs.realpathSync(w.dir) !== source);
  const sehTrees = path.join(path.resolve(source, git(source, "rev-parse", "--git-common-dir")), "seh-worktrees");
  for (const name of list(sehTrees)) known.add(name);

  const taskOf = (branch) => {
    if (known.has(branch)) return branch;
    const m = /^(.*)-([2-9]|[1-9][0-9]+)$/.exec(branch);
    return m && known.has(m[1]) ? m[1] : "";
  };

  // Statuses read off the checkout: a merged PR overrules them.
  const later = [];
  // git status never names an ignored file. A prompt or a log names its task,
  // which a tracker may hold with no spec; a spec also says its status.
  const hidden = new Set();
  for (const tree of linked) {
    const ignored = git(tree.dir, "ls-files", "-z", "--others", "--ignored", "--exclude-standard", "--", ...TASK_DIRS);
    for (const rel of (ignored || "").split("\0")) {
      const written = taskFileName(rel);
      if (written) known.add(written.name);
      const spec = specName(rel);
      if (!spec || spec.archived || lstat(path.join(tree.dir, rel)).isSymbolicLink()) continue;
      known.add(spec.name);
      const status = frontmatter(readText(path.join(tree.dir, rel)), "status");
      const done = archived.has(spec.name) || lstat(path.join(files, `docs/archive/features/${spec.name}.feature.md`));
      if (!done && judge(status)) {
        later.push([spec.name, ...judge(status)]);
        hidden.add(spec.name);
      }
    }
  }
  for (const tree of linked) {
    const task = tree.branch && taskOf(tree.branch);
    const dirty = dirtyPaths(tree.dir);
    if (dirty.length && (task || dirty.some(isSehPath))) {
      note(task || path.basename(tree.dir), "open", `uncommitted changes in worktree ${tree.dir}`);
    }
    for (const rel of dirty) {
      const spec = specName(rel);
      if (spec) known.add(spec.name);
      const text = spec && !spec.archived && readText(path.join(tree.dir, rel));
      if (text && judge(frontmatter(text, "status"))) note(spec.name, ...judge(frontmatter(text, "status")));
    }
  }
  const byTask = new Map();
  for (const branch of branches) {
    const task = taskOf(branch.name);
    if (task) byTask.set(task, [...(byTask.get(task) || []), branch]);
  }
  // Specs a branch changed for a task that has no branch of its own: the task
  // branch may be gone while its work waits on another one, so its PR is asked.
  const orphans = new Map();
  for (const branch of branches) {
    for (const [name, spec] of branch.specs) {
      if (archived.has(name)) continue;
      if (!spec.archived && judge(spec.status)) later.push([name, ...judge(spec.status)]);
      if (byTask.has(name) || spec.status === (statuses.todo || "todo")) continue;
      const orphan = orphans.get(name) || { on: new Set(), finished: false };
      orphan.on.add(branch.name);
      orphan.finished = orphan.finished || spec.archived || spec.status === (statuses.done || "done");
      orphans.set(name, orphan);
    }
  }
  const withSpec = new Set([...here.keys(), ...branches.flatMap((b) => [...b.tree.keys()].map((f) => specName(f).name))]);
  for (const branch of branches) {
    for (const name of branch.files) {
      if (archived.has(name) || byTask.has(name) || withSpec.has(name)) continue;
      const orphan = orphans.get(name) || { on: new Set(), finished: true };
      orphan.on.add(branch.name);
      orphans.set(name, orphan);
    }
  }

  // Its branch may be merged or gone: only the PR tells that it is stale.
  for (const name of hidden) {
    if (!byTask.has(name) && !orphans.has(name)) orphans.set(name, { on: new Set(), finished: false });
  }

  const closed = new Set();
  const asked = [...byTask.keys(), ...orphans.keys()].sort();
  const answer = asked.length ? prStates(source, asked) : { states: new Map() };
  const exists = (name) => hasRef(source, `refs/heads/${name}`) || hasRef(source, `refs/remotes/origin/${name}`);
  for (const task of asked) {
    const own = byTask.get(task) || [];
    const orphan = orphans.get(task);
    if (answer.failed) {
      note(task, "unknown", answer.failed);
      continue;
    }
    const pr = answer.states.get(task) || {};
    const names = [...new Set(own.map((b) => b.name))].join(", ");
    if (pr.state === "open") {
      note(task, "open", "its PR is open");
    } else if (pr.state === "merged") {
      if (pr.base !== base && pr.base_merged !== "yes") {
        const why = `merged into ${pr.base}, not in ${base}`;
        note(task, exists(pr.base) ? "open" : "unknown", why);
      } else if (own.some((b) => b.local) && pr.delivered !== "yes") {
        note(task, "open", "it has work that is not in its merged PR");
      } else {
        closed.add(task);
      }
    } else if (pr.state === "none" && orphan) {
      // An unfinished spec is already noted as open.
      if (orphan.finished) {
        note(task, "unknown", `no PR, and its seh files are only on ${[...orphan.on].join(", ")}`);
      }
    } else if (pr.state === "none") {
      // What the task branch says about itself, else the checkout.
      const file = `docs/features/${task}.feature.md`;
      const moved = `docs/archive/features/${task}.feature.md`;
      const tips = own.map((b) => b.tree.get(file) || b.tree.get(moved)).filter(Boolean);
      const status = tips.length ? frontmatter(blob(tips[tips.length - 1]), "status") : here.get(task);
      if (status === (statuses.done || "done")) {
        note(task, "unknown", `no PR for ${names}, status ${status}: was it merged by hand?`);
      } else if (!withSpec.has(task) && archived.has(task)) {
        note(task, "unknown", `no PR for ${names}, its seh files are archived on ${base}: was it merged by hand?`);
      } else {
        note(task, "open", `${names} has commits not on ${base} and no merged PR`);
      }
    } else {
      note(task, "unknown", "pr-state gave no answer");
    }
  }
  for (const [task, kind, why] of later) {
    // Without an answer of pr-state an ignored spec may be stale: unknown.
    if (!closed.has(task) && !byTask.has(task) && !(answer.failed && hidden.has(task))) note(task, kind, why);
  }
  return found;
}

// ---- the move ----

function parse(argv) {
  const [command, ...rest] = argv;
  const opts = { command, to: "seh-repo", keepPrd: false, withOld: false, closed: new Set() };
  const dirs = [];
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === "--keep-prd") opts.keepPrd = true;
    else if (arg === "--with-old") opts.withOld = true;
    else if (arg === "--to" || arg === "--closed") {
      const value = rest[(i += 1)];
      if (!value) throw new Blocked(`missing value for ${arg}`, USAGE);
      if (arg === "--to") opts.to = value;
      else opts.closed.add(value);
    } else if (arg.startsWith("-")) throw new Blocked(`unknown option ${arg}`, USAGE);
    else dirs.push(arg);
  }
  if (!["plan", "copy", "clean", "finish"].includes(command) || dirs.length !== 2) throw new Blocked("bad arguments", USAGE);
  if (!["seh-repo", "project"].includes(opts.to)) throw new Blocked(`unknown direction ${opts.to}`, USAGE);
  if (command === "finish" && opts.to !== "project") throw new Blocked("finish is for a move back", "pass --to project");
  return { ...opts, dirs };
}

// The source is the project dir, on a move back (--to project) the artifacts
// dir. The name of the move is the name of the artifacts dir.
function open(argv) {
  const opts = parse(argv);
  const back = opts.to === "project";
  const [from, to] = opts.dirs.map((d) => path.resolve(d));
  // The artifacts dir of a returned project may be gone in another clone.
  for (const dir of back ? [to] : [from]) {
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) throw new Blocked(`${dir} is not a directory`, USAGE);
  }
  const source = physical(from);
  const dest = physical(to);
  const artifacts = back ? source : dest;
  const projectDir = back ? dest : source;
  const name = path.basename(artifacts);
  if (within(dest, source) || within(source, dest)) {
    throw new Blocked("the source and the destination overlap", "pass the project dir and its artifacts dir");
  }
  let root = path.dirname(artifacts);
  while (!fs.existsSync(path.join(root, ".seh"))) {
    if (path.dirname(root) === root) {
      throw new Blocked(`no seh install above ${artifacts}`, "run seh install in the root of the seh repo first");
    }
    root = path.dirname(root);
  }
  const recordFile = path.join(root, ".seh", "local", "move", `${name}.json`);
  const record = readJson(recordFile);
  const project = posix(path.relative(root, projectDir));
  if (record && (record.to !== opts.to || record.project !== project)) {
    throw new Blocked(
      `a move of ${name} to ${record.to} with the project in ${record.project} is started`,
      "finish it with the same direction and project dir"
    );
  }
  const common = { ...opts, source, dest, name, root, recordFile, record, project };
  if (back) return openReturn(common);

  const config = readJson(path.join(source, CONFIG));
  const clone = !lstat(path.join(dest, CONFIG)) && lstat(path.join(dest, PROJECT_CONFIG)) !== null;
  const copyOfConfig = clone ? null : readJson(path.join(dest, CONFIG));
  if (!clone && !config && !copyOfConfig) {
    throw new Blocked(`${name} has no ${CONFIG}`, "only a set up project can be moved");
  }
  const keepPrd = opts.keepPrd || Boolean(record && record.keepPrd);
  return { ...common, config, copyOfConfig, clone, keepPrd };
}

// ---- a move back to the project ----

function openReturn(m) {
  const registry = readJson(path.join(m.root, REGISTRY));
  const listed = isObject(registry) && isObject(registry.projects) ? registry.projects[m.name] : undefined;
  const registered = listed !== undefined;
  if (registered && physical(path.resolve(m.root, String(listed))) !== m.dest) {
    throw new Blocked(`${REGISTRY} has ${m.name} in ${listed}, not ${m.dest}`, "pass that directory");
  }
  // Unregistered without a project file and without a record of this clone:
  // someone else returned the project.
  const clone = m.record ? Boolean(m.record.clone) : !registered && !lstat(path.join(m.source, PROJECT_CONFIG));
  return { ...m, registered, clone, keepPrd: false };
}

const asJson = (data) => `${JSON.stringify(data, null, 2)}\n`;
const sha = (body) => `sha256:${crypto.createHash("sha256").update(body).digest("hex")}`;

// The project's config without the user's values, as load() composes it.
function composed(m) {
  const files = {
    shared: path.join(m.root, CONFIG),
    project: path.join(m.source, PROJECT_CONFIG),
    local: path.join(m.root, LOCAL_CONFIG),
    projectLocal: path.join(m.source, PROJECT_LOCAL),
  };
  const data = {};
  for (const [layer, file] of Object.entries(files)) {
    const read = readJson(file);
    if (read !== null) data[layer] = read;
  }
  if (!data.shared) throw new Blocked(`${files.shared} is missing`, "run /_setit in the workspace root");
  try {
    // All four once: a wrong key of a local file stops here, not in the project.
    compose(data, files);
    const { config } = compose({ shared: data.shared, project: data.project }, files);
    config.seh = { ...config.seh, generatedFrom: "", generatedPrefix: "" };
    // The git of the seh repo means nothing in a standalone project.
    if (config.agents) delete config.agents.artifactsGit;
    return config;
  } catch (err) {
    if (!err.hint) throw err;
    throw new Blocked(err.message, err.hint);
  }
}

// The text of the project's local file, or null when the user has none.
function localText(m, config) {
  const layers = [path.join(m.root, LOCAL_CONFIG), path.join(m.source, PROJECT_LOCAL)]
    .map(readJson)
    .filter((data) => data !== null);
  if (!layers.length) return null;
  const data = structuredClone(layers.reduce(merge));
  if (data.agents && data.agents.artifactsGit) {
    delete data.agents.artifactsGit;
    // Nothing of the user's may be left for the project.
    if (!Object.keys(data.agents).length) delete data.agents;
    if (!Object.keys(data).length) return null;
  }
  // A login without a tracker connects nothing.
  if (data.agents && data.agents.tracker && !(config && config.agents && config.agents.tracker)) delete data.agents.tracker;
  return asJson(data);
}

// True when the project has a local file that finish would have to overwrite.
function localConflict(m, config) {
  const have = signature(path.join(m.dest, LOCAL_CONFIG));
  if (have === null || (m.record && m.record.local === have)) return false;
  const text = localText(m, config);
  return text !== null && sha(text) !== have;
}

function surveyReturn(m, s) {
  const projectFile = lstat(path.join(m.source, PROJECT_CONFIG)) !== null;
  const files = scanFiles(m.source, false);
  s.unsure = files.unsure;
  if (m.clone) {
    if (lstat(path.join(m.source, CREDENTIALS))) s.move.push(CREDENTIALS);
    for (const rel of files.move) {
      if (rel !== CREDENTIALS) s.unsure.set(rel, "not tracked by git: move it by hand");
    }
  } else {
    s.move = files.move.filter((rel) => rel !== CONFIG);
    s.links = files.links;
    s.obstacles.push(...files.obstacles);
    // The project's own change record wins; ours is moved only into a gap.
    const own = m.record ? !m.record.changelog : lstat(path.join(m.dest, CHANGELOG)) !== null;
    if (!own && lstat(path.join(m.source, CHANGELOG))) s.move.push(CHANGELOG);
    s.move.sort();
    if (projectFile) {
      s.config = composed(m);
      s.texts.set(CONFIG, asJson(s.config));
    }
  }
  if (!m.clone) s.links.push(...leavingLinks(m, s.move));
  s.remove = [...s.move];
  if (projectFile && !m.clone) {
    // The composed config is written, not moved; its source goes last.
    s.move.push(CONFIG);
    s.remove.push(PROJECT_CONFIG);
  }
  const needle = `${posix(path.relative(m.root, m.source))}/`;
  s.mentions = s.move.filter(
    (rel) => rel !== CREDENTIALS && (s.texts.get(rel) || readText(path.join(m.source, rel)) || "").includes(needle)
  );
  s.local = [path.join(m.root, LOCAL_CONFIG), path.join(m.source, PROJECT_LOCAL)].filter((f) => lstat(f));
  return s;
}

// Links out of the artifacts dir: from the project they lead somewhere else.
// scanFiles sees only the ones that stay inside.
function leavingLinks(m, rels) {
  const out = [];
  for (const rel of rels.filter((r) => r.endsWith(".md"))) {
    for (const target of linkTargets(readText(path.join(m.source, rel)) || "")) {
      const now = path.resolve(m.source, path.dirname(rel), target);
      if (within(now, m.source) || !lstat(now)) continue;
      if (physical(path.resolve(m.dest, path.dirname(rel), target)) === physical(now)) continue;
      out.push([rel, posix(path.relative(m.root, now))]);
    }
  }
  return out;
}

// A returned project without its own repo is taken for a part of the repo around
// it, or for no project of the workspace while the registry lists others.
function unreachableReturn(m) {
  if (isRepo(m.dest)) return false;
  if (git(m.dest, "rev-parse", "--show-toplevel") !== null) return true;
  const registry = readJson(path.join(m.root, REGISTRY));
  const projects = isObject(registry) && isObject(registry.projects) ? registry.projects : {};
  return Object.keys(projects).some((name) => name !== m.name);
}

// The names the project's .gitignore must get before a local file is written.
function missingIgnores(m) {
  const lines = (readText(path.join(m.dest, ".gitignore")) || "").split(/\r?\n/).map((l) => l.trim());
  // Only a repo of the project can say what a later line of the file undoes.
  const repo = isRepo(m.dest);
  return [CREDENTIALS, LOCAL_CONFIG].filter((name) => !lines.includes(name) || (repo && !ignored(m.dest, name)));
}

const ignored = (dir, rel) => gitRun(dir, ["check-ignore", "-q", "--", rel]).status === 0;

// Uncommitted files of the project in the seh repo: after clean git is the only
// way back. The skill removes AGENTS.md just before clean.
function dirtyArtifacts(m, rels) {
  const prefix = posix(path.relative(m.root, m.source));
  const fields = (git(m.root, "status", "--porcelain", "-z", "--untracked-files=all", "--", ...rels.map((r) => `${prefix}${r && `/${r}`}`)) || "")
    .split("\0");
  const out = [];
  for (let i = 0; i < fields.length; i += 1) {
    if (fields[i] === "") continue;
    const state = fields[i].slice(0, 2);
    const rel = fields[i].slice(3).slice(prefix.length + 1);
    if (/[RC]/.test(state)) i += 1;
    if (!(rel === "AGENTS.md" && state.includes("D"))) out.push(rel);
  }
  return out;
}

const uncommittedBlock = (m, rels) =>
  new Blocked(
    `${posix(path.relative(m.root, m.source))} has uncommitted changes: ${rels.join(", ")}`,
    "commit them in the seh repo, then retry"
  );

// Branch, upstream and open tasks of the project repo at <repo>.
function projectConditions(m, s, out, repo, files, config) {
  const agents = ((config || {}).agents) || {};
  const base = typeof agents.baseBranch === "string" ? agents.baseBranch.trim() : "";
  const useGit = isRepo(repo) && base !== "";
  if (useGit) {
    const branch = git(repo, "symbolic-ref", "--quiet", "--short", "HEAD");
    if (branch !== base) {
      out.push(new Blocked(`${m.name} is on ${branch || "a detached HEAD"}, not ${base}`, `check out ${base} there`));
    }
    if (behind(repo)) out.push(new Blocked(`${m.name} is behind ${upstreamName(repo)}`, "pull it, then retry"));
  }
  // Without its own config the project cannot be asked about PRs.
  if (config && (m.to === "project" || m.config)) s.tasks = findTasks(files, repo, config, useGit);
  return out;
}

function openTasks(s, out) {
  for (const [task, { kind, why }] of s.tasks) {
    if (kind === "open") out.push(new Blocked(`open task ${task} (${why})`, "finish or close it, then retry"));
  }
}

function returnConditions(m, s) {
  const out = [...s.obstacles];
  if (unreachableReturn(m)) {
    out.push(new Blocked(`${m.name} has no git repository of its own and would not work outside the workspace`, `run git init in ${m.dest}, then retry`));
  }
  if (m.clone) {
    if (nextStep(m, s) === "pull") out.push(new Blocked(`${m.name} has no seh files yet`, "pull its base branch"));
    if ((lstat(path.join(m.source, PROJECT_LOCAL)) || m.record) && localConflict(m, readJson(path.join(m.dest, CONFIG)))) {
      out.push(new Blocked(`conflict: ${LOCAL_CONFIG} differs in ${m.dest}`, "keep one of the two versions, then retry"));
    }
  } else {
    if (lstat(path.join(m.source, CONFIG))) {
      out.push(new Blocked(`${m.name} has an old full ${CONFIG}`, "run /_setit in the workspace root first"));
    }
    if (s.config && !(m.record && m.record.removed)) {
      projectConditions(m, s, out, m.dest, m.source, s.config);
      openTasks(s, out);
      const dirty = dirtyArtifacts(m, [""]);
      if (dirty.length) out.push(uncommittedBlock(m, dirty));
    } else if (!s.config && !(m.record && m.record.cleaning)) {
      out.push(new Blocked(`${m.name} has no ${PROJECT_CONFIG}`, "run /_setit in the workspace root"));
    }
    if (upstreamName(m.root) && behind(m.root)) {
      out.push(new Blocked(`the seh repo is behind ${upstreamName(m.root)}`, "pull it, then retry"));
    }
    if (s.config && localConflict(m, s.config)) {
      out.push(new Blocked(`conflict: ${LOCAL_CONFIG} differs in ${m.dest}`, "keep one of the two versions, then retry"));
    }
    const at = lstat(path.join(m.dest, ".gitignore"));
    if (at && at.isSymbolicLink()) out.push(new Blocked(`${m.name}/.gitignore is a symlink`, "replace it with the file"));
  }
  for (const [rel, { state }] of s.states) {
    if (state === "conflict") {
      out.push(new Blocked(`conflict: ${rel} differs in ${m.dest}`, "keep one of the two versions, then retry"));
    }
  }
  return out;
}

function returnStep(m, s) {
  const installed = lstat(path.join(m.dest, ".seh", "VERSION")) !== null;
  if (m.clone) {
    if (!lstat(path.join(m.dest, CONFIG))) return "pull";
    // A composed config that setup has not seen: this clone made the return and
    // stopped before seh install.
    if (!installed) return (readJson(path.join(m.dest, CONFIG)).seh || {}).generatedFrom === "" ? "install" : "pull";
    const unset = lstat(path.join(m.root, LOCAL_CONFIG)) && !lstat(path.join(m.dest, LOCAL_CONFIG));
    return s.move.length || lstat(path.join(m.source, PROJECT_LOCAL)) || unset || m.record ? "join" : "setup";
  }
  if (pending(s).length) return "copy";
  if (s.remove.length) return "clean";
  if (m.registered) return "registry";
  if (m.record) return "finish";
  return installed ? "setup" : "install";
}

// The user's values go into the project once it has left the registry: before,
// the file would block the project's scripts.
function finish(m) {
  if (m.registered) {
    return {
      status: 1,
      lines: [new Blocked(`${m.name} is still in ${REGISTRY}`, "remove the project from the workspace, then finish").message],
    };
  }
  const s = survey(m);
  const config = readJson(path.join(m.dest, CONFIG));
  const obstacles = [];
  if (!config) obstacles.push(new Blocked(`${m.name} has no ${CONFIG}`, m.clone ? "pull its base branch" : "run copy again"));
  if (s.remove.length) obstacles.push(new Blocked(`${m.name} still has files in ${m.source}`, "run clean first"));
  const text = obstacles.length ? null : localText(m, config);
  if (!obstacles.length && localConflict(m, config)) {
    obstacles.push(new Blocked(`conflict: ${LOCAL_CONFIG} differs in ${m.dest}`, "keep one of the two versions, then retry"));
  }
  if (text !== null && isRepo(m.dest) && !ignored(m.dest, LOCAL_CONFIG)) {
    obstacles.push(new Blocked(`${LOCAL_CONFIG} is not ignored in ${m.dest}`, "add it to .gitignore of the project"));
  }
  if (obstacles.length) return { status: 1, lines: obstacles.map((o) => o.message) };

  const lines = [];
  const file = path.join(m.dest, LOCAL_CONFIG);
  const own = path.join(m.source, PROJECT_LOCAL);
  // A stopped run has written the file and may have removed a layer since.
  const written = m.record && m.record.local === signature(file) && signature(file) !== null;
  if (text !== null && !written && signature(file) !== sha(text)) {
    saveRecord(m, { ...(m.record || newRecord(m)), local: sha(text) });
    writeAtomic(file, text, undefined, path.join(path.dirname(m.recordFile), `${m.name}.tmp`));
    lines.push(`wrote: ${LOCAL_CONFIG}`);
  }
  if (lstat(own)) {
    // Keep what was written known even when nothing had to be written now.
    if (text !== null && !written) saveRecord(m, { ...(m.record || newRecord(m)), local: sha(text) });
    fs.unlinkSync(own);
    prune(m.source, path.dirname(own));
    lines.push(`removed: ${PROJECT_LOCAL}`);
  }
  const had = Boolean(m.record);
  fs.rmSync(m.recordFile, { force: true });
  const done = { ...m, record: null };
  const next = `next: ${returnStep(done, survey(done))}`;
  return { status: 0, lines: [lines.length || had ? "OK" : "UNCHANGED", ...lines, next] };
}

// What a copy of <file> looks like: a link target or the hash of the bytes.
function signature(file) {
  const at = lstat(file);
  if (!at) return null;
  if (at.isSymbolicLink()) return `link:${fs.readlinkSync(file)}`;
  if (!at.isFile()) return "other";
  return `sha256:${crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex")}`;
}

// An absolute link would still point into the project after the copy.
function linkText(file) {
  const target = fs.readlinkSync(file);
  return path.isAbsolute(target) ? path.relative(path.dirname(file), physical(target)) : target;
}

// <text> is the content of a file that is composed, not copied.
function compare(m, rel, text) {
  const from = path.join(m.source, rel);
  const own = text !== undefined ? sha(text) : lstat(from).isSymbolicLink() ? `link:${linkText(from)}` : signature(from);
  const to = signature(path.join(m.dest, rel));
  if (to === null) return { own, state: "new" };
  if (to === own) return { own, state: "same" };
  const copied = m.record && m.record.files[rel];
  return { own, state: copied === to ? "changed" : "conflict" };
}

function uncommitted(source, files) {
  const committed = new Map();
  for (const entry of (git(source, "ls-tree", "-r", "-z", "HEAD") || "").split("\0").filter(Boolean)) {
    const tab = entry.indexOf("\t");
    committed.set(entry.slice(tab + 1), entry.slice(0, tab).split(" ")[2]);
  }
  return files.filter((rel) => {
    if (!committed.has(rel)) return true;
    const full = path.join(source, rel);
    const r = lstat(full).isSymbolicLink()
      ? gitRun(source, ["hash-object", "--stdin"], fs.readlinkSync(full))
      : gitRun(source, ["hash-object", "--", rel]);
    return r.stdout.trim() !== committed.get(rel);
  });
}

const isRepo = (dir) => {
  const top = git(dir, "rev-parse", "--show-toplevel");
  return top !== null && fs.realpathSync(top) === dir;
};

// Everything known about the move, read-only.
function survey(m) {
  const back = m.to === "project";
  const repo = !back && isRepo(m.source);
  const config = m.config || m.copyOfConfig;
  const cleaning = Boolean(m.record && m.record.cleaning);
  // PRD left in the project on purpose.
  const keepPrd = m.keepPrd || (m.clone ? !lstat(path.join(m.dest, PRD)) : !m.config);
  const s = {
    repo,
    move: [],
    generated: [],
    old: [],
    edits: [],
    ignoreLines: [],
    local: [],
    unsure: new Map(),
    links: [],
    states: new Map(),
    stale: [],
    tasks: new Map(),
    obstacles: [],
    tracked: false,
    texts: new Map(),
    mentions: [],
    remove: [],
  };
  if (lstat(path.join(m.source, LOCAL_CONFIG))) s.configLocal = true;
  if (back) surveyReturn(m, s);
  else if (m.clone) surveyClone(m, s, keepPrd);
  else {
    const files = scanFiles(m.source, keepPrd);
    const made = scanGenerated(m.source, m.dest, config);
    s.move = files.move;
    s.links = files.links;
    s.generated = made.generated;
    s.old = made.old;
    s.edits = made.edits;
    s.ignoreLines = made.ignoreLines;
    s.unsure = new Map([...files.unsure, ...made.unsure]);
    s.obstacles.push(...files.obstacles);
  }
  for (const rel of s.move) s.states.set(rel, compare(m, rel, s.texts.get(rel)));
  // A link in the destination could make a "copy" the source file itself, which
  // clean would then delete.
  const escaped = new Set();
  for (const rel of [...s.move, PRD]) {
    const dir = path.dirname(path.join(m.dest, rel));
    if (!within(physical(dir), m.dest)) escaped.add(dir);
  }
  for (const dir of escaped) {
    s.obstacles.push(new Blocked(`${dir} leads out of ${m.dest} through a symlink`, "replace the symlink, then retry"));
  }
  if (m.record && !cleaning) {
    s.stale = Object.keys(m.record.files).filter((rel) => !(back && rel === CONFIG) && !lstat(path.join(m.source, rel)));
  }
  s.ignore = back ? null : withoutAgentLines(m.source, s.ignoreLines);
  return s;
}

// A clone that pulled a move someone else made: only ignored files are left.
function surveyClone(m, s, keepPrd) {
  const files = scanFiles(m.source, keepPrd);
  const made = scanGenerated(m.source, m.dest, m.config);
  const tracked = new Set(s.repo ? (git(m.source, "ls-files", "-z") || "").split("\0").filter(Boolean) : []);
  const committed = (rel) => tracked.has(rel) || [...tracked].some((t) => t.startsWith(`${rel}/`));
  s.tracked =
    [...files.move, ...made.generated, ...made.edits.map(([rel]) => rel)].some(committed) || committed(".seh");
  if (s.tracked) return;

  if (lstat(path.join(m.source, CREDENTIALS))) s.move.push(CREDENTIALS);
  for (const rel of files.move) {
    if (rel !== CREDENTIALS) s.unsure.set(rel, "not tracked by git: move it by hand");
  }
  // The install in the root says where the agents are: the project has none left.
  const seh = path.join(__dirname, "..");
  const hosts = readJson(path.join(seh, "references", "hosts.json")).hosts;
  const roles = roleNames(path.join(seh, "agents"));
  const installed = readText(path.join(seh, "PREFIX"));
  const prefix = installed === null ? "_" : installed.split(/\r?\n/)[0].trim();
  for (const host of hosts.filter((h) => h.agentsDir)) {
    for (const role of roles) {
      const rel = `${host.agentsDir}/${role}.${agentExt(host)}`;
      const text = readText(path.join(m.source, rel));
      if (text === null) continue;
      // Not "ignored": the move takes the agent lines out of .gitignore. So only
      // the text tells a generated agent from the user's own.
      const inside = within(physical(path.dirname(path.join(m.source, rel))), m.source);
      if (inside && !committed(rel) && sameAgent(seh, host, role, text, prefix)) s.generated.push(rel);
      else s.unsure.set(rel, "changed by hand, from another seh version or not from seh");
    }
  }
  for (const name of list(path.join(m.source, ".seh"))) {
    if (name === "local" && !lstat(path.join(m.source, ".seh")).isSymbolicLink()) s.local.push(".seh/local");
    else s.unsure.set(`.seh/${name}`, "left in .seh/: the registry refuses the project while it is there");
  }
}

const pending = (s) => s.move.filter((rel) => s.states.get(rel).state !== "same");
const removable = (s) => s.move.length + s.generated.length + s.edits.length + s.local.length + (s.ignore === null ? 0 : 1);

function nextStep(m, s) {
  if (m.to === "project") return returnStep(m, s);
  if (m.clone) {
    if (s.tracked) return "pull";
    return removable(s) || s.configLocal || (m.record && m.record.cleaning) ? "join" : "setup";
  }
  if (pending(s).length) return "copy";
  // A stopped clean still has its record to remove.
  if (removable(s) || s.configLocal || (m.record && m.record.cleaning)) return "clean";
  return lstat(path.join(m.source, ".seh")) ? "uninstall" : "setup";
}

// The conditions of plan and copy, and the tasks behind them.
function conditions(m, s) {
  if (m.to === "project") return returnConditions(m, s);
  const out = [...s.obstacles];
  const agents = ((m.config || m.copyOfConfig || {}).agents) || {};
  if (m.clone) {
    if (s.tracked) {
      const base = ((readJson(path.join(m.dest, PROJECT_CONFIG)) || {}).agents || {}).baseBranch || "the base branch";
      out.push(
        new Blocked(
          `${m.name} still has tracked seh files`,
          `pull ${base}, or switch back to the branch of the move until its PR is merged`
        )
      );
    }
  } else if ((m.config || s.move.length) && !(m.record && m.record.removed)) {
    // Past the first removal, or once the project is clean, nothing is asked.
    // pr-state reads the config of the project: without it no PR can be asked.
    projectConditions(m, s, out, m.source, m.source, m.config || m.copyOfConfig);
    if (!m.config) {
      out.push(new Blocked(`${m.name} has no ${CONFIG}`, `restore it from ${path.join(m.dest, CONFIG)}`));
    }
    openTasks(s, out);
  }
  const holder = lstat(m.dest) ? m.dest : m.root;
  if (git(holder, "rev-parse", "--git-dir") !== null && upstreamName(holder) && behind(holder)) {
    out.push(new Blocked(`the seh repo is behind ${upstreamName(holder)}`, "pull it, then retry"));
  }
  for (const [rel, { state }] of s.states) {
    if (state === "conflict") {
      out.push(new Blocked(`conflict: ${rel} differs in ${m.dest}`, "keep one of the two versions, then retry"));
    }
  }
  return out;
}

function report(m, s) {
  const move = s.move.filter((rel) => rel !== CREDENTIALS);
  const creds = s.move.filter((rel) => rel === CREDENTIALS);
  const generated = [...s.generated, ...(m.to === "project" ? [] : s.local), ...s.edits.map(([rel]) => rel), ...(s.ignore === null ? [] : [".gitignore"])];
  const taskLines = (kind) =>
    [...s.tasks].filter(([, t]) => t.kind === kind).map(([task, t]) => `${task} ${t.why}`);
  const left = [CHANGELOG, "AGENTS.md", "CLAUDE.md", PRD].filter(
    (rel) => !s.move.includes(rel) && lstat(path.join(m.source, rel))
  );
  const state = (name) => s.move.filter((rel) => s.states.get(rel).state === name);
  const groups = [
    ["open", taskLines("open")],
    ["unknown", taskLines("unknown")],
    ["move", move],
    ["credentials", creds],
    ["config-local", s.configLocal ? [LOCAL_CONFIG] : []],
    ["generated", generated],
    ["generated-old", s.old],
    ["unsure", [...s.unsure].map(([rel, why]) => `${rel} ${why}`)],
    ["left", left],
    ["conflict", state("conflict")],
    ["same", state("same")],
    ["changed", state("changed")],
    ["stale", s.stale],
    ["uncommitted", !m.clone && m.to !== "project" ? (s.repo ? uncommitted(m.source, move) : move) : []],
    ["link", s.links.map(([file, to]) => `${file} ${to}`)],
  ];
  if (m.to === "project") {
    groups.push(["mentions", s.mentions], ["local", s.local.map((f) => posix(path.relative(m.root, f)))]);
  }
  const summary = groups.map(([name, items]) => `${name} ${items.length}`).join(", ");
  const lines = [`summary: ${summary}`];
  for (const [name, items] of groups) lines.push(...items.map((item) => `${name}: ${item}`));
  const commit = m.to === "project" ? git(m.root, "rev-parse", "HEAD") : s.repo ? git(m.source, "rev-parse", "HEAD") : null;
  if (commit) lines.push(`source: ${commit}`);
  lines.push(`next: ${nextStep(m, s)}`);
  return lines;
}

function plan(m) {
  const s = survey(m);
  const obstacles = conditions(m, s);
  const lines = report(m, s);
  if (!obstacles.length) return { status: 0, lines: ["OK", ...lines] };
  return { status: 1, lines: [...obstacles.map((o) => o.message), ...lines] };
}

function saveRecord(m, record) {
  m.record = record;
  writeAtomic(m.recordFile, `${JSON.stringify(record, null, 2)}\n`);
}

const newRecord = (m) => ({ to: m.to, project: m.project, clone: m.clone, cleaning: false, files: {} });

function copy(m) {
  const s = survey(m);
  const obstacles = conditions(m, s);
  for (const [task, { kind, why }] of s.tasks) {
    if (kind === "unknown" && !m.closed.has(task)) {
      obstacles.push(new Blocked(`unknown task ${task} (${why})`, `check it, then pass --closed ${task}`));
    }
  }
  // A move back adds its ignore lines itself; a clone changes no tracked file.
  const back = m.to === "project";
  const holder = back ? m.dest : m.root;
  // A root that is no repo cannot commit them.
  // A project without a repo of its own cannot commit them: the repo around it
  // is the seh repo.
  const inRepo = back ? isRepo(holder) : git(holder, "rev-parse", "--git-dir") !== null;
  if (inRepo && s.move.includes(CREDENTIALS) && (!back || m.clone) && !ignored(holder, path.join(m.dest, CREDENTIALS))) {
    const where = back ? "the project" : "the seh repo";
    obstacles.push(new Blocked(`${CREDENTIALS} is not ignored in ${m.dest}`, `add it to .gitignore of ${where}`));
  }
  if (obstacles.length) return { status: 1, lines: obstacles.map((o) => o.message) };

  const copied = [];
  let lines = [];
  if (s.move.length) {
    saveRecord(m, m.record || { ...newRecord(m), ...(back ? { changelog: s.move.includes(CHANGELOG) } : {}) });
    if (back && !m.clone) lines = missingIgnores(m);
    if (lines.length) {
      const file = path.join(m.dest, ".gitignore");
      const before = readText(file) || "";
      fs.appendFileSync(file, `${before && !before.endsWith("\n") ? "\n" : ""}${lines.join("\n")}\n`);
    }
    for (const rel of s.move) {
      const { own, state } = s.states.get(rel);
      if (state !== "same") {
        const from = path.join(m.source, rel);
        const to = path.join(m.dest, rel);
        const text = s.texts.get(rel);
        const at = text === undefined ? lstat(from) : null;
        if (at && at.isSymbolicLink()) {
          fs.mkdirSync(path.dirname(to), { recursive: true });
          fs.rmSync(to, { force: true });
          fs.symlinkSync(linkText(from), to);
        } else {
          // Under .seh/local/, which git ignores: a killed run must not leave
          // credentials in a file that could be committed.
          const tmp = path.join(path.dirname(m.recordFile), `${m.name}.tmp`);
          writeAtomic(to, at ? fs.readFileSync(from) : text, at ? at.mode & 0o777 : undefined, tmp);
        }
        if (signature(to) !== own) throw new Blocked(`${rel} changed while it was copied`, "run copy again");
        copied.push(rel);
      }
      if (m.record.files[rel] !== own) {
        m.record.files[rel] = own;
        saveRecord(m, m.record);
      }
    }
  }
  const extra = s.stale.map((rel) => `stale: ${rel}`);
  const after = { ...s, states: new Map(s.move.map((rel) => [rel, { state: "same" }])) };
  const next = `next: ${nextStep(m, after)}`;
  const done = [...lines.map((l) => `ignored: ${l}`), ...copied.map((rel) => `copied: ${rel}`)];
  return { status: 0, lines: [done.length ? "OK" : "UNCHANGED", ...done, ...extra, next] };
}

// Directories left empty by a removal, up to the project root.
function prune(source, dir) {
  while (dir !== source && within(dir, source)) {
    try {
      fs.rmdirSync(dir);
    } catch {
      return;
    }
    dir = path.dirname(dir);
  }
}

// On a move back the record stays until finish.
function cleanReturn(m, s) {
  const obstacles = [...s.obstacles];
  if (s.configLocal) {
    obstacles.push(new Blocked(`${m.name} has ${LOCAL_CONFIG}`, "move its keys to the seh repo and remove the file"));
  }
  for (const rel of pending(s)) {
    obstacles.push(new Blocked(`${rel} is not the same in ${m.dest}`, "run copy again, then clean"));
  }
  if (!m.clone && s.remove.length) {
    const dirty = dirtyArtifacts(m, s.remove);
    // A stopped run leaves its removals uncommitted.
    const left = dirty.filter((rel) => lstat(path.join(m.source, rel)));
    if (left.length) obstacles.push(uncommittedBlock(m, left));
  }
  if (obstacles.length) return { status: 1, lines: obstacles.map((o) => o.message) };
  if (!s.remove.length) return { status: 0, lines: ["UNCHANGED", `next: ${nextStep(m, s)}`] };

  saveRecord(m, { ...(m.record || newRecord(m)), cleaning: true });
  const removed = [];
  // The project file is last: the config is composed from it until the end.
  for (const rel of s.remove) {
    const file = path.join(m.source, rel);
    if (!lstat(file)) continue;
    fs.unlinkSync(file);
    removed.push(rel);
    if (!m.record.removed) saveRecord(m, { ...m.record, removed: true });
    prune(m.source, path.dirname(file));
  }
  const extra = s.stale.map((rel) => `stale: ${rel}`);
  const next = `next: ${nextStep(m, survey(m))}`;
  return { status: 0, lines: ["OK", ...removed.map((rel) => `removed: ${rel}`), ...extra, next] };
}

function clean(m) {
  const s = survey(m);
  if (m.to === "project") return cleanReturn(m, s);
  if (m.clone && s.tracked) return { status: 1, lines: conditions(m, s).map((o) => o.message) };
  const obstacles = [...s.obstacles];
  if (s.configLocal) {
    obstacles.push(new Blocked(`${m.name} has ${LOCAL_CONFIG}`, "move its keys to the seh repo and remove the file"));
  }
  for (const rel of pending(s)) {
    obstacles.push(new Blocked(`${rel} is not the same in ${m.dest}`, "run copy again, then clean"));
  }
  if (obstacles.length) return { status: 1, lines: obstacles.map((o) => o.message) };

  const removed = [];
  const old = m.withOld ? s.old : [];
  const work = removable(s) + old.length;
  const prdCopy = path.join(m.dest, PRD);
  const dropPrd =
    m.keepPrd && lstat(path.join(m.source, PRD)) && signature(prdCopy) === signature(path.join(m.source, PRD));
  if (!work && !dropPrd) {
    if (m.record) fs.rmSync(m.recordFile, { force: true });
    return { status: 0, lines: ["UNCHANGED", `next: ${nextStep({ ...m, record: null }, s)}`] };
  }

  const record = m.record || newRecord(m);
  if (dropPrd) delete record.files[PRD];
  saveRecord(m, { ...record, cleaning: true, keepPrd: m.keepPrd });

  const at = (rel) => path.join(m.source, rel);
  // From the first removal on, a stopped run is resumed without the conditions.
  const gone = (rel) => {
    removed.push(rel);
    if (!m.record.removed) saveRecord(m, { ...m.record, removed: true });
  };
  const remove = (rel) => {
    const file = at(rel);
    const stat = lstat(file);
    if (!stat) return;
    if (stat.isDirectory()) fs.rmSync(file, { recursive: true });
    else fs.unlinkSync(file);
    gone(rel);
    prune(m.source, path.dirname(file));
  };

  if (dropPrd) {
    fs.unlinkSync(prdCopy);
    prune(m.dest, path.dirname(prdCopy));
  }
  // The order lets a stopped run be resumed: the config is read until the end.
  for (const rel of [...s.generated, ...old, ...s.local]) remove(rel);
  for (const [rel, edit] of s.edits) {
    const text = fs.readFileSync(at(rel), "utf8");
    const next = edit(text);
    if (next === text) continue;
    if (next === "" && rel !== "AGENTS.md") remove(rel);
    else {
      writeAtomic(at(rel), next, lstat(at(rel)).mode & 0o777);
      gone(rel);
    }
  }
  for (const rel of s.move.filter((rel) => rel !== CONFIG)) remove(rel);
  if (s.ignore !== null) {
    writeAtomic(at(".gitignore"), s.ignore, lstat(at(".gitignore")).mode & 0o777);
    gone(".gitignore");
  }
  if (s.move.includes(CONFIG)) remove(CONFIG);
  fs.rmSync(m.recordFile, { force: true });

  const done = { ...m, record: null, config: readJson(at(CONFIG)) };
  const rest = survey(done);
  const extra = s.stale.map((rel) => `stale: ${rel}`);
  return { status: 0, lines: ["OK", ...removed.map((rel) => `removed: ${rel}`), ...extra, `next: ${nextStep(done, rest)}`] };
}

function main(argv) {
  const m = open(argv);
  return { plan, copy, clean, finish }[m.command](m);
}

try {
  const { status, lines } = main(process.argv.slice(2));
  process.stdout.write(`${lines.join("\n")}\n`);
  process.exitCode = status;
} catch (err) {
  if (err instanceof Blocked) process.stdout.write(`${err.message}\n`);
  else if (err.code && err.path) {
    process.stdout.write(`BLOCKED: ${err.code} at ${err.path} — fix it, then run move-artifacts again\n`);
  } else throw err;
  process.exitCode = 1;
}
