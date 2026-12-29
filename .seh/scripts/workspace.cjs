"use strict";

// Helper of the workspace support in .seh/scripts/. CommonJS on purpose: it
// runs inside a project whose package.json may say "type": "module".
//   projects <root>        validated registry:
//                          name<TAB>dir<TAB>git common dir<TAB>artifacts dir
//                          (the project dir without the artifacts key); the git
//                          common dir is empty for a project without its own repo
//   at <root> <dir>        directory of the project without its own repo that
//                          holds <dir>, or nothing
//   dependency <dir> <key> where the status of task <key> of project <dir> lives
//   basename <dir> <key>   branch name of that task
//   own-seh <root>         name of every first-level git repo that has its own
//                          .seh/ and harness.config.json (submodules left out)
// dependency takes an optional git ref to read the spec from instead of the
// checkout; basename takes refs to try when the checkout has no spec.

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const REGISTRY = "seh.workspace.json";
const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

class Invalid extends Error {}

function gitPath(dir, flag) {
  const r = spawnSync("git", ["-C", dir, "rev-parse", flag], { encoding: "utf8" });
  return r.status === 0 ? fs.realpathSync(path.resolve(dir, r.stdout.replace(/\n$/, ""))) : null;
}

// Projects set up on their own, one level below a directory that is to become
// their workspace. Setup there must not start a new project over them.
function ownSeh(root) {
  const real = fs.realpathSync(root);
  const git = (args) => spawnSync("git", ["-C", real, ...args], { encoding: "utf8" });
  const listed = git(["config", "-f", ".gitmodules", "--get-regexp", "\\.path$"]);
  const submodules = new Set(
    listed.status === 0 ? listed.stdout.split("\n").filter(Boolean).map((l) => l.slice(l.indexOf(" ") + 1)) : []
  );
  return fs
    .readdirSync(real, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith(".") && !submodules.has(e.name))
    .map((e) => e.name)
    .filter((name) => {
      const dir = path.join(real, name);
      return (
        fs.existsSync(path.join(dir, ".seh")) &&
        fs.existsSync(path.join(dir, "harness.config.json")) &&
        gitPath(dir, "--show-toplevel") === dir
      );
    })
    .sort();
}

// allowMissing: a registered directory that is not there (a fresh clone of the
// seh repo) is returned with missing: true instead of refusing the registry.
function projects(root, { allowMissing = false } = {}) {
  let data;
  try {
    data = JSON.parse(fs.readFileSync(path.join(root, REGISTRY), "utf8"));
  } catch {
    throw new Invalid(`unreadable ${REGISTRY}`);
  }
  const map = data && data.projects;
  if (!map || typeof map !== "object" || Array.isArray(map) || Object.keys(map).length === 0) {
    throw new Invalid(`${REGISTRY} lists no projects`);
  }
  const artifacts = artifactsSetting(root, data);
  const seen = new Set();
  const top = fs.realpathSync(root);
  const list = Object.entries(map).map(([name, value]) => {
    const bad = (why) => new Invalid(`${REGISTRY} entry ${name}: ${why}`);
    if (!NAME.test(name)) throw bad("bad project name");
    if (typeof value !== "string" || value === "" || path.isAbsolute(value) || value.split(/[\\/]/).includes("..")) {
      throw bad("directory must be relative to the root, without ..");
    }
    const full = path.join(root, value);
    if (allowMissing && !fs.existsSync(full)) {
      const dir = physical(full);
      return { name, dir, common: null, rel: path.relative(fs.realpathSync(root), dir), missing: true };
    }
    if (!fs.existsSync(full) || !fs.statSync(full).isDirectory()) throw bad(`${value} is not a directory`);
    const dir = fs.realpathSync(full);
    if (dir === top) throw bad(`${value} is the workspace root`);
    // No repo is fine, also inside the root's one; inside any other repo is not.
    const repo = gitPath(dir, "--show-toplevel");
    const own = repo === dir;
    if (!own && (fs.existsSync(path.join(dir, ".git")) || (repo !== null && repo !== top))) {
      throw bad(`${value} is not the top level of a git repo`);
    }
    if (fs.existsSync(path.join(dir, ".seh"))) throw bad(`${value} has its own .seh/`);
    if (seen.has(dir)) throw bad(`${value} is listed twice`);
    seen.add(dir);
    return { name, dir, common: own ? gitPath(dir, "--git-common-dir") : null, rel: path.relative(top, dir) };
  });
  return placeArtifacts(root, artifacts, list);
}

