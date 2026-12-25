"use strict";

// The one place where harness.config.json and the user's local overrides are
// merged. CommonJS on purpose: it runs inside a project whose package.json may
// say "type": "module".
//   show <root>          merged config as JSON
//   get <root> <key>     value at dotted <key>; strings raw, else JSON; unset: exit 3
//   where <root> <key>   file that supplies <key>; unset: exit 3
//   check <root>         validate the local files only
//   home <root>          directory of the project's seh files
// <root> is the project directory (or its task worktree). In a workspace with
// artifacts the team config is read from the project's artifacts dir.
// Exit 2: stdout holds "<what>\t<what to do>".

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const BASE = "harness.config.json";
const LOCAL = "harness.config.local.json";
const REGISTRY = "seh.workspace.json";
const ROLES = ["architect", "designer", "critic", "implementer", "consultant", "reviewer"];
const GIT_OPS = ["worktree", "commit", "push", "pr"];

class Invalid extends Error {
  constructor(message, hint) {
    super(message);
    this.hint = hint || `fix that file or run /_setit-se`;
  }
}

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

const boolean = { expect: "true or false", ok: (v) => typeof v === "boolean" };
const text = { expect: "a string", ok: (v) => typeof v === "string" };
const models = {
  expect: "an object of host id to model string",
  ok: (v) => isObject(v) && Object.values(v).every((m) => typeof m === "string"),
};
const consult = {
  expect: "any, significant or broad",
  ok: (v) => ["any", "significant", "broad"].includes(v),
};

// Everything a local file may set. All other keys belong to the team.
const ALLOWED = {
  agents: {
    git: Object.fromEntries(GIT_OPS.map((op) => [op, boolean])),
    roles: Object.fromEntries(ROLES.map((role) => [role, { model: models }])),
    lessons: { enabled: boolean },
    brainstorm: { consult, model: models },
    commitTrailer: text,
    tracker: { user: text },
  },
};

function validate(value, rule, key, file) {
  if (rule.ok) {
    if (!rule.ok(value)) throw new Invalid(`${file}: ${key} must be ${rule.expect}`);
    return;
  }
  if (!isObject(value)) throw new Invalid(`${file}: ${key || "the file"} must be an object`);
  for (const [name, child] of Object.entries(value)) {
    const at = key ? `${key}.${name}` : name;
    if (!Object.prototype.hasOwnProperty.call(rule, name)) {
      throw new Invalid(`${file}: ${at} cannot be set locally`, `remove it there; set it in ${BASE}`);
    }
    validate(child, rule[name], at, file);
  }
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    throw new Invalid(`${file} is unreadable JSON`);
  }
}

function git(dir, ...args) {
  const r = spawnSync("git", ["-C", dir, "rev-parse", ...args], { encoding: "utf8" });
  return r.status === 0 ? r.stdout.replace(/\n$/, "") : null;
}

function gitDir(dir, flag) {
  const out = git(dir, flag);
  return out === null ? null : fs.realpathSync(path.resolve(dir, out));
}

// The project's own local file. A linked worktree without one uses the file of
// the primary checkout: ignored files do not come with a new worktree.
function projectLocal(root) {
  const own = path.join(root, LOCAL);
  if (fs.existsSync(own)) return own;
  const common = gitDir(root, "--git-common-dir");
  if (!common || common === gitDir(root, "--git-dir") || path.basename(common) !== ".git") return null;
  const primary = path.join(path.dirname(common), LOCAL);
  return fs.existsSync(primary) ? primary : null;
}

// True when the registry in <dir> has the artifacts key: only then can a git
// repo be a workspace root.
function hasArtifacts(dir) {
  try {
    const data = JSON.parse(fs.readFileSync(path.join(dir, REGISTRY), "utf8"));
    return isObject(data) && Object.prototype.hasOwnProperty.call(data, "artifacts");
  } catch {
    return false;
  }
}

