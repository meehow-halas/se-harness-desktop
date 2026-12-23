import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import type { SehDocDto, SehDocKind, SehSnapshotDto, SehStatusDto, SehTaskDto, SehTrackerName } from '../../shared/sehTasks';
import { relativeUnder } from '../../shared/revealPath';
import { parseWorktreePorcelain } from '../../shared/worktrees';
import { runGit } from '../changes/gitChanges';

// Reads a seh project (099): the config, the task files and the task worktrees. Read-only; no `.seh` script runs.

const CONFIG = 'harness.config.json';
const LOCAL_CONFIG = 'harness.config.local.json';
const STEPS = ['todo', 'in progress', 'implemented', 'in review', 'done'] as const;
const TRACKER_STEP_KINDS = { spec: 'spec', prompt: 'prompt', log: 'log' } as const;

const FOLDERS: Record<SehDocKind, { dir: string; suffix: string }> = {
  spec: { dir: 'features', suffix: '.feature.md' },
  prompt: { dir: 'prompt', suffix: '.prompt.md' },
  log: { dir: 'feature-log', suffix: '.log.md' },
  tests: { dir: 'tests', suffix: '.test.md' },
};
const TASK_KINDS = ['spec', 'prompt', 'log'] as const;

// The only files a Tasks preview may read, relative to a project root.
export const DOC_PATH = /^docs\/(archive\/)?(features|prompt|feature-log|tests)\/[^/]+\.md$/;

type Json = Record<string, unknown>;

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const codeOf = (err: unknown): string => (isObject(err) ? str(err.code) : '');
const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err));

async function exists(file: string): Promise<boolean> {
  try {
    await stat(file);
    return true;
  } catch {
    return false;
  }
}

export interface SehLocation {
  // The view's directory, resolved.
  dir: string;
  // The directories searched for the config, the view's directory first, up to the git repository root.
  chain: string[];
  // The directory that holds the config; null when the view is not in a seh project.
  root: string | null;
}

// The nearest config from `directory` up to its git repository root; outside git only the directory itself counts.
export async function locateSeh(directory: string): Promise<SehLocation> {
  let dir: string;
  try {
    dir = await realpath(directory);
  } catch {
    return { dir: directory, chain: [directory], root: null };
  }
  const chain: string[] = [];
  let inGit = false;
  for (let at = dir; ; at = path.dirname(at)) {
    chain.push(at);
    if (await exists(path.join(at, '.git'))) {
      inGit = true;
      break;
    }
    if (path.dirname(at) === at) break;
  }
  const searched = inGit ? chain : [dir];
  for (const at of searched) {
    if (await exists(path.join(at, CONFIG))) return { dir, chain: searched, root: at };
  }
  return { dir, chain: searched, root: null };
}

export interface SehWorktree {
  // The task basename (the worktree folder).
  name: string;
  branch: string;
  // The project root inside the worktree.
  root: string;
}

export interface SehRepo {
  commonDir: string | null;
  worktrees: SehWorktree[];
}

// The seh task worktrees of the repository that holds `root`: those under `<git common dir>/seh-worktrees/`.
export async function readSehRepo(root: string): Promise<SehRepo> {
  const rev = await runGit(root, ['rev-parse', '--path-format=absolute', '--show-toplevel', '--git-common-dir']);
  if (!rev.ok) return { commonDir: null, worktrees: [] };
  const [top, common] = rev.stdout.split('\n');
  const commonDir = await realpath(common);
  const inside = path.relative(await realpath(top), root);
  const list = await runGit(root, ['worktree', 'list', '--porcelain']);
  if (!list.ok) return { commonDir, worktrees: [] };
  const worktrees: SehWorktree[] = [];
  for (const record of parseWorktreePorcelain(list.stdout)) {
    let real: string;
    try {
      real = await realpath(record.path);
    } catch {
      continue;
    }
    if (path.dirname(real) !== path.join(commonDir, 'seh-worktrees')) continue;
    const name = path.basename(real);
    worktrees.push({ name, branch: record.branch ?? name, root: path.join(real, inside) });
  }
  return { commonDir, worktrees };
}

// Objects merge deeply; anything else, arrays included, replaces (the rule of `.seh/scripts/config`).
function merge(base: unknown, over: unknown): unknown {
  if (!isObject(base) || !isObject(over)) return over;
  const out: Json = { ...base };
  for (const [name, value] of Object.entries(over)) out[name] = name in base ? merge(base[name], value) : value;
  return out;
}

interface SehConfig {
  groups: string[];
  prefix: string;
  designer: boolean;
  tracker: { name: SehTrackerName; write: Json; key: RegExp; url(key: string): string | null } | null;
}

