"use strict";

// The one place where the config files are merged: harness.config.json and the
// user's local overrides, or in a workspace with artifacts the four layers
// shared -> project -> local -> project local. CommonJS on purpose: it runs inside a project whose package.json may
// say "type": "module".
//   show <root>          merged config as JSON
//   get <root> <key>     value at dotted <key>; strings raw, else JSON; unset: exit 3
//   where <root> <key>   file that supplies <key>; unset: exit 3
//   check <root>         validate the files; with artifacts print the composed
//                        config as one line of JSON, else print nothing
//   home <root>          directory of the project's seh files
// <root> is the project directory (or its task worktree). In a workspace with
// artifacts the project's config files are in its artifacts dir, the shared and
// the user's ones in the root, and the root itself is no project.
// Exit 2: stdout holds "<what>\t<what to do>".

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const BASE = "harness.config.json";
const LOCAL = "harness.config.local.json";
const PROJECT = "harness.config.project.json";
const PROJECT_LOCAL = "harness.config.project.local.json";
const LAYER_FILES = { shared: BASE, project: PROJECT, local: LOCAL, projectLocal: PROJECT_LOCAL };
const REGISTRY = "seh.workspace.json";
const ROLES = ["architect", "designer", "critic", "implementer", "consultant", "reviewer"];
const GIT_OPS = ["worktree", "commit", "push", "pr"];
const GATE_KINDS = ["command", "source", "human"];

class Invalid extends Error {
  constructor(message, hint) {
    super(message);
    this.hint = hint || `fix that file or run /_setit`;
  }
}

// Invalid with the layer and the dotted key at fault.
function fault(layer, key, message, hint) {
  return Object.assign(new Invalid(message, hint), { layer, key });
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
// The longest delay a timer of node takes, in seconds: a longer one fires at once.
const MAX_SECONDS = 2147483;
const seconds = {
  expect: `a positive number up to ${MAX_SECONDS}`,
  ok: (v) => typeof v === "number" && v > 0 && v <= MAX_SECONDS,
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
    gates: { timeLimit: seconds },
  },
};

// The local file in the root of a workspace with artifacts may also switch the
// git of the seh repo; its base branch is the team's.
const ALLOWED_ROOT = {
  agents: { ...ALLOWED.agents, artifactsGit: { commit: boolean, push: boolean } },
};

// A project's own local file: the same list without the models, which the whole
// workspace shares through one set of agent files. The seh repo is one for all.
const WORKSPACE_WIDE = {};
const ALLOWED_PROJECT = {
  agents: {
    ...ALLOWED.agents,
    roles: Object.fromEntries(ROLES.map((role) => [role, { model: WORKSPACE_WIDE }])),
    brainstorm: { consult, model: WORKSPACE_WIDE },
    artifactsGit: WORKSPACE_WIDE,
  },
};

// Where a key of the two team files belongs. The only such table: it is shown in
// references/harness.config.md. A key it does not cover is allowed in both.
const PLACES = {
  "seh.generatedFrom": "shared",
  "seh.generatedPrefix": "shared",
  "agents.harnesses": "shared",
  "agents.artifactsGit": "shared",
  "agents.roles.*.model": "shared",
  "agents.brainstorm.model": "shared",
  jiraOffer: "shared",
  product: "project",
  packsIgnored: "project",
  "agents.baseBranch": "project",
  "agents.docs": "project",
  "agents.brainstorm.members": "project",
  "agents.contentLanguage": "both",
  "agents.statuses": "both",
  "agents.git": "both",
  "agents.reportChange": "both",
  "agents.lessons.enabled": "both",
  "agents.commitTrailer": "both",
  "agents.brainstorm.consult": "both",
  "agents.roles.*.rules": "both",
  "agents.roles.*.checklist": "both",
  "agents.tracker": "both",
  "agents.gates": "both",
};

const exact = (segments) => PLACES[segments.map((s, i) => (i === 2 && segments[1] === "roles" ? "*" : s)).join(".")];

// Place of a dotted key: its own entry or that of a parent, else undefined.
function placeOf(key) {
  const segments = key.split(".");
  for (let n = segments.length; n > 0; n -= 1) {
    const place = exact(segments.slice(0, n));
    if (place) return place;
  }
  return undefined;
}