// { ws, project } of a registered project: <root> is its directory, a worktree
// of it, or its artifacts dir. Else null.
function locate(root) {
  const real = fs.realpathSync(root);
  let dir = real;
  for (;;) {
    if (fs.existsSync(path.join(dir, REGISTRY)) && (!fs.existsSync(path.join(dir, ".git")) || hasArtifacts(dir))) {
      break;
    }
    const up = path.dirname(dir);
    if (up === dir) return null;
    dir = up;
  }
  const common = gitDir(root, "--git-common-dir");
  if (!common) return null;
  const { projects } = require("./workspace.cjs");
  let list;
  try {
    list = projects(dir);
  } catch (err) {
    throw new Invalid(err.message, "run /_setit-se in the workspace root");
  }
  const project =
    list.find((p) => p.common === common) ||
    list.find((p) => p.artifacts !== p.dir && (real === p.artifacts || real.startsWith(p.artifacts + path.sep)));
  return project ? { ws: dir, project } : null;
}

// Where the seh files of <root> are: its artifacts dir, else <root> itself.
function homeOf(root, at) {
  return at && at.project.artifacts !== at.project.dir ? at.project.artifacts : root;
}

const home = (root) => homeOf(root, locate(root));

// The one local file that applies, as a list of layers. A workspace has only the
// root file, for every project; a project file there is refused, not ignored.
function localLayers(root, at) {
  let file = projectLocal(root);
  if (at) {
    const shared = path.join(at.ws, LOCAL);
    const own = path.join(homeOf(root, at), LOCAL);
    if (!file && fs.existsSync(own)) file = own;
    if (file) {
      throw new Invalid(`${file}: a workspace project has no local file`, `move its keys to ${shared}`);
    }
    file = fs.existsSync(shared) ? shared : null;
  }
  if (!file) return [];
  const data = readJson(file);
  validate(data, ALLOWED, "", file);
  return [{ file, data }];
}

// Objects merge deeply; anything else, arrays included, replaces.
function merge(base, over) {
  if (!isObject(base) || !isObject(over)) return over;
  const out = { ...base };
  for (const [name, value] of Object.entries(over)) {
    out[name] = Object.prototype.hasOwnProperty.call(base, name) ? merge(base[name], value) : value;
  }
  return out;
}

function lookup(data, key) {
  let at = data;
  for (const name of key.split(".")) {
    if (!isObject(at) || !Object.prototype.hasOwnProperty.call(at, name)) return undefined;
    at = at[name];
  }
  return at;
}

// A local layer as it applies on top of the team config.
function applicable(data, team) {
  if (!data.agents) return data;
  const agents = { ...data.agents };
  // A local login does not connect a tracker the project does not have.
  if (agents.tracker && !isObject(lookup(team, "agents.tracker"))) delete agents.tracker;
  return { ...data, agents };
}

function load(root) {
  const at = locate(root);
  const base = path.join(homeOf(root, at), BASE);
  if (!fs.existsSync(base)) throw new Invalid(`${BASE} is missing`, "run /_setit-se in this project");
  const team = readJson(base);
  const layers = localLayers(root, at).map((layer) => ({ file: layer.file, data: applicable(layer.data, team) }));
  let config = team;
  // Without agents.git every operation is on: a partial local block keeps that.
  if (layers.some((l) => lookup(l.data, "agents.git")) && lookup(team, "agents.git") === undefined) {
    config = merge(config, { agents: { git: Object.fromEntries(GIT_OPS.map((op) => [op, true])) } });
  }
  for (const layer of layers) config = merge(config, layer.data);
  return { config, layers: [{ file: base, data: team }, ...layers] };
}

function print(value) {
  process.stdout.write(`${typeof value === "string" ? value : JSON.stringify(value, null, 2)}\n`);
}

function main([command, root, key]) {
  if (command === "home") {
    print(home(root));
    return 0;
  }
  if (command === "check") {
    const at = locate(root);
    if (fs.existsSync(path.join(homeOf(root, at), BASE))) localLayers(root, at);
    return 0;
  }
  const { config, layers } = load(root);
  if (command === "show") {
    print(config);
    return 0;
  }
  const value = lookup(config, key);
  if (value === undefined) return 3;
  if (command === "get") {
    print(value);
    return 0;
  }
  print([...layers].reverse().find((l) => lookup(l.data, key) !== undefined)?.file || layers[0].file);
  return 0;
}

module.exports = { home, load };

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (err) {
    if (!(err instanceof Invalid)) throw err;
    process.stdout.write(`${err.message}\t${err.hint}`);
    process.exitCode = 2;
  }
}
