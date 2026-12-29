"use strict";

// Helper of .seh/scripts/rules-mirror. CommonJS on purpose: it runs from
// .seh/scripts/ inside a project whose package.json may say "type": "module".
// Everything is read and checked first; files change only when nothing blocks.

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const codex = require("../references/codex-adapters.cjs");
const workspace = require("./workspace.cjs");
const { SKIPPED } = require("./version-files.cjs");

class Blocked extends Error {
  constructor(reason, action) {
    super(reason + " — " + action);
  }
}

const posix = (p) => p.split(path.sep).join("/");
const within = (dir, parent) => dir === parent || dir.startsWith(parent + path.sep);
const trimDir = (dir) => dir.replace(/\/+$/, "");

function readIfExists(file) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return null;
    throw err;
  }
}

function list(dir) {
  try {
    return fs.readdirSync(dir).sort();
  } catch (err) {
    if (err.code === "ENOENT" || err.code === "ENOTDIR") return [];
    throw err;
  }
}

function realpath(file) {
  try {
    return fs.realpathSync(file);
  } catch {
    return null;
  }
}

function readRegistry(root) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, "seh.workspace.json"), "utf8"));
  } catch {
    throw new Blocked("unreadable seh.workspace.json", "fix the file, then rerun rules-mirror");
  }
}

function readHosts(root) {
  const text = readIfExists(path.join(root, ".seh", "references", "hosts.json"));
  const fix = "run seh install in the workspace root";
  if (text === null) throw new Blocked(".seh/references/hosts.json is missing", fix);
  let hosts;
  try {
    hosts = JSON.parse(text).hosts;
  } catch {
    hosts = null;
  }
  if (!Array.isArray(hosts) || !hosts.every((h) => h && h.rulesDir && h.rulesExt)) {
    throw new Blocked(".seh/references/hosts.json has no usable hosts table", fix);
  }
  return hosts;
}

// ---- sources ----

