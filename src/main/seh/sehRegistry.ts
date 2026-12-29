import { realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import type { SehDirectoryErrorDto, SehDirectoryWhy } from '../../shared/sehTasks';
import { runGit } from '../changes/git';
import { exists, findSehDirectory, isObject, readJsonFile, REGISTRY } from './sehDirectory';

// The registry of a seh directory, read by the rules of `.seh/scripts/workspace.cjs` (110), and the one locator that
// says which seh directory and project a directory belongs to. No script of the project is run.

const NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

export interface SehProject {
  name: string;
  // The project's directory.
  dir: string;
  // The git common directory of its own repository; null for a project without git (123), and when git is missing.
  common: string | null;
  // Where its own config and docs are: `dir` without the `artifacts` key.
  taskDir: string;
}

// An entry whose directory seh refuses: seh refuses the whole registry, the app gives the other projects.
export interface SehEntryProblem {
  name: string;
  why: SehDirectoryWhy;
  // `outside`: the top directory of the repository around it. `unreadable`: git's reason, '' without one.
  detail: string;
}

// One entry of the registry as written, usable or not (111).
export interface SehEntry {
  name: string;
  // The configured directory of the project.
  dir: string;
  // Where its config and docs are.
  taskDir: string;
  // Whether it has a repository of its own (123). Every part of the app asks this: git in the directory would answer
  // for the repository around it. False also for an entry with a problem.
  git: boolean;
}

export interface SehRegistry {
  // Every entry, in registry order.
  entries: SehEntry[];
  projects: SehProject[];
  entryProblems: SehEntryProblem[];
  // Why the whole registry is refused; then there are no projects.
  problem: string | null;
  artifacts: boolean;
  // Whether the seh directory has a `.git`.
  rootRepo: boolean;
  // Git cannot be run and a registered directory has a `.git`, so seh refuses (123).
  gitMissing: boolean;
}

interface Answer {
  path: string | null;
  // The git program cannot be run.
  missing: boolean;
  // The first line of git's own message, without "fatal: ".
  reason: string;
}

async function askGit(directory: string, flag: '--show-toplevel' | '--git-common-dir'): Promise<Answer> {
  const res = await runGit(directory, ['rev-parse', flag]);
  if (!res.ok) return { path: null, missing: res.reason === 'missing', reason: res.reason === 'failed' ? res.stderr.split('\n')[0].replace(/^fatal: /, '') : '' };
  return { path: await realpath(path.resolve(directory, res.stdout.replace(/\n$/, ''))).catch(() => null), missing: false, reason: '' };
}

// `rev-parse <flag>` as a resolved path; null outside git.
export async function gitPath(directory: string, flag: '--show-toplevel' | '--git-common-dir'): Promise<string | null> {
  return (await askGit(directory, flag)).path;
}

interface EntryGit {
  mark: string;
  // Whether the directory itself holds a `.git`.
  dotGit: boolean;
  top: string | null;
  common: string | null;
  missing: boolean;
  reason: string;
}
const entries = new Map<string, EntryGit>();

// The git facts of an entry's directory, asked again only when a `.git` of it or of a directory above it changed: a
// repository may appear or go anywhere between the seh directory and the project (123).
async function entryGit(directory: string): Promise<EntryGit> {
  const marks: string[] = [];
  let dotGit = false;
  for (let at = directory; ; at = path.dirname(at)) {
    try {
      const st = await stat(path.join(at, '.git'));
      marks.push(`${at}:${st.mtimeMs}:${st.size}:${st.ino}`);
      if (at === directory) dotGit = true;
    } catch {
      // No `.git` here.
    }
    if (path.dirname(at) === at) break;
  }
  const mark = marks.join('|');
  const known = entries.get(directory);
  if (known?.mark === mark) return known;
  const top = await askGit(directory, '--show-toplevel');
  const common = await askGit(directory, '--git-common-dir');
  const read: EntryGit = { mark, dotGit, top: top.path, common: common.path, missing: top.missing, reason: top.reason || common.reason };
  // Only an answer is kept: a failure is asked again.
  const own = read.top === directory && read.common !== null;
  if (own || (!dotGit && read.top !== null && read.common !== null)) entries.set(directory, read);
  else entries.delete(directory);
  return read;
}

const relativeDir = (v: unknown): v is string => typeof v === 'string' && v !== '' && !path.isAbsolute(v) && !v.split(/[\\/]/).includes('..');

class Refused extends Error {}

// The `artifacts` value of the registry, or null without the key.
function artifactsSetting(data: Record<string, unknown>): { dir: string } | null {
  if (!Object.prototype.hasOwnProperty.call(data, 'artifacts')) return null;
  const value = data.artifacts;
  const bad = (field: string, why: string): Refused => new Refused(`${field}: ${why}`);
  if (!isObject(value)) throw bad('artifacts', 'must be an object');
  for (const key of Object.keys(value)) if (!['dir', 'commit', 'push'].includes(key)) throw bad(`artifacts.${key}`, 'unknown key');
  const dir = value.dir === undefined ? 'projects' : value.dir;
  // `commit` and `push` are the old place of `agents.artifactsGit`: seh ignores them.
  if (!relativeDir(dir)) throw bad('artifacts.dir', 'must be relative to the root, without ..');
  return { dir };
}

// Physical path of a directory that may not exist yet.
async function physical(directory: string): Promise<string> {
  if (await exists(directory)) return realpath(directory);
  return path.join(await physical(path.dirname(directory)), path.basename(directory));
}

export const within = (dir: string, parent: string): boolean => dir === parent || dir.startsWith(parent + path.sep);
const overlap = (a: string, b: string): boolean => within(a, b) || within(b, a);

async function parse(root: string, data: unknown): Promise<Omit<SehRegistry, 'problem' | 'rootRepo'>> {
  const map = isObject(data) ? data.projects : undefined;
  if (!isObject(data) || !isObject(map)) throw new Refused('lists no projects');
  // An empty list is read as no projects, without an error, although seh refuses it: there is nothing to show.
  if (Object.keys(map).length === 0) return { entries: [], projects: [], entryProblems: [], artifacts: Object.prototype.hasOwnProperty.call(data, 'artifacts'), gitMissing: false };
  const setting = artifactsSetting(data);
  const seen = new Set<string>();
  const found: Omit<SehProject, 'taskDir'>[] = [];
  const entryProblems: SehEntryProblem[] = [];
  const listed: { name: string; full: string; dir: string | null; git: boolean }[] = [];
  let gitMissing = false;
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
    const entry = { name, full, dir: null as string | null, git: false };
    listed.push(entry);
    if (dir === null) {
      entryProblems.push({ name, why: 'missing', detail: '' });
      continue;
    }
    if (dir === root) throw new Refused(`entry ${name} ("${value}") is the seh directory itself, which can't be a project`);
    const git = await entryGit(dir);
    // A missing git is never read as "no git": a directory with a `.git` stays one with git.
    const own = git.missing ? git.dotGit : git.top === dir && git.common !== null;
    if (git.missing && git.dotGit) gitMissing = true;
    // No repository is fine, also inside the seh directory's own one; inside any other, or with a `.git` git cannot use,
    // is not.
    if (!own && git.dotGit) {
      entryProblems.push({ name, why: 'unreadable', detail: git.reason });
      continue;
    }
    if (!own && git.top !== null && git.top !== root) {
      entryProblems.push({ name, why: 'outside', detail: git.top });
      continue;
    }
    entry.dir = dir;
    entry.git = own;
    if (await exists(path.join(dir, '.seh'))) throw bad(`${value} has its own .seh/`);
    if (seen.has(dir)) throw bad(`${value} is listed twice`);
    seen.add(dir);
    found.push({ name, dir, common: own ? git.common : null });
  }
  const entriesAt = async (parent: string | null): Promise<SehEntry[]> =>
    Promise.all(listed.map(async ({ name, full, dir, git }) => ({ name, git, dir: dir ?? full, taskDir: parent === null ? (dir ?? full) : await physical(path.join(parent, name)) })));
  if (setting === null) return { entries: await entriesAt(null), projects: found.map((p) => ({ ...p, taskDir: p.dir })), entryProblems, artifacts: false, gitMissing };
  const parent = await physical(path.join(root, setting.dir));
  const projects = await Promise.all(found.map(async (p) => ({ ...p, taskDir: await physical(path.join(parent, p.name)) })));
  for (const { name, dir } of found) {
    if (overlap(parent, dir) || projects.some((p) => overlap(p.taskDir, dir))) throw new Refused(`artifacts.dir: overlaps project ${name}`);
  }
  return { entries: await entriesAt(parent), projects, entryProblems, artifacts: true, gitMissing };
}