// The checked "artifacts" value of the registry, or null without the key.
function artifactsSetting(root, data) {
  if (!Object.prototype.hasOwnProperty.call(data, "artifacts")) return null;
  const value = data.artifacts;
  const bad = (field, why) => new Invalid(`${REGISTRY} ${field}: ${why}`);
  if (!value || typeof value !== "object" || Array.isArray(value)) throw bad("artifacts", "must be an object");
  for (const key of Object.keys(value)) {
    // commit and push are the old place of agents.artifactsGit: setup moves them.
    if (!["dir", "commit", "push"].includes(key)) throw bad(`artifacts.${key}`, "unknown key");
  }
  const { dir = "projects" } = value;
  if (typeof dir !== "string" || dir === "" || path.isAbsolute(dir) || dir.split(/[\\/]/).includes("..")) {
    throw bad("artifacts.dir", "must be relative to the root, without ..");
  }
  return { dir };
}

// Physical path of a directory that may not exist yet.
function physical(dir) {
  if (fs.existsSync(dir)) return fs.realpathSync(dir);
  return path.join(physical(path.dirname(dir)), path.basename(dir));
}

const within = (dir, parent) => dir === parent || dir.startsWith(parent + path.sep);
const overlap = (a, b) => within(a, b) || within(b, a);

// The project without a repo of its own that holds <dir> (a physical path): the
// longest directory wins, and a repo inside the project answers for itself.
function plainProject(list, dir) {
  const repo = gitPath(dir, "--show-toplevel");
  return list
    .filter((p) => !p.missing && p.common === null && within(dir, p.dir) && !(repo && within(repo, p.dir)))
    .sort((a, b) => b.dir.length - a.dir.length)[0];
}

// Adds each project's artifacts dir: the project dir without the key.
function placeArtifacts(root, setting, list) {
  if (!setting) return list.map((p) => ({ ...p, artifacts: p.dir }));
  const parent = physical(path.join(fs.realpathSync(root), setting.dir));
  const placed = list.map((p) => ({ ...p, artifacts: physical(path.join(parent, p.name)) }));
  for (const { name, dir } of list) {
    if (overlap(parent, dir) || placed.some((p) => overlap(p.artifacts, dir))) {
      throw new Invalid(`${REGISTRY} artifacts.dir: overlaps project ${name}`);
    }
  }
  return placed;
}