function validate(value, rule, key, file, layer, teamFile) {
  if (rule === WORKSPACE_WIDE) {
    throw fault(layer, key, `${file}: ${key} cannot be set for one project`, `set it in ${BASE} or ${LOCAL} in the workspace root`);
  }
  if (rule.ok) {
    if (!rule.ok(value)) throw fault(layer, key, `${file}: ${key} must be ${rule.expect}`);
    return;
  }
  if (!isObject(value)) throw fault(layer, key, `${file}: ${key || "the file"} must be an object`);
  for (const [name, child] of Object.entries(value)) {
    const at = key ? `${key}.${name}` : name;
    if (!Object.prototype.hasOwnProperty.call(rule, name)) {
      throw fault(layer, at, `${file}: ${at} cannot be set locally`, `remove it there; set it in ${teamFile(at)}`);
    }
    validate(child, rule[name], at, file, layer, teamFile);
  }
}

// BLOCKED for a malformed agents.gates of a team file. A missing or null key is
// unset; keys seh does not know pass.
function validateGates(data, layer, file) {
  const fail = (key, what) => {
    throw fault(layer, key, `${file}: ${key} ${what}`);
  };
  const unset = (v) => v === undefined || v === null;
  const filled = (v) => typeof v === "string" && v.trim() !== "";
  const gates = lookup(data, "agents.gates");
  if (unset(gates)) return;
  if (!isObject(gates)) fail("agents.gates", "must be an object");
  const { timeLimit, always } = gates;
  if (!unset(timeLimit) && !seconds.ok(timeLimit)) fail("agents.gates.timeLimit", `must be ${seconds.expect}`);
  if (unset(always)) return;
  if (!Array.isArray(always)) fail("agents.gates.always", "must be a list");
  always.forEach((gate, i) => {
    const at = `agents.gates.always[${i}]`;
    if (!isObject(gate)) fail(at, "must be an object");
    if (!GATE_KINDS.includes(gate.kind)) fail(`${at}.kind`, "must be command, source or human");
    if (!filled(gate.text)) fail(`${at}.text`, "must be a non-empty string");
    if (gate.kind === "command" && !filled(gate.command)) fail(`${at}.command`, "must be a non-empty string");
    // gate.cjs owns what counts as a link.
    if (gate.kind === "source" && !require("./gate.cjs").links(gate.text).length) fail(`${at}.text`, "must link a source");
    if (![undefined, "ui", "bug"].includes(gate.when)) fail(`${at}.when`, "must be ui or bug");
  });
}

// BLOCKED for a malformed agents.artifactsGit, the git of the seh repo. A
// missing or null key is unset; keys seh does not know pass.
function validateArtifactsGit(data, layer, file) {
  const fail = (key, what) => {
    throw fault(layer, key, `${file}: ${key} ${what}`);
  };
  const git = lookup(data, "agents.artifactsGit");
  if (git === undefined || git === null) return;
  if (!isObject(git)) fail("agents.artifactsGit", "must be an object");
  const { baseBranch } = git;
  if (baseBranch !== undefined && baseBranch !== null && typeof baseBranch !== "string") {
    fail("agents.artifactsGit.baseBranch", "must be a string or null");
  }
  for (const name of ["commit", "push"]) {
    if (git[name] !== undefined && !boolean.ok(git[name])) fail(`agents.artifactsGit.${name}`, `must be ${boolean.expect}`);
  }
}

