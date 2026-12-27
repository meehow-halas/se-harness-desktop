import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { runGit } from '../changes/git';
import { exists, findSehDirectory, isObject, readJsonFile, REGISTRY } from './sehDirectory';

// The registry of a seh directory, read by the rules of `.seh/scripts/workspace.cjs` (110), and the one locator that
// says which seh directory and project a directory belongs to. No script of the project is run.

const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export interface SehProject {
  name: string;
  // The project repository.
  dir: string;
  // Its git common directory.
  common: string;
  // Where its own config and docs are: `dir` without the `artifacts` key.
  taskDir: string;
}

// An entry whose repository cannot be used: seh refuses the whole registry, the app gives the other projects.
export interface SehEntryProblem {
  name: string;
  why: 'missing' | 'not-repo';
}

// One entry of the registry as written, usable or not (111).
export interface SehEntry {
  name: string;
  // The configured directory of the repository.
  dir: string;
  // Where its config and docs are.
  taskDir: string;
}

export interface SehRegistry {
  // Every entry, in registry order.
  entries: SehEntry[];
  projects: SehProject[];
  entryProblems: SehEntryProblem[];
  // Why the whole registry is refused; then there are no projects.
  problem: string | null;
  artifacts: boolean;
}

// `rev-parse <flag>` as a resolved path; null outside git.
export async function gitPath(directory: string, flag: '--show-toplevel' | '--git-common-dir'): Promise<string | null> {
  const res = await runGit(directory, ['rev-parse', flag]);
  if (!res.ok) return null;
  return realpath(path.resolve(directory, res.stdout.replace(/\n$/, ''))).catch(() => null);
}

interface EntryGit {
  mark: string;
  top: string | null;
  common: string | null;
}
const entries = new Map<string, EntryGit>();

// The git facts of an entry's directory, asked again only when its `.git` changed.
async function entryGit(directory: string): Promise<EntryGit> {
  let mark = '-';
  try {
    const st = await stat(path.join(directory, '.git'));
    mark = `${st.mtimeMs}:${st.size}:${st.ino}`;
  } catch {
    // No `.git` here: git answers for a directory above, which is never this one.
  }
  const known = entries.get(directory);
  if (known?.mark === mark) return known;
  const read = { mark, top: await gitPath(directory, '--show-toplevel'), common: await gitPath(directory, '--git-common-dir') };
  if (read.top !== null && read.common !== null) entries.set(directory, read);
  return read;
}

const relativeDir = (v: unknown): v is string => typeof v === 'string' && v !== '' && !path.isAbsolute(v) && !v.split(/[\\/]/).includes('..');

class Refused extends Error {}

// The `artifacts` value of the registry, or null without the key.
async function artifactsSetting(root: string, data: Record<string, unknown>): Promise<{ dir: string } | null> {
  if (!Object.prototype.hasOwnProperty.call(data, 'artifacts')) return null;
  const value = data.artifacts;
  const bad = (field: string, why: string): Refused => new Refused(`${field}: ${why}`);
  if (!isObject(value)) throw bad('artifacts', 'must be an object');
  for (const key of Object.keys(value)) if (!['dir', 'commit', 'push'].includes(key)) throw bad(`artifacts.${key}`, 'unknown key');
  const dir = value.dir === undefined ? 'projects' : value.dir;
  const commit = value.commit === undefined ? true : value.commit;
  const push = value.push === undefined ? commit : value.push;
  if (!relativeDir(dir)) throw bad('artifacts.dir', 'must be relative to the root, without ..');
  if (typeof commit !== 'boolean') throw bad('artifacts.commit', 'must be true or false');
  if (typeof push !== 'boolean') throw bad('artifacts.push', 'must be true or false');
  if (value.push === true && !commit) throw bad('artifacts.push', 'needs commit');
  if ((await gitPath(root, '--show-toplevel')) !== root) throw bad('artifacts', 'the root is not a git repo');
  return { dir };
}

// Physical path of a directory that may not exist yet.
async function physical(directory: string): Promise<string> {
  if (await exists(directory)) return realpath(directory);
  return path.join(await physical(path.dirname(directory)), path.basename(directory));
}

export const within = (dir: string, parent: string): boolean => dir === parent || dir.startsWith(parent + path.sep);
const overlap = (a: string, b: string): boolean => within(a, b) || within(b, a);