function frontmatter(content) {
  const text = content.replace(/\r\n/g, "\n");
  const block = /^---\n([\s\S]*?)\n---/.exec(text.replace(/^\uFEFF/, ""));
  const field = (name) => {
    const m = block && new RegExp(`^${name}:[ \\t]*(.*)$`, "m").exec(block[1]);
    return m ? m[1].trim().replace(/^(["'])(.*)\1$/, "$2") : "";
  };
  return { status: field("status"), tracker: field("tracker") };
}

// close-task moves a finished task's spec to the archive.
const FEATURES = ["docs/features", "docs/archive/features"];

// File names in a spec folder and their reader, from the checkout or from a ref.
function specSource(dir, folder, ref) {
  if (ref) {
    const run = (args) => spawnSync("git", ["-C", dir, ...args], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
    const list = run(["ls-tree", "-z", "--name-only", ref, `${folder}/`]);
    return {
      names: list.status === 0 ? list.stdout.split("\0").filter(Boolean).map((f) => path.posix.basename(f)) : [],
      read: (name) => run(["show", `${ref}:${folder}/${name}`]).stdout,
    };
  }
  const base = path.join(dir, folder);
  return {
    names: fs.existsSync(base) ? fs.readdirSync(base) : [],
    read: (name) => fs.readFileSync(path.join(base, name), "utf8"),
  };
}

// An active spec wins over an archived one, by file name first, then by tracker key.
function findSpec(dir, key, ref) {
  const sources = FEATURES.map((folder) => specSource(dir, folder, ref));
  const own = `${key}.feature.md`;
  for (const { names, read } of sources) {
    if (names.includes(own)) return { basename: key, ...frontmatter(read(own)) };
  }
  for (const { names, read } of sources) {
    for (const name of names.sort()) {
      if (!name.endsWith(".feature.md")) continue;
      const spec = frontmatter(read(name));
      if (spec.tracker === key) return { basename: name.slice(0, -".feature.md".length), ...spec };
    }
  }
  return null;
}

// Output: key=value lines. source=local: status/satisfied are final.
// source=tracker: ask <tracker> get <ticket> and compare with blocker.
function dependency(dir, key, ref) {
  // Required here: config.cjs requires this file.
  const { load } = require("./config.cjs");
  let config;
  try {
    config = load(dir).config;
  } catch (err) {
    throw new Invalid(err.message);
  }
  const agents = (config && config.agents) || {};
  const tracker = agents.tracker;
  const kind = tracker ? tracker.kind || (tracker.url && tracker.user ? "jira" : "") : "";
  const ticketShape = kind === "jira" ? /^[A-Z][A-Z0-9_]*-\d+$/ : kind === "ado" ? /^\d+$/ : null;
  const home = require("./config.cjs").home(dir);
  const spec = findSpec(home, key, ref);
  const basename = spec ? spec.basename : key;
  let ticket = "";
  if (kind) {
    if (spec && spec.tracker) ticket = spec.tracker;
    else if (ticketShape && ticketShape.test(key)) ticket = key;
  }
  if (!spec && !ticket) throw new Invalid(`no spec for ${key}`);
  const statusOff = Boolean(tracker && tracker.write && tracker.write.status !== true);
  const out = { basename };
  if (spec && spec.status) {
    const done = agents.statuses && agents.statuses.done;
    if (!done) throw new Invalid("agents.statuses.done is not set");
    Object.assign(out, { source: "local", status: spec.status, satisfied: spec.status === done ? "yes" : "no" });
  } else if (ticket && !(spec && statusOff)) {
    const blocker = tracker.statuses && tracker.statuses.blocker;
    if (!blocker) throw new Invalid("agents.tracker.statuses.blocker is not set");
    Object.assign(out, { source: "tracker", tracker: kind, ticket, blocker });
  } else {
    throw new Invalid(`the spec of ${key} has no status: line`);
  }
  // With artifacts a done spec still waits for the merge; dep-state needs to know.
  if (home !== dir) out.spec = spec ? "yes" : "no";
  return out;
}

function main([command, dir, key, ...refs]) {
  if (command === "projects") {
    return projects(dir).map((p) => `${p.name}\t${p.dir}\t${p.common || ""}\t${p.artifacts}`);
  }
  if (command === "at") {
    const hit = plainProject(projects(dir, { allowMissing: true }), fs.realpathSync(key));
    return hit ? [hit.dir] : [];
  }
  if (command === "own-seh") {
    return ownSeh(dir);
  }
  if (command === "dependency") {
    return Object.entries(dependency(dir, key, refs[0])).map(([k, v]) => `${k}=${v}`);
  }
  if (command === "basename") {
    const home = require("./config.cjs").home(dir);
    let spec = findSpec(home, key);
    for (const ref of refs) spec = spec || findSpec(home, key, ref);
    return [spec ? spec.basename : key];
  }
  throw new Invalid(`unknown command ${command}`);
}

module.exports = { projects, plainProject, ownSeh };

if (require.main === module) {
  try {
    const lines = main(process.argv.slice(2));
    process.stdout.write(lines.map((l) => `${l}\n`).join(""));
  } catch (err) {
    process.stdout.write(err.message);
    process.exit(2);
  }
}