// `root`: a resolved seh directory.
export async function readRegistry(root: string): Promise<SehRegistry> {
  // Every way the file cannot be used ends here, with its reason.
  const rootRepo = await exists(path.join(root, '.git'));
  const refused = (problem: string): SehRegistry => ({ entries: [], projects: [], entryProblems: [], problem, artifacts: false, rootRepo, gitMissing: false });
  const read = await readJsonFile(path.join(root, REGISTRY));
  if (read.state !== 'ok') return refused(`${REGISTRY} ${read.state === 'missing' ? 'is missing.' : read.reason}`);
  try {
    return { ...(await parse(root, read.value)), rootRepo, problem: null };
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
  const own = commonDir === null ? undefined : registry.projects.find((p) => p.common === commonDir);
  const plain = own === undefined ? await plainProject(registry.projects, real) : undefined;
  if (plain !== undefined) {
    // No git of the repository around it is this project's (123).
    return { sehDir, project: plain, taskDir: plain.taskDir, codeDir: plain.dir, commonDir: null };
  }
  const project = own ?? registry.projects.find((p) => p.taskDir !== p.dir && within(real, p.taskDir)) ?? null;
  if (project === null) {
    // A repository below the seh directory that is not registered. A refused registry cannot say which are.
    const unregistered = registry.problem === null && commonDir !== null && commonDir !== (await gitPath(sehDir, '--git-common-dir'));
    return unregistered ? ordinary : { sehDir, project: null, taskDir: null, codeDir: null, commonDir };
  }
  const codeDir = own === undefined ? project.dir : ((await gitPath(real, '--show-toplevel')) ?? project.dir);
  return { sehDir, project, taskDir: project.taskDir === project.dir ? codeDir : project.taskDir, codeDir, commonDir };
}

// The project without a repository of its own that holds `directory` (resolved): the longest directory wins, and a
// repository inside the project answers for itself (`plainProject` of workspace.cjs).
async function plainProject(projects: readonly SehProject[], directory: string): Promise<SehProject | undefined> {
  const holding = projects.filter((p) => p.common === null && within(directory, p.dir));
  if (holding.length === 0) return undefined;
  const top = await gitPath(directory, '--show-toplevel');
  return holding.filter((p) => !(top !== null && within(top, p.dir))).sort((a, b) => b.dir.length - a.dir.length)[0];
}

// What is said about an entry's directory that cannot be used (123): paths from the seh directory, with a slash.
export function directoryError(sehDir: string, registry: SehRegistry, entry: SehEntry): SehDirectoryErrorDto | null {
  const problem = registry.entryProblems.find((p) => p.name === entry.name);
  if (problem === undefined) return null;
  const inside = (dir: string): string => `${path.relative(sehDir, dir) || '.'}/`;
  const detail = problem.why === 'outside' && within(problem.detail, sehDir) ? inside(problem.detail) : problem.detail;
  return { path: inside(entry.dir), why: problem.why, detail };
}

// A usable project without git.
export function lacksGit(registry: SehRegistry, entry: SehEntry): boolean {
  return !entry.git && !registry.entryProblems.some((p) => p.name === entry.name);
}

// Where the scripts of the seh directory refuse a named project (`.seh/scripts/lib-project.sh`), for a shell in
// `directory` (114): the one project they answer for there, null for none, undefined for every one.
export async function confinedTo(sehDir: string, directory: string): Promise<string | null | undefined> {
  const place = await locatePlace(directory);
  return place.sehDir === sehDir ? place.project?.name : null;
}