function trackerOf(value: unknown): SehConfig['tracker'] {
  if (!isObject(value)) return null;
  const write = isObject(value.write) ? value.write : {};
  const slashless = (v: unknown): string => str(v).replace(/\/+$/, '');
  if (value.kind === 'ado') {
    const org = slashless(value.organizationUrl);
    const project = str(value.project);
    return {
      name: 'Azure DevOps',
      write,
      key: /^\d+$/,
      url: (key) => (/^https?:\/\//.test(org) && project !== '' ? `${org}/${encodeURIComponent(project)}/_workitems/edit/${encodeURIComponent(key)}` : null),
    };
  }
  const base = slashless(value.url);
  return {
    name: 'Jira',
    write,
    key: /^[A-Z][A-Z0-9_]*-\d+$/,
    url: (key) => (/^https?:\/\//.test(base) ? `${base}/browse/${encodeURIComponent(key)}` : null),
  };
}

async function readConfig(root: string): Promise<SehConfig> {
  const read = async (name: string): Promise<unknown> => {
    try {
      return JSON.parse(await readFile(path.join(root, name), 'utf8')) as unknown;
    } catch (err) {
      if (name === LOCAL_CONFIG && codeOf(err) === 'ENOENT') return {};
      throw new Error(err instanceof SyntaxError ? `${name} is not valid JSON.` : messageOf(err));
    }
  };
  const merged = merge(await read(CONFIG), await read(LOCAL_CONFIG));
  const agents = isObject(merged) && isObject(merged.agents) ? merged.agents : {};
  const statuses = isObject(agents.statuses) ? agents.statuses : {};
  const seh = isObject(merged) && isObject(merged.seh) ? merged.seh : {};
  return {
    groups: STEPS.map((step) => str(statuses[step])),
    prefix: str(seh.generatedPrefix),
    designer: isObject(agents.designer) && agents.designer.enabled === true,
    tracker: trackerOf(agents.tracker),
  };
}

const FRONTMATTER = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---/;

export function frontmatter(text: string, key: string): string {
  const block = FRONTMATTER.exec(text);
  const line = block && new RegExp(`^${key}:[ \\t]*(.*)$`, 'm').exec(block[1]);
  if (!line) return '';
  const raw = line[1].trim();
  const single = /^'((?:[^']|'')*)'/.exec(raw);
  if (single) return single[1].replace(/''/g, "'");
  const double = /^"((?:[^"\\]|\\.)*)"/.exec(raw);
  if (double) return double[1].replace(/\\(["\\])/g, '$1');
  return raw.replace(/(^|\s+)#.*$/, '');
}

// A list value of the frontmatter: `[a, b]`, also over several lines, or `- a` lines.
export function frontmatterList(text: string, key: string): string[] {
  const block = FRONTMATTER.exec(text);
  const value = block && new RegExp(`^${key}:((?:.*)(?:\\r?\\n(?![A-Za-z_][\\w-]*:).*)*)`, 'm').exec(block[1]);
  if (!value) return [];
  return value[1]
    .split(/\r?\n/)
    .map((line) => line.replace(/(^|\s+)#.*$/, '').replace(/^\s*-\s+/, ''))
    .join(',')
    .split(/[[\],]/)
    .map((entry) => entry.trim().replace(/^(["'])(.*)\1$/, '$2'))
    // An indented mapping under the key is not a list entry.
    .filter((entry) => entry !== '' && !/^[\w-]+:(\s|$)/.test(entry));
}

const UX_SECTION = /^#{1,6}[ \t]+UX\/UI decisions[ \t]*#*[ \t]*\r?$/im;

const hasBody = (text: string): boolean => text.replace(FRONTMATTER, '').trim() !== '';

interface TaskFile {
  file: string;
  archived: boolean;
}
type Files = Record<SehDocKind, Map<string, TaskFile>>;

// The task files of one project root. An active file wins over its archived copy.
async function readFiles(root: string, errors: { path: string; reason: string }[] | null): Promise<{ files: Files; readable: number }> {
  const files: Files = { spec: new Map(), prompt: new Map(), log: new Map(), tests: new Map() };
  let readable = 0;
  for (const archived of [false, true]) {
    for (const kind of Object.keys(FOLDERS) as SehDocKind[]) {
      if (archived && kind === 'tests') continue;
      const { dir, suffix } = FOLDERS[kind];
      const folder = path.join(root, 'docs', archived ? 'archive' : '', dir);
      let names: string[] = [];
      try {
        names = (await readdir(folder, { withFileTypes: true })).filter((e) => e.isFile()).map((e) => e.name);
        if (!archived && kind !== 'tests') readable += 1;
      } catch (err) {
        // A missing folder counts as empty, not unreadable.
        if (codeOf(err) === 'ENOENT') {
          if (!archived && kind !== 'tests') readable += 1;
        } else errors?.push({ path: folder, reason: messageOf(err) });
      }
      for (const name of names) {
        if (!name.endsWith(suffix) || name.length === suffix.length) continue;
        const task = name.slice(0, -suffix.length);
        if (!files[kind].has(task)) files[kind].set(task, { file: path.join(folder, name), archived });
      }
    }
  }
  return { files, readable };
}

// A task is named by its basename or by the key of its tracker item.
export function isTaskKey(task: SehTaskDto, name: string): boolean {
  return task.key === name || task.tracker?.key === name;
}

// A dependency blocks only when its status is readable: unknown entries and statuses kept elsewhere do not.
function isUnmet(dependency: SehTaskDto | undefined): boolean {
  if (dependency === undefined || dependency.archived) return false;
  const { status } = dependency;
  return status.kind === 'unknown' || (status.kind === 'group' && status.group !== STEPS.length - 1);
}

export async function readSehSnapshot(directory: string): Promise<SehSnapshotDto> {
  const location = await locateSeh(directory);
  const root = location.root;
  if (root === null) return { state: 'none' };

  let config: SehConfig | null = null;
  let configError: string | null = null;
  try {
    config = await readConfig(root);
  } catch (err) {
    configError = messageOf(err);
  }

  const folderErrors: { path: string; reason: string }[] = [];
  const own = await readFiles(root, folderErrors);
  const repo = await readSehRepo(root);
  const trees = new Map<string, { worktree: SehWorktree; files: Files }>();
  for (const worktree of repo.worktrees) {
    const { files } = await readFiles(worktree.root, null);
    if (TASK_KINDS.some((kind) => files[kind].has(worktree.name))) trees.set(worktree.name, { worktree, files });
  }

  const names = new Set<string>(trees.keys());
  for (const kind of TASK_KINDS) for (const name of own.files[kind].keys()) names.add(name);

  // A path under the view's directory is shown relative to it, so it reads the same as in the Files tab.
  const docOf = (file: TaskFile | undefined, state: 'missing' | 'tracker'): SehDocDto => {
    if (file === undefined) return { state, path: null, absolutePath: null };
    const relative = relativeUnder(location.dir, file.file);
    return {
      state: 'file',
      path: relative ?? file.file,
      absolutePath: relative === null ? file.file : path.join(directory, relative),
    };
  };

  const tasks: SehTaskDto[] = [];
  const depends = new Map<SehTaskDto, string[]>();
  for (const key of names) {
    const tree = trees.get(key);
    const files = tree?.files ?? own.files;
    const present = TASK_KINDS.map((kind) => files[kind].get(key)).filter((f): f is TaskFile => f !== undefined);
    const specFile = files.spec.get(key);
    let spec: string | null = null;
    let specUnreadable = false;
    if (specFile !== undefined) {
      try {
        spec = await readFile(specFile.file, 'utf8');
      } catch {
        specUnreadable = true;
      }
    }

    const tracker = config?.tracker ?? null;
    const held = spec === null ? '' : frontmatter(spec, 'tracker');
    const itemKey = tracker === null ? null : held || (tracker.key.test(key) ? key : null);
    const kept = (part: string): boolean => itemKey !== null && tracker?.write[part] === true;

    const raw = spec === null ? '' : frontmatter(spec, 'status');
    let status: SehStatusDto;
    const group = config === null || raw === '' ? -1 : config.groups.indexOf(raw);
    if (specUnreadable) status = { kind: 'unreadable' };
    else if (group >= 0) status = { kind: 'group', group, raw };
    else if (raw !== '') status = { kind: 'unknown', raw };
    else status = kept('status') ? { kind: 'tracker' } : { kind: 'none' };

    const docs = {} as Record<SehDocKind, SehDocDto>;
    for (const kind of TASK_KINDS) {
      let file = files[kind].get(key);
      const inTracker = kept(TRACKER_STEP_KINDS[kind]);
      // A bound task whose spec is in the tracker keeps a frontmatter-only stub.
      if (kind === 'spec' && inTracker && spec !== null && !hasBody(spec)) file = undefined;
      docs[kind] = docOf(file, inTracker ? 'tracker' : 'missing');
    }
    docs.tests = docOf(files.tests.get(key) ?? (itemKey === null ? undefined : files.tests.get(itemKey)), 'missing');

    const task: SehTaskDto = {
      key,
      title: (spec === null ? '' : frontmatter(spec, 'title')) || null,
      status,
      archived: present.every((f) => f.archived),
      worktree: tree ? { branch: tree.worktree.branch } : null,
      tracker: itemKey === null || tracker === null ? null : { key: itemKey, name: tracker.name, url: tracker.url(itemKey) },
      docs,
      // A spec kept in the tracker is not readable here, so it blocks nothing.
      needsDesign: docs.spec.state === 'file' && spec !== null && config?.designer === true && frontmatter(spec, 'ui') === 'true' && !UX_SECTION.test(spec),
      unmetDepends: [],
    };
    tasks.push(task);
    if (spec !== null) depends.set(task, frontmatterList(spec, 'depends'));
  }
  for (const [task, entries] of depends) task.unmetDepends = entries.filter((entry) => isUnmet(tasks.find((t) => isTaskKey(t, entry))));
  tasks.sort((a, b) => b.key.localeCompare(a.key, 'en', { numeric: true }));

  return { state: 'ok', root, prefix: config?.prefix ?? '', groups: config?.groups ?? [], tasks, configError, folderErrors, unreadable: own.readable === 0 };
}