// BLOCKED for a key of a team file that belongs in the other one.
function validatePlaces(data, layer, file, other, segments = []) {
  for (const [name, value] of Object.entries(data)) {
    const at = [...segments, name];
    const place = exact(at);
    if (place && place !== "both" && place !== layer) {
      const key = at.join(".");
      throw fault(layer, key, `${file}: ${key} belongs in ${other}`, "move it there or run /_setit in the workspace root");
    }
    if (!place && isObject(value)) validatePlaces(value, layer, file, other, at);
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
// repo be a workspace root. An unreadable registry cannot say: BLOCKED.
function hasArtifacts(dir) {
  const file = path.join(dir, REGISTRY);
  if (!fs.existsSync(file)) return false;
  const data = readJson(file);
  return isObject(data) && Object.prototype.hasOwnProperty.call(data, "artifacts");
}

// { ws, project, byRepo } of a registered project: <root> is its directory or a
// worktree of it (byRepo), a directory of a project without a repo, or its
// artifacts dir. { ws } in the root of a
// workspace with artifacts, which is no project. Else null.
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
  const { projects, plainProject } = require("./workspace.cjs");
  let list;
  try {
    list = projects(dir);
  } catch (err) {
    throw new Invalid(err.message, "run /_setit in the workspace root");
  }
  const own = common ? list.find((p) => p.common === common) : undefined;
  const project =
    own ||
    plainProject(list, real) ||
    list.find((p) => p.artifacts !== p.dir && (real === p.artifacts || real.startsWith(p.artifacts + path.sep)));
  if (project) return { ws: dir, project, byRepo: Boolean(own) };
  return hasArtifacts(dir) && common === gitDir(dir, "--git-common-dir") ? { ws: dir } : null;
}

const apart = (at) => Boolean(at && at.project && at.project.artifacts !== at.project.dir);

function refuseRoot(at) {
  if (at && !at.project) {
    throw new Invalid("no project selected", "pass --project <name> or run from a project directory");
  }
}

// Where the seh files of <root> are: its artifacts dir, else <root> itself.
function homeOf(root, at) {
  return apart(at) ? at.project.artifacts : root;
}

function home(root) {
  const at = locate(root);
  refuseRoot(at);
  return homeOf(root, at);
}

// The one local file that applies, as a list of layers. A workspace has only the
// root file, for every project; a project file there is refused, not ignored.
function localLayers(root, at, rules = ALLOWED) {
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
  validate(data, rules, "", file, "local", () => BASE);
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

// Like merge, but a value that is not an object cannot replace an object.
function overlay(base, over, layer, file, key = "") {
  if (!isObject(base)) return over;
  if (!isObject(over)) throw fault(layer, key, `${file}: ${key || "the file"} must be an object`);
  const out = { ...base };
  for (const [name, value] of Object.entries(over)) {
    const at = key ? `${key}.${name}` : name;
    out[name] = Object.prototype.hasOwnProperty.call(base, name) ? overlay(base[name], value, layer, file, at) : value;
  }
  return out;
}

const kindOf = (tracker) => tracker.kind || (tracker.url && tracker.user ? "jira" : undefined);

// The project layer as it applies on the shared one: drops from <config> (a copy
// of the shared data) what the project removes or replaces, and returns what to
// lay over it.
function ontoShared(config, data) {
  const over = structuredClone(data);
  if (!isObject(over.agents) || !isObject(config.agents)) {
    if (over.agents && over.agents.tracker === null) delete over.agents.tracker;
    return over;
  }
  const { tracker } = over.agents;
  if (tracker === null) {
    delete config.agents.tracker;
    delete over.agents.tracker;
  } else if (isObject(tracker) && isObject(config.agents.tracker)) {
    if (tracker.kind !== undefined && tracker.kind !== kindOf(config.agents.tracker)) delete config.agents.tracker;
  }
  for (const [role, own] of Object.entries(isObject(over.agents.roles) ? over.agents.roles : {})) {
    const base = lookup(config, `agents.roles.${role}`);
    if (!isObject(base) || !isObject(own)) continue;
    for (const name of ["rules", "checklist"]) {
      if (base[name] === undefined || own[name] === undefined) continue;
      own[name] = [].concat(base[name], own[name]);
      delete base[name];
    }
  }
  // Standing gates add up, shared first: a project cannot switch one off.
  const shared = lookup(config, "agents.gates.always");
  const own = lookup(over, "agents.gates.always");
  if (Array.isArray(shared) && own !== undefined) {
    over.agents.gates.always = shared.concat(own || []);
    delete config.agents.gates.always;
  }
  return over;
}

// The config of one project of a workspace with artifacts, from the data of its
// layers (the local ones optional). No file system: test/config-cases.json.
function compose(data, files = {}) {
  const fileOf = (name) => files[name] || LAYER_FILES[name];
  for (const name of Object.keys(LAYER_FILES)) {
    if (data[name] !== undefined && !isObject(data[name])) {
      throw fault(name, "", `${fileOf(name)}: the file must be an object`);
    }
  }
  validatePlaces(data.shared, "shared", fileOf("shared"), `${PROJECT} of each project`);
  validatePlaces(data.project, "project", fileOf("project"), fileOf("shared"));
  for (const name of ["shared", "project"]) validateGates(data[name], name, fileOf(name));
  const teamFile = (key) => (placeOf(key) === "project" ? fileOf("project") : fileOf("shared"));
  validateArtifactsGit(data.shared, "shared", fileOf("shared"));
  const localRules = { local: ALLOWED_ROOT, projectLocal: ALLOWED_PROJECT };
  for (const [name, rule] of Object.entries(localRules)) {
    if (data[name] !== undefined) validate(data[name], rule, "", fileOf(name), name, teamFile);
  }

  let config = structuredClone(data.shared);
  if (isObject(config.agents) && config.agents.tracker === null) delete config.agents.tracker;
  config = overlay(config, ontoShared(config, data.project), "project", fileOf("project"));
  const layers = ["shared", "project"].map((name) => ({ name, file: fileOf(name), data: data[name] }));
  const team = config;
  for (const name of Object.keys(localRules)) {
    if (data[name] === undefined) continue;
    const over = applicable(data[name], team);
    config = overlay(config, over, name, fileOf(name));
    layers.push({ name, file: fileOf(name), data: over });
  }
  // Without agents.git every operation is on: a partial block keeps that.
  if (isObject(lookup(config, "agents.git"))) {
    config.agents.git = { ...Object.fromEntries(GIT_OPS.map((op) => [op, true])), ...config.agents.git };
  }
  return { config, layers };
}

// load() of a project that keeps its seh files apart.
function loadApart(root, { ws, project, byRepo }) {
  const dir = project.artifacts;
  const setup = "run /_setit in the workspace root";
  const has = (file) => fs.existsSync(file);
  // The primary checkout and, in a worktree, <root> itself.
  const repos = [...new Set([project.dir, ...(byRepo ? [fs.realpathSync(root)] : [])])];
  for (const name of [PROJECT, PROJECT_LOCAL]) {
    if (has(path.join(ws, name))) {
      throw new Invalid(`${path.join(ws, name)}: the workspace root holds no project file`, `move it to the artifacts dir of its project`);
    }
    for (const repo of repos) {
      if (has(path.join(repo, name))) {
        throw new Invalid(`${path.join(repo, name)}: a project repo holds no seh config`, `move it to ${path.join(dir, name)}`);
      }
    }
  }
  for (const at of [...repos, dir]) {
    if (has(path.join(at, LOCAL))) {
      throw new Invalid(
        `${path.join(at, LOCAL)}: a workspace project has no local file`,
        `move its keys to ${path.join(ws, LOCAL)} or ${path.join(dir, PROJECT_LOCAL)}`
      );
    }
  }
  if (has(path.join(dir, BASE))) throw new Invalid(`${path.join(dir, BASE)} is an old full config and is not read`, setup);
  const files = {
    shared: path.join(ws, BASE),
    project: path.join(dir, PROJECT),
    local: path.join(ws, LOCAL),
    projectLocal: path.join(dir, PROJECT_LOCAL),
  };
  const data = {};
  for (const [name, file] of Object.entries(files)) {
    if (has(file)) {
      try {
        data[name] = readJson(file);
      } catch (err) {
        throw new Invalid(err.message, `fix that file or ${setup}`);
      }
    } else if (name === "shared" || name === "project") {
      throw new Invalid(`${file} is missing`, setup);
    }
  }
  return compose(data, files);
}

function load(root) {
  const at = locate(root);
  refuseRoot(at);
  if (apart(at)) return loadApart(root, at);
  const project = at && at.project ? at : null;
  const base = path.join(homeOf(root, project), BASE);
  if (!fs.existsSync(base)) throw new Invalid(`${BASE} is missing`, "run /_setit in this project");
  const team = readJson(base);
  validateGates(team, "shared", base);
  const layers = localLayers(root, project).map((layer) => ({ file: layer.file, data: applicable(layer.data, team) }));
  let config = team;
  // Without agents.git every operation is on: a partial local block keeps that.
  if (layers.some((l) => lookup(l.data, "agents.git")) && lookup(team, "agents.git") === undefined) {
    config = merge(config, { agents: { git: Object.fromEntries(GIT_OPS.map((op) => [op, true])) } });
  }
  for (const layer of layers) config = merge(config, layer.data);
  return { config, layers: [{ file: base, data: team }, ...layers] };
}

// The composed config a tracker helper works with, or null when it is to read
// <file> (config_path) itself. The scripts compose once and pass it in.
function composedFor(file) {
  if (process.env.SEH_CONFIG_JSON) return JSON.parse(process.env.SEH_CONFIG_JSON);
  return path.basename(file) === PROJECT ? load(path.dirname(file)).config : null;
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
    if (apart(at)) {
      process.stdout.write(JSON.stringify(load(root).config));
      return 0;
    }
    const project = at && at.project ? at : null;
    // at without a project is the root of a workspace with artifacts.
    const rules = at && !at.project ? ALLOWED_ROOT : ALLOWED;
    if (fs.existsSync(path.join(homeOf(root, project), BASE))) localLayers(root, project, rules);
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
  const from = [...layers].reverse().find((l) => lookup(l.data, key) !== undefined);
  // A composed git operation that is on by default is in no file.
  if (!from && layers[0].name) return 3;
  print((from || layers[0]).file);
  return 0;
}

module.exports = { compose, composedFor, home, load, merge, placeOf };

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (err) {
    if (!(err instanceof Invalid)) throw err;
    process.stdout.write(`${err.message}\t${err.hint}`);
    process.exitCode = 2;
  }
}