// Directories git ignores (dependencies, build output) are not searched. A rule
// directory is looked up from its parent, so an ignored one is still read.
function ignoredDirs(project) {
  const r = spawnSync("git", ["-C", project, "ls-files", "-z", "-o", "-i", "--exclude-standard", "--directory"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (r.status !== 0) throw new Blocked(`git cannot list ${project}`, "fix the repo, then rerun rules-mirror");
  return new Set(r.stdout.split("\0").filter((f) => f.endsWith("/")).map((f) => path.join(project, f.slice(0, -1))));
}

// The paths of the list git ignores.
function ignoredPaths(project, list) {
  if (!list.length) return new Set();
  const r = spawnSync("git", ["-C", project, "check-ignore", "-z", "--stdin"], {
    input: list.map((p) => `${p}\0`).join(""),
    encoding: "utf8",
  });
  if (r.status !== 0 && r.status !== 1) throw new Blocked(`git cannot list ${project}`, "fix the repo, then rerun rules-mirror");
  return new Set(r.stdout.split("\0").filter(Boolean));
}

// Rule files of a project: [{ rel, base, slugPath, file }]. rel is relative to
// the project, base is the directory in it that holds the rule directory.
// ruleDirs: rule directory -> the extensions its hosts load. Without a repo of
// its own nothing says what is ignored: dependencies and build output are left
// out by name.
function findSources(project, ruleDirs, repo) {
  const ignored = repo ? ignoredDirs(project) : new Set();
  const found = new Map();

  // Symlinks are followed only while they stay inside the project.
  const readRules = (dir, exts, inner, nested, seen, top = dir) => {
    const real = realpath(dir);
    if (!real || !within(real, project) || seen.has(real)) return;
    for (const name of list(dir)) {
      const full = path.join(dir, name);
      const target = realpath(full);
      if (!target || !within(target, project)) continue;
      if (fs.statSync(target).isDirectory()) {
        readRules(full, exts, [...inner, name], nested, new Set([...seen, real]), top);
        continue;
      }
      const ext = path.extname(name);
      if (!exts.has(ext) || name.startsWith("seh-") || name.startsWith(".")) continue;
      const rel = posix(path.relative(project, full));
      const slugPath = [...nested, ...inner, name.slice(0, -ext.length)].join("/");
      // Real paths: git refuses a path beyond a link.
      const inRepo = (p) => posix(path.relative(project, fs.realpathSync(p))) || ".";
      found.set(rel, { rel, base: nested.join("/"), slugPath, file: target, real: inRepo(target), top: inRepo(top) });
    }
  };

  const walk = (dir) => {
    const nested = dir === project ? [] : posix(path.relative(project, dir)).split("/");
    for (const [ruleDir, exts] of ruleDirs) readRules(path.join(dir, ruleDir), exts, [], nested, new Set());
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (!e.isDirectory() || e.name === ".git" || e.name === "node_modules" || ignored.has(full)) continue;
      if (!repo && SKIPPED.has(e.name)) continue;
      // A nested repo or worktree has its own rules, or a copy of these.
      if (fs.existsSync(path.join(full, ".git"))) continue;
      walk(full);
    }
  };

  walk(project);
  // A file ignored in a shared rule directory is someone's own; a whole ignored
  // directory is how a team keeps its rules.
  const sources = [...found.values()];
  const skip = repo ? ignoredPaths(project, [...new Set(sources.flatMap((s) => [s.real, s.top]))]) : new Set();
  return sources.filter((s) => skip.has(s.top) || !skip.has(s.real))
    .sort((a, b) => (a.rel < b.rel ? -1 : 1));
}

function unquote(value) {
  const v = value.trim();
  if (v.length >= 2 && v[0] === '"' && v[v.length - 1] === '"') {
    try {
      return JSON.parse(v);
    } catch {
      return v.slice(1, -1);
    }
  }
  if (v.length >= 2 && v[0] === "'" && v[v.length - 1] === "'") return v.slice(1, -1);
  return v;
}

// Index of each character outside quotes; a quote opens only where an item starts.
function* unquoted(value) {
  let quote = "";
  let start = true;
  for (let i = 0; i < value.length; i++) {
    const ch = value[i];
    if (quote) {
      if (ch === quote) quote = "";
    } else if ((ch === '"' || ch === "'") && start) quote = ch;
    else yield i;
    if (!/\s/.test(ch)) start = ch === "," || ch === "[";
  }
}

function stripComment(value) {
  for (const i of unquoted(value)) {
    if (value[i] === "#" && (i === 0 || /\s/.test(value[i - 1]))) return value.slice(0, i).trim();
  }
  return value.trim();
}

// Where the [ that opens the value closes: -1 when it does not.
function closing(value) {
  let depth = 0;
  for (const i of unquoted(value)) {
    if (value[i] === "[") depth++;
    if (value[i] === "]" && --depth === 0) return i;
  }
  return -1;
}

// Splits at commas outside {a,b} and quotes.
function splitItems(value) {
  const cuts = [];
  let depth = 0;
  for (const i of unquoted(value)) {
    if (value[i] === "{") depth++;
    else if (value[i] === "}") depth--;
    else if (value[i] === "," && depth <= 0) cuts.push(i);
  }
  return [...cuts, value.length].map((end, n) => value.slice(n ? cuts[n - 1] + 1 : 0, end).trim()).filter(Boolean);
}

// A value is one glob, "a, b", "a", "b" or [a, b]; a quoted item may itself hold
// a comma list. [id]/[slug] is one glob, not a list.
function splitGlobs(value) {
  const v = value.startsWith("[") && closing(value) === value.length - 1 ? value.slice(1, -1) : value;
  return splitItems(v)
    .flatMap((item) => (unquote(item) === item ? [item] : splitItems(unquote(item))))
    .filter(Boolean);
}

const balanced = (glob, open, close) => glob.split(open).length === glob.split(close).length;

// Lenient on purpose: hosts accept frontmatter that is not strict YAML
// (globs: *.ts). null = unreadable.
function parseRule(text) {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  if (!/^---[ \t]*\n/.test(clean)) return { fields: {}, body: clean };
  const m = /^---[ \t]*\n(?:([\s\S]*?)\n)??---[ \t]*(?:\n|$)([\s\S]*)$/.exec(clean);
  if (!m) return null;
  const fields = {};
  let key = null;
  for (const line of (m[1] || "").split("\n")) {
    if (/^\s*(#.*)?$/.test(line)) continue;
    const kv = /^([A-Za-z0-9_-]+):(?:\s+(.*))?$/.exec(line);
    if (kv) {
      key = kv[1];
      fields[key] = [(kv[2] || "").trim()];
      continue;
    }
    if (!key || !/^(\s|-)/.test(line)) return null;
    fields[key].push(line.trim());
  }
  return { fields, body: m[2] };
}

// The globs of one key, null when they cannot be read.
function globValues(parts = []) {
  const [first = "", ...rest] = parts.map(stripComment);
  const lines = rest.filter(Boolean);
  let globs;
  let folded = false;
  if (/^[>|][+-]?$/.test(first)) globs = splitGlobs(lines.join(","));
  else if (!first && lines.every((l) => l.startsWith("-"))) globs = lines.flatMap((l) => splitGlobs(l.slice(1).trim()));
  else {
    const value = [first, ...lines].filter(Boolean).join(" ");
    if (value.startsWith("[") && closing(value) === -1) return null;
    folded = lines.length > 0 && !value.startsWith("[");
    globs = splitGlobs(value);
  }
  const junk = (g) => /^["']|["']$/.test(g) || !balanced(g, "[", "]") || !balanced(g, "{", "}") || (folded && /\s/.test(g));
  return globs.some(junk) ? null : globs;
}

function textValue(parts = []) {
  const [first, ...rest] = parts;
  const head = /^[>|][+-]?$/.test(first || "") ? "" : first || "";
  return unquote([head, ...rest].filter(Boolean).join(" "));
}

function prefixGlob(dir, glob) {
  const negated = glob.startsWith("!") ? "!" : "";
  const given = glob.slice(negated.length);
  const rest = given.replace(/^(\.?\/)+/, "");
  // A glob without a slash matches at any depth; a leading / or ./ anchors it.
  const anywhere = rest === given && !rest.replace(/\/$/, "").includes("/") && !rest.startsWith("**");
  return `${negated}${dir}/${anywhere ? "**/" : ""}${rest}`;
}

function slug(text) {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "rule";
}

// One entry per distinct rule of every project: { name, project, dir, rel, description, paths }.
function readMirrors(projects, ruleDirs, taken, warnings) {
  const mirrors = [];
  for (const { name: project, rel, dir: full, common, missing } of projects) {
    if (missing) continue;
    const dir = posix(rel);
    const seen = new Set();
    for (const source of findSources(full, ruleDirs, common !== null)) {
      const text = fs.readFileSync(source.file, "utf8");
      const scope = source.base ? `${dir}/${source.base}` : dir;
      const warn = (what) => warnings.push(`warning: unreadable ${what} in ${dir}/${source.rel}, scoped to ${scope}/**`);
      let rule = parseRule(text);
      if (!rule) {
        warn("frontmatter");
        rule = { fields: {}, body: text };
      }
      const { fields, body } = rule;
      const always = stripComment(textValue(fields.alwaysApply)) === "true";
      const read = always ? [] : [globValues(fields.globs), globValues(fields.paths)];
      if (read.includes(null)) warn("globs");
      const globs = read.includes(null) ? [] : [...new Set(read.flat())];
      const paths = globs.length ? globs.map((g) => prefixGlob(scope, g)) : [`${scope}/**`];
      const title = /^# +(.+?)\s*$/m.exec(body);
      const description = textValue(fields.description) || (title ? title[1] : path.posix.basename(source.slugPath));

      const identity = JSON.stringify([description, [...paths].sort(), body.trim()]);
      if (seen.has(identity)) continue;
      seen.add(identity);

      const base = `mirror-${project}-${slug(source.slugPath)}`;
      let name = base;
      for (let n = 2; taken.has(name); n++) name = `${base}-${n}`;
      taken.add(name);
      mirrors.push({ name, project, dir, rel: source.rel, description, paths });
    }
  }
  return mirrors;
}

// ---- targets ----

// Where a write to the path would land, also when it or a parent is a link to
// something that is not there yet.
function landing(file, hops = 0) {
  if (hops > 40) throw new Blocked(`${file} is a loop of links`, "replace it with a directory of the root");
  const real = realpath(file);
  if (real) return real;
  let link = null;
  try {
    link = fs.readlinkSync(file);
  } catch {
    // not a link
  }
  if (link !== null) return landing(path.resolve(path.dirname(file), link), hops + 1);
  return path.join(landing(path.dirname(file), hops + 1), path.basename(file));
}

function renderMirror({ project, dir, rel, description, paths }, ext) {
  const head = ext === ".mdc"
    ? ["description: " + JSON.stringify(description), "globs: " + paths.join(","), "alwaysApply: false"]
    : ["paths:", ...paths.map((p) => "  - " + JSON.stringify(p))];
  return [
    "---",
    ...head,
    "---",
    "",
    `Project \`${project}\` (\`${dir}/\`) only.`,
    "",
    description,
    "",
    `Before working on the files this rule covers, read \`${dir}/${rel}\` and follow it.`,
    "",
  ].join("\n");
}

const owner = (content) => (/^Project `([^`]+)` \(/m.exec(content) || [])[1];

function mustStayOut(root, rel, projects) {
  const at = landing(path.join(root, rel));
  if (projects.some((p) => within(at, p.dir))) {
    throw new Blocked(`${rel} leads into a project`, "replace the link with a file or directory of the root");
  }
}

function plan(root, warnings) {
  if (!Object.prototype.hasOwnProperty.call(readRegistry(root) || {}, "artifacts")) {
    return { writes: [], removes: [] };
  }
  const hosts = readHosts(root);
  const projects = workspace.projects(root, { allowMissing: true });

  // rulesDir -> its extensions; rows may share a directory.
  const dirs = new Map();
  for (const host of hosts) {
    const dir = trimDir(host.rulesDir);
    if (!dirs.has(dir)) dirs.set(dir, { exts: new Set(), files: new Map() });
    dirs.get(dir).exts.add(host.rulesExt);
    mustStayOut(root, dir, projects);
  }

  // Mirrors of a project that is not there stay, and keep their names.
  const missing = new Set(projects.filter((p) => p.missing).map((p) => p.name));
  const taken = new Set();
  const existing = new Map();
  for (const [dir, target] of dirs) {
    existing.set(dir, []);
    for (const name of list(path.join(root, dir))) {
      const ext = path.extname(name);
      if (!name.startsWith("mirror-") || !target.exts.has(ext)) continue;
      const stat = fs.lstatSync(path.join(root, dir, name));
      if (stat.isDirectory()) continue;
      const kept = missing.size && missing.has(owner(readIfExists(path.join(root, dir, name)) || ""));
      if (kept) taken.add(name.slice(0, -ext.length));
      else existing.get(dir).push(name);
    }
  }

  const ruleDirs = new Map([...dirs].map(([dir, target]) => [dir, target.exts]));
  const mirrors = readMirrors(projects, ruleDirs, taken, warnings);

  const writes = [];
  const removes = [];
  for (const [dir, target] of dirs) {
    for (const ext of target.exts) {
      for (const mirror of mirrors) target.files.set(mirror.name + ext, renderMirror(mirror, ext));
    }
    for (const [name, content] of target.files) {
      const rel = `${dir}/${name}`;
      const link = existing.get(dir).includes(name) && fs.lstatSync(path.join(root, rel)).isSymbolicLink();
      if (link || readIfExists(path.join(root, rel)) !== content) writes.push([rel, content]);
    }
    for (const name of existing.get(dir)) {
      if (!target.files.has(name)) removes.push(`${dir}/${name}`);
    }
  }

  const indexDirs = [...new Set(hosts.filter((h) => h.rulesIndex === "agents-md").map((h) => trimDir(h.rulesDir)))];
  if (indexDirs.length) {
    const current = readIfExists(path.join(root, "AGENTS.md")) || "";
    // Without mirrors, and none listed yet, the section is left to its owners.
    if (mirrors.length || indexDirs.some((d) => current.includes(`\`${d}/mirror-`))) {
      const entries = indexDirs.flatMap((dir) => {
        const files = new Map();
        for (const name of list(path.join(root, dir))) {
          if (!/^(seh|lesson|mirror)-.*\.mdc?$/.test(name) || removes.includes(`${dir}/${name}`)) continue;
          files.set(name, fs.readFileSync(path.join(root, dir, name), "utf8"));
        }
        for (const [name, content] of dirs.get(dir).files) files.set(name, content);
        return [...files].map(([name, content]) => ({ file: `${dir}/${name}`, paths: codex.parseRulePaths(content) }));
      });
      let next;
      try {
        next = codex.upsertRulesSection(current, entries);
      } catch (err) {
        throw new Blocked(err.message, "fix the markers, then rerun rules-mirror");
      }
      if (next !== current) {
        mustStayOut(root, "AGENTS.md", projects);
        writes.push(["AGENTS.md", next]);
      }
      const size = Buffer.byteLength(next);
      if (size > 32 * 1024) warnings.push(`warning: AGENTS.md is ${size} bytes, over the 32 KiB Codex reads by default`);
    }
  }

  return { writes, removes };
}

function main(root) {
  const warnings = [];
  const { writes, removes } = plan(root, warnings);
  // Removals first: on a case-insensitive disk an old name may be the new file.
  for (const rel of removes) fs.unlinkSync(path.join(root, rel));
  for (const [rel, content] of writes) {
    const file = path.join(root, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    // Writing through a link would change its target, maybe a project file.
    if (rel !== "AGENTS.md") fs.rmSync(file, { force: true });
    fs.writeFileSync(file, content);
  }
  const lines = [...writes.map(([rel]) => "written: " + rel), ...removes.map((rel) => "removed: " + rel)];
  process.stdout.write([...(lines.length ? ["OK", ...lines] : ["UNCHANGED"]), ...warnings].join("\n") + "\n");
}

try {
  main(process.argv[2]);
} catch (err) {
  const message = err instanceof Blocked ? err.message : `${err.message} — fix it, then rerun rules-mirror`;
  process.stdout.write("BLOCKED: " + message + "\n");
  process.exit(1);
}
