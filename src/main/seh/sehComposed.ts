import path from 'node:path';
import type { SehPlain } from '../../shared/sehTasks';
import { configValues, merge, STEPS, type SehConfig } from './sehConfigValues';
import { exists, isObject, readJsonFile } from './sehDirectory';
import { readRegistry, type SehProject, type SehRegistry } from './sehRegistry';
import { refusalNote } from './sehVersion';

// The config of the projects of a seh directory (110), by the rules of `.seh/scripts/config.cjs` for the values the app
// reads: status names, prefix, base branch, Designer switch and tracker. A value in a file where seh does not allow it is
// not used. seh's other checks are not mirrored.

const CONFIG = 'harness.config.json';
const PROJECT = 'harness.config.project.json';
const LOCAL = 'harness.config.local.json';
const PROJECT_LOCAL = 'harness.config.project.local.json';

export interface SehConfigError {
  file: string;
  reason: string;
  // A file of the seh directory concerns every project.
  scope: 'project' | 'directory';
}

export interface SehProjectConfig {
  config: SehConfig;
  errors: SehConfigError[];
  // Why seh is not present for the project (109); null when it is.
  plain: SehPlain['reason'] | null;
  // With `artifacts`: seh and the project's file are there, the shared file is not (112).
  sharedMissing: boolean;
}

type Json = Record<string, unknown>;
type Layer = { file: string; scope: SehConfigError['scope'] };

const has = (object: Json, key: string): boolean => Object.prototype.hasOwnProperty.call(object, key);
const objectOr = (v: unknown): Json => (isObject(v) ? v : {});

class Refused extends Error {}

// Objects merge deeply; in the tracker a value that is not an object cannot replace an object.
function overlay(base: unknown, over: unknown, key: string): unknown {
  if (!isObject(base)) return over;
  if (!isObject(over)) throw new Refused(`${key} must be an object.`);
  const out: Json = { ...base };
  for (const [name, value] of Object.entries(over)) out[name] = has(base, name) ? overlay(base[name], value, `${key}.${name}`) : value;
  return out;
}

const kindOf = (tracker: Json): unknown => tracker.kind || (tracker.url && tracker.user ? 'jira' : undefined);

// A project's `tracker: null` removes the shared one, another `kind` replaces it, else it merges.
function projectTracker(shared: unknown, agents: unknown): unknown {
  const base = shared === null ? undefined : shared;
  if (agents === undefined) return base;
  if (!isObject(agents)) {
    if (base !== undefined) throw new Refused('agents must be an object: it replaces the tracker.');
    return undefined;
  }
  if (!has(agents, 'tracker')) return base;
  const own = agents.tracker;
  if (own === null) return undefined;
  if (base === undefined) return own;
  if (isObject(own) && isObject(base) && own.kind !== undefined && own.kind !== kindOf(base)) return own;
  return overlay(base, own, 'agents.tracker');
}

// A local file sets only the login of a tracker that the project has.
function localTracker(tracker: unknown, data: Json): unknown {
  const agents = data.agents;
  if (!isObject(agents) || !has(agents, 'tracker')) return tracker;
  const own = agents.tracker;
  if (!isObject(own)) throw new Refused('agents.tracker must be an object.');
  for (const [name, value] of Object.entries(own)) {
    if (name !== 'user') throw new Refused(`agents.tracker.${name} cannot be set locally.`);
    if (typeof value !== 'string') throw new Refused('agents.tracker.user must be a string.');
  }
  return isObject(tracker) ? overlay(tracker, own, 'agents.tracker') : tracker;
}

// The files a project's config is made of, read, with what is wrong with them.
function reader(errors: SehConfigError[]) {
  return async (layer: Layer): Promise<Json | null> => {
    const read = await readJsonFile(layer.file);
    if (read.state === 'missing') return null;
    if (read.state === 'ok' && isObject(read.value)) return read.value;
    errors.push({ ...layer, reason: read.state === 'error' ? read.reason : 'is not a JSON object.' });
    return {};
  };
}