async function parse(root: string, data: unknown): Promise<Omit<SehRegistry, 'problem'>> {
  const map = isObject(data) ? data.projects : undefined;
  if (!isObject(data) || !isObject(map)) throw new Refused('lists no projects');
  // An empty list is read as no projects, without an error, although seh refuses it: there is nothing to show.
  if (Object.keys(map).length === 0) return { entries: [], projects: [], entryProblems: [], artifacts: Object.prototype.hasOwnProperty.call(data, 'artifacts') };
  const setting = await artifactsSetting(root, data);
  const seen = new Set<string>();
  const found: Omit<SehProject, 'taskDir'>[] = [];
  const entryProblems: SehEntryProblem[] = [];
  const listed: { name: string; full: string; dir: string | null }[] = [];
  for (const [name, value] of Object.entries(map)) {
    const bad = (why: string): Refused => new Refused(`entry ${name}: ${why}`);
    if (!NAME.test(name)) throw bad('bad project name');
    if (!relativeDir(value)) throw bad('directory must be relative to the root, without ..');
    const full = path.join(root, value);
    let dir: string | null = null;
    try {
      if ((await stat(full)).isDirectory()) dir = await realpath(full);
    } catch {
      // Missing.
    }
    const entry = { name, full, dir: null as string | null };
    listed.push(entry);
    if (dir === null) {
      entryProblems.push({ name, why: 'missing' });
      continue;
    }
    const git = await entryGit(dir);
    if (git.top !== dir || git.common === null) {
      entryProblems.push({ name, why: 'not-repo' });
      continue;
    }
    entry.dir = dir;
    if (await exists(path.join(dir, '.seh'))) throw bad(`${value} has its own .seh/`);
    if (seen.has(dir)) throw bad(`${value} is listed twice`);
    seen.add(dir);
    found.push({ name, dir, common: git.common });
  }
  const entriesAt = async (parent: string | null): Promise<SehEntry[]> =>
    Promise.all(listed.map(async ({ name, full, dir }) => ({ name, dir: dir ?? full, taskDir: parent === null ? (dir ?? full) : await physical(path.join(parent, name)) })));
  if (setting === null) return { entries: await entriesAt(null), projects: found.map((p) => ({ ...p, taskDir: p.dir })), entryProblems, artifacts: false };
  const parent = await physical(path.join(root, setting.dir));
  const projects = await Promise.all(found.map(async (p) => ({ ...p, taskDir: await physical(path.join(parent, p.name)) })));
  for (const { name, dir } of found) {
    if (overlap(parent, dir) || projects.some((p) => overlap(p.taskDir, dir))) throw new Refused(`artifacts.dir: overlaps project ${name}`);
  }
  return { entries: await entriesAt(parent), projects, entryProblems, artifacts: true };
}

// `root`: a resolved seh directory.
export async function readRegistry(root: string): Promise<SehRegistry> {
  // Every way the file cannot be used ends here, with its reason.
  const refused = (problem: string): SehRegistry => ({ entries: [], projects: [], entryProblems: [], problem, artifacts: false });
  const read = await readJsonFile(path.join(root, REGISTRY));
  if (read.state !== 'ok') return refused(`${REGISTRY} ${read.state === 'missing' ? 'is missing.' : read.reason}`);
  try {
    return { ...(await parse(root, read.value)), problem: null };
  } catch (err) {
    if (err instanceof Refused) return refused(`${REGISTRY} ${err.message}`);
    return refused(`${REGISTRY} cannot be used: ${err instanceof Error ? err.message : String(err)}`);
  }
}

export interface SehPlace {
  // null: an ordinary project, where the other directories are one.
  sehDir: string | null;
  project: SehProject | null;
  taskDir: string | null;
  codeDir: string | null;
  commonDir: string | null;
}

// Which seh directory and project `directory` belongs to.
export async function locatePlace(directory: string): Promise<SehPlace> {
  let real: string;
  try {
    real = await realpath(directory);
  } catch {
    return { sehDir: null, project: null, taskDir: directory, codeDir: directory, commonDir: null };
  }
  const commonDir = await gitPath(real, '--git-common-dir');
  const ordinary: SehPlace = { sehDir: null, project: null, taskDir: real, codeDir: real, commonDir };
  const sehDir = await findSehDirectory(real);
  if (sehDir === null) return ordinary;
  const registry = await readRegistry(sehDir);
  const own = registry.projects.find((p) => p.common === commonDir);
  const project = own ?? registry.projects.find((p) => p.taskDir !== p.dir && within(real, p.taskDir)) ?? null;
  if (project === null) {
    // A repository below the seh directory that is not registered. A refused registry cannot say which are.
    const unregistered = registry.problem === null && commonDir !== null && commonDir !== (await gitPath(sehDir, '--git-common-dir'));
    return unregistered ? ordinary : { sehDir, project: null, taskDir: null, codeDir: null, commonDir };
  }
  const codeDir = own === undefined ? project.dir : ((await gitPath(real, '--show-toplevel')) ?? project.dir);
  return { sehDir, project, taskDir: project.taskDir === project.dir ? codeDir : project.taskDir, codeDir, commonDir };
}

// Where the scripts of the seh directory refuse a named project (`.seh/scripts/lib-project.sh`), for a shell in
// `directory` (114): the one project they answer for there, null for none, undefined for every one.
export async function confinedTo(sehDir: string, directory: string): Promise<string | null | undefined> {
  const place = await locatePlace(directory);
  return place.sehDir === sehDir ? place.project?.name : null;
}