// `codeDir`: the project's directory or its task worktree, whose config counts without `artifacts`.
export async function readProjectConfig(sehDir: string, project: Pick<SehProject, 'name' | 'dir' | 'taskDir'>, codeDir: string = project.dir): Promise<SehProjectConfig> {
  const errors: SehConfigError[] = [];
  const read = reader(errors);
  const apart = project.taskDir !== project.dir;
  const directoryFile = (name: string): Layer => ({ file: path.join(sehDir, name), scope: 'directory' });
  const projectFile = (name: string): Layer => ({ file: path.join(apart ? project.taskDir : codeDir, name), scope: 'project' });
  // Applies a change to the tracker; a refused one is the error of its file.
  let tracker: unknown;
  const apply = (layer: Layer, change: () => unknown): void => {
    try {
      tracker = change();
    } catch (err) {
      if (!(err instanceof Refused)) throw err;
      errors.push({ ...layer, reason: err.message });
    }
  };

  let merged: Json;
  let projectData: Json | null;
  let installed = true;
  // `agents.git` is merged over every file that sets it (112).
  let git: unknown;
  const addGit = (data: Json | null): void => {
    const own = objectOr(data?.agents).git;
    if (own !== undefined) git = merge(git, own);
  };
  const locals: Layer[] = [directoryFile(LOCAL)];
  if (apart) {
    const sharedData = await read(directoryFile(CONFIG));
    projectData = await read(projectFile(PROJECT));
    const old = projectFile(CONFIG);
    if (projectData === null && (await exists(old.file))) errors.push({ ...old, reason: `is an old full config; ${PROJECT} is expected.` });
    installed = sharedData !== null;
    addGit(sharedData);
    addGit(projectData);
    const shared = objectOr(sharedData?.agents);
    const own = objectOr(projectData?.agents);
    apply(projectFile(PROJECT), () => projectTracker(shared.tracker, projectData === null || !has(projectData, 'agents') ? undefined : projectData.agents));
    // Status names and the Designer switch merge key by key; the prefix is shared, the base branch the project's.
    const both = (name: string): unknown => (!has(own, name) ? shared[name] : isObject(shared[name]) && !isObject(own[name]) ? shared[name] : merge(shared[name], own[name]));
    merged = {
      seh: { generatedPrefix: objectOr(sharedData?.seh).generatedPrefix },
      agents: { statuses: both('statuses'), designer: both('designer'), baseBranch: own.baseBranch },
    };
    locals.push(projectFile(PROJECT_LOCAL));
  } else {
    projectData = await read(projectFile(CONFIG));
    merged = projectData ?? {};
    tracker = objectOr(merged.agents).tracker;
    addGit(merged);
  }
  for (const layer of locals) {
    const data = await read(layer);
    addGit(data);
    if (data !== null) apply(layer, () => localTracker(tracker, data));
  }

  const values = configValues({ ...merged, agents: { ...objectOr(merged.agents), git, tracker: errors.length > 0 ? undefined : tracker } });
  const seh = await exists(path.join(sehDir, '.seh'));
  const plain = seh && projectData !== null && installed ? null : seh ? 'not-set-up' : projectData !== null ? 'not-installed' : 'absent';
  if (errors.length > 0) {
    const note = await refusalNote(sehDir);
    for (const error of errors) error.reason += note;
  }
  // Without seh, a step the config does not name has the seh default (109).
  return { config: plain === null ? values : { ...values, groups: values.groups.map((name, i) => name || STEPS[i]) }, errors, plain, sharedMissing: seh && projectData !== null && !installed };
}

export interface SehDirectoryReading {
  registry: SehRegistry;
  projects: (SehProject & SehProjectConfig)[];
}

// Everything the app reads of a seh directory: an error of one project leaves the others.
export async function readSehDirectory(sehDir: string): Promise<SehDirectoryReading> {
  const registry = await readRegistry(sehDir);
  if (registry.problem !== null) return { registry: { ...registry, problem: registry.problem + (await refusalNote(sehDir)) }, projects: [] };
  const projects = await Promise.all(registry.projects.map(async (p) => ({ ...p, ...(await readProjectConfig(sehDir, p)) })));
  return { registry, projects };
}
