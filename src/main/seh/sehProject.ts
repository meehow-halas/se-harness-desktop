import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import type { SehDocDto, SehDocKind, SehPlain, SehSnapshotDto, SehStatusDto, SehTaskDates, SehTaskDto, SehTaskTrackerDto, SehTrackerName, SehTrackerReadDto } from '../../shared/sehTasks';
import { relativeUnder } from '../../shared/revealPath';
import { FRONTMATTER, frontmatterList, isTaskKey } from '../../shared/frontMatter';
import { parseWorktreePorcelain } from '../../shared/worktrees';
import { runGit } from '../changes/gitChanges';
import { configValues, merge, STEPS, str, type SehConfig, type SehTrackerConfig } from './sehConfigValues';
import { readProjectConfig } from './sehComposed';
import { isObject, isSehDirectory } from './sehDirectory';
import { logDates, openChanges } from './sehLog';
import { locatePlace } from './sehRegistry';
import { sehSkew } from './sehVersion';

// Reads a seh project (099): the config, the task files and the task worktrees. Read-only; no `.seh` script runs here.
// What the tracker holds (101) comes from the given source.

const CONFIG = 'harness.config.json';
const LOCAL_CONFIG = 'harness.config.local.json';
// The steps of a built task, where a change may be open (107): `implemented` and `in review`.
const BUILT_STEPS: readonly number[] = [STEPS.indexOf('implemented'), STEPS.indexOf('in review')];
// A task back in progress keeps its open change (130), but only when its log shows that it was built.
const IN_PROGRESS = STEPS.indexOf('in progress');
const TRACKER_STEP_KINDS = { spec: 'spec', prompt: 'prompt', log: 'log' } as const;

const FOLDERS: Record<SehDocKind, { dir: string; suffix: string }> = {
  spec: { dir: 'features', suffix: '.feature.md' },
  prompt: { dir: 'prompt', suffix: '.prompt.md' },
  log: { dir: 'feature-log', suffix: '.log.md' },
  tests: { dir: 'tests', suffix: '.test.md' },
};
export const TASK_KINDS = ['spec', 'prompt', 'log'] as const;

// The only files a Tasks preview may read, relative to a project root.
export const DOC_PATH = /^docs\/(archive\/)?(features|prompt|feature-log|tests)\/[^/]+\.md$/;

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

async function isDirectory(file: string): Promise<boolean> {
  try {
    return (await stat(file)).isDirectory();
  } catch {
    return false;
  }
}

async function hasSpec(directory: string): Promise<boolean> {
  const { dir, suffix } = FOLDERS.spec;
  try {
    const entries = await readdir(path.join(directory, 'docs', dir), { withFileTypes: true });
    return entries.some((e) => e.isFile() && e.name.endsWith(suffix) && e.name.length > suffix.length);
  } catch {
    return false;
  }
}

// A file of a `docs/backlog/` folder that is listed (115).
export function isItemName(name: string): boolean {
  return name.endsWith('.md') && name.length > '.md'.length && name !== 'README.md';
}

async function hasItem(directory: string): Promise<boolean> {
  try {
    const entries = await readdir(path.join(directory, 'docs', 'backlog'), { withFileTypes: true });
    return entries.some((e) => e.isFile() && isItemName(e.name));
  } catch {
    return false;
  }
}

export interface SehLocation {
  // The view's directory, resolved.
  dir: string;
  // The directories searched for the config, the view's directory first, up to the git repository root.
  chain: string[];
  // The directory that holds the config, or with none the specs (109), or with none the parked items (115); else null.
  root: string | null;
}

// The nearest config from `directory` up to its git repository root, else the nearest directory with a spec (109), else
// with a parked item (115); outside git only the directory itself counts.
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
  for (const at of searched) {
    if (await hasSpec(at)) return { dir, chain: searched, root: at };
  }
  for (const at of searched) {
    if (await hasItem(at)) return { dir, chain: searched, root: at };
  }
  return { dir, chain: searched, root: null };
}

export interface SehWorktree {
  // The task basename (the worktree folder).
  name: string;
  branch: string;
  // The project root inside the worktree.
  root: string;
  // The worktree's own top directory.
  top: string;
}

export interface SehRepo {
  commonDir: string | null;
  worktrees: SehWorktree[];
  // The project root at the same place in the repository's main checkout; null when `root` is that one.
  main: string | null;
}

// The seh task worktrees of the repository that holds `root`: those under `<git common dir>/seh-worktrees/`.
// The git facts of `root`: the repository's listing, and the same place as `root` in its main checkout.
async function readPlaces(root: string): Promise<{ commonDir: string | null; records: ReturnType<typeof parseWorktreePorcelain>; main: string | null; inside: string }> {
  const rev = await runGit(root, ['rev-parse', '--path-format=absolute', '--show-toplevel', '--git-common-dir']);
  if (!rev.ok) return { commonDir: null, records: [], main: null, inside: '' };
  const [top, common] = rev.stdout.split('\n');
  // A seh directory's own repository is asked for nothing: no worktrees, no main checkout (110).
  if (await isSehDirectory(await realpath(top))) return { commonDir: null, records: [], main: null, inside: '' };
  const commonDir = await realpath(common);
  const inside = path.relative(await realpath(top), root);
  const list = await runGit(root, ['worktree', 'list', '--porcelain']);
  if (!list.ok) return { commonDir, records: [], main: null, inside };
  const records = parseWorktreePorcelain(list.stdout);
  const mainTop = records.length === 0 ? null : await realpath(records[0].path).catch(() => null);
  return { commonDir, records, main: mainTop === null ? null : path.join(mainTop, inside), inside };
}

export async function readSehRepo(root: string): Promise<SehRepo> {
  const { commonDir, records, main, inside } = await readPlaces(root);
  if (commonDir === null) return { commonDir: null, worktrees: [], main: null };
  const worktrees: SehWorktree[] = [];
  for (const record of records) {
    let real: string;
    try {
      real = await realpath(record.path);
    } catch {
      continue;
    }
    if (path.dirname(real) !== path.join(commonDir, 'seh-worktrees')) continue;
    const name = path.basename(real);
    worktrees.push({ name, branch: record.branch ?? name, root: path.join(real, inside), top: real });
  }
  return { commonDir, worktrees, main: main === root ? null : main };
}

// The directory whose `.seh/` counts for the project at `root`: its own, else in a linked worktree the main checkout's.
export async function sehHome(root: string, main: string | null): Promise<string | null> {
  if (await isDirectory(path.join(root, '.seh'))) return root;
  return main !== null && (await isDirectory(path.join(main, '.seh'))) ? main : null;
}

// Whether the project is one without seh (109): `.seh/` or the config is missing.
export async function isPlain(location: SehLocation): Promise<boolean> {
  const { root } = location;
  if (root === null) return false;
  if (!(await exists(path.join(root, CONFIG)))) return true;
  return (await sehHome(root, null)) === null && (await sehHome(root, (await readPlaces(root)).main)) === null;
}

// The setup command, when a prefix for it is known.
export async function setupCommand(prefix: string, home: string | null): Promise<string | null> {
  let known = prefix;
  if (known === '' && home !== null) known = (await readFile(path.join(home, '.seh', 'PREFIX'), 'utf8').catch(() => '')).trim();
  return /^[A-Za-z0-9_.:-]+$/.test(known) ? `/${known}setit` : null;
}

export async function readSehConfig(root: string): Promise<SehConfig> {
  const read = async (name: string): Promise<unknown> => {
    try {
      return JSON.parse(await readFile(path.join(root, name), 'utf8')) as unknown;
    } catch (err) {
      if (name === LOCAL_CONFIG && codeOf(err) === 'ENOENT') return {};
      throw new Error(err instanceof SyntaxError ? `${name} is not valid JSON.` : messageOf(err));
    }
  };
  return configValues(merge(await read(CONFIG), await read(LOCAL_CONFIG)));
}

// The configured base branch of the seh project a directory belongs to (104); null without a project, a readable config
// or a value.
export async function readBaseBranch(directory: string): Promise<string | null> {
  // A registered project of a seh directory has its composed config (110).
  const { sehDir, project, codeDir } = await locatePlace(directory);
  if (sehDir !== null && project !== null) {
    try {
      return (await readProjectConfig(sehDir, project, codeDir ?? project.dir)).config.baseBranch || null;
    } catch {
      return null;
    }
  }
  const { root } = await locateSeh(directory);
  // The shared config of a seh directory is no project's: it gives no base branch.
  if (root === null || (await isSehDirectory(root))) return null;
  try {
    return (await readSehConfig(root)).baseBranch || null;
  } catch {
    return null;
  }
}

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

const UX_SECTION = /^#{1,6}[ \t]+UX\/UI decisions[ \t]*#*[ \t]*\r?$/im;

const hasBody = (text: string): boolean => text.replace(FRONTMATTER, '').trim() !== '';

export interface TaskFile {
  file: string;
  archived: boolean;
}
export type Files = Record<SehDocKind, Map<string, TaskFile>>;

// The task files of one project root. An active file wins over its archived copy.
export async function readFiles(root: string, errors: { path: string; reason: string }[] | null): Promise<{ files: Files; readable: number }> {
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

export type DependencyState = 'done' | 'unmet' | 'unread';

// A done dependency of a task in a seh directory (112): its project and basename.
export interface MetDependency {
  name: string;
  project: string;
  key: string;
}

// How the tasks of a registered project name and read their dependencies (112).
export interface Qualify {
  project: string;
  // A task of another project; `key`: its basename when found. `remote`: its status is the tracker's (114).
  other(project: string, key: string): Promise<{ state: DependencyState; key: string; remote?: { key: string; allowed: boolean; tracker: SehTrackerName } }>;
}

// A dependency in the project that is judged: `trackerKey` when its status is the tracker's.
export type Judge = (local: string) => { state: DependencyState; basename: string; trackerKey: string | null };

// A dependency blocks only when its status is readable: unknown entries and statuses kept elsewhere do not.
export function localState(dependency: SehTaskDto | undefined): DependencyState {
  if (dependency === undefined) return 'unread';
  if (dependency.archived) return 'done';
  const { status } = dependency;
  if (status.kind === 'group') return status.group === STEPS.length - 1 ? 'done' : 'unmet';
  return status.kind === 'unknown' ? 'unmet' : 'unread';
}

// What the app holds of a tracker item (101). Kept in memory by its owner.
export interface TrackerSource {
  // The keys opened by key in this seh directory.
  keys: string[];
  read(key: string): SehTrackerReadDto;
  item(key: string): SehTrackerReadDto;
  // Whether reading is allowed; absent where nothing is read.
  allowed?: boolean;
}

export const NOT_READ: SehTrackerReadDto = { reading: false, readAt: null, failure: null, content: null };
export const NO_SOURCE: TrackerSource = { keys: [], read: () => NOT_READ, item: () => NOT_READ };

// The newer of the two reads of an item.
export function latest(tracker: Pick<SehTaskTrackerDto, 'read' | 'item'>): SehTrackerReadDto['content'] {
  const { read, item } = tracker;
  return (item.readAt ?? '') > (read.readAt ?? '') ? (item.content ?? read.content) : (read.content ?? item.content);
}

// A task's log file: its text, or unreadable; undefined without one.
type LogFile = { text: string | null } | undefined;

async function readLog(file: TaskFile | undefined): Promise<LogFile> {
  if (file === undefined) return undefined;
  try {
    return { text: await readFile(file.file, 'utf8') };
  } catch (err) {
    return codeOf(err) === 'ENOENT' ? undefined : { text: null };
  }
}

const noDates = (): SehTaskDates => ({ created: null, modified: null, finished: null });

function datesOf(log: LogFile, status: SehStatusDto, archived: boolean): SehTaskDates {
  if (log === undefined || log.text === null) return noDates();
  const dates = logDates(log.text);
  const done = archived || (status.kind === 'group' && status.group === STEPS.length - 1);
  return done ? dates : { ...dates, finished: null };
}

// Whether a change is open (107). The log counts only for a built task that offers actions by its status.
function readChanges(task: SehTaskDto, log: LogFile): Pick<SehTaskDto, 'changes' | 'logUnread'> {
  const none = { changes: [], logUnread: null };
  const { status, tracker, docs } = task;
  if (task.archived || status.kind !== 'group' || (!BUILT_STEPS.includes(status.group) && status.group !== IN_PROGRESS) || docs.spec.state === 'missing') return none;
  const rebuilding = status.group === IN_PROGRESS;
  // An item without a spec yet offers only "Run it", change or not (101).
  if (docs.spec.state === 'tracker' && (tracker?.read.content?.spec ?? tracker?.item.content?.spec) === '') return none;
  if (tracker?.writes.log) {
    const text = tracker.read.content?.log ?? tracker.item.content?.log ?? null;
    if (text !== null) return { changes: openChanges(text, rebuilding), logUnread: null };
    return { changes: [], logUnread: tracker.read.reading || tracker.item.reading ? null : 'tracker' };
  }
  if (log === undefined) return none;
  return log.text === null ? { changes: [], logUnread: 'file' } : { changes: openChanges(log.text, rebuilding), logUnread: null };
}

// `idle`: nothing is read from the tracker, only the keys opened by key are wanted (109).
export type TrackerSourceOf = (root: string, config: SehTrackerConfig, idle: boolean) => Promise<TrackerSource>;

// The status of a task by its spec's `status:` line.
export function specStatus(spec: string | null, config: SehConfig | null): { raw: string; group: number } {
  const raw = spec === null ? '' : frontmatter(spec, 'status');
  return { raw, group: config === null || raw === '' ? -1 : config.groups.indexOf(raw) };
}

// Whether an archived task is finished (111), decided once for the list, the palette and the counts. Where the files are
// apart from the repository (`artifacts`), one with a readable status other than `done` is not.
export function isArchivedDone(allArchived: boolean, apart: boolean, status: { raw: string; group: number }): boolean {
  return allArchived && !(apart && status.raw !== '' && status.group !== STEPS.length - 1);
}

export interface TaskPlace {
  // The view's directory, as given and resolved: paths under it are shown relative to it.
  directory: string;
  viewDir: string;
  // The directory of the task files.
  root: string;
  config: SehConfig | null;
  worktrees: readonly SehWorktree[];
  // The task files are apart from the repository: a worktree holds none and only marks its task (111).
  apart: boolean;
  // Without seh (109).
  plain: boolean;
  source: TrackerSource;
  // A seh directory (112).
  qualify?: Qualify;
}

// The tasks of one project.
export async function readTasks(
  place: TaskPlace,
): Promise<{ tasks: SehTaskDto[]; folderErrors: { path: string; reason: string }[]; unreadable: boolean; met: Map<SehTaskDto, MetDependency[]>; judge: Judge }> {
  const { directory, viewDir, root, config, apart, plain, source, qualify } = place;
  const met = new Map<SehTaskDto, MetDependency[]>();
  const folderErrors: { path: string; reason: string }[] = [];
  const own = await readFiles(root, folderErrors);
  const trees = new Map<string, { worktree: SehWorktree; files: Files | null }>();
  for (const worktree of place.worktrees) {
    if (apart) {
      trees.set(worktree.name, { worktree, files: null });
      continue;
    }
    const { files } = await readFiles(worktree.root, null);
    if (TASK_KINDS.some((kind) => files[kind].has(worktree.name))) trees.set(worktree.name, { worktree, files });
  }

  const names = new Set<string>(apart ? [] : trees.keys());
  for (const kind of TASK_KINDS) for (const name of own.files[kind].keys()) names.add(name);

  // A path under the view's directory is shown relative to it, so it reads the same as in the Files tab.
  const docOf = (file: TaskFile | undefined, state: 'missing' | 'tracker'): SehDocDto => {
    if (file === undefined) return { state, path: null, absolutePath: null };
    const relative = relativeUnder(viewDir, file.file);
    return {
      state: 'file',
      path: relative ?? file.file,
      absolutePath: relative === null ? file.file : path.join(directory, relative),
    };
  };

  const tracker = config?.tracker ?? null;
  const trackerDto = (key: string): SehTaskTrackerDto | null =>
    tracker === null ? null : { key, name: tracker.name, url: tracker.url(key), writes: tracker.writes, read: source.read(key), item: source.item(key) };
  const trackerStatus = (item: SehTaskTrackerDto): SehStatusDto => {
    const raw = latest(item)?.status ?? '';
    if (raw === '') return { kind: 'tracker', reading: item.read.reading || item.item.reading };
    // Two steps with one name: the earlier step.
    const group = tracker?.statuses.indexOf(raw) ?? -1;
    return group >= 0 ? { kind: 'group', group, raw } : { kind: 'unknown', raw, tracker: true };
  };
  // A task whose status is the tracker's, for `depends`.
  const heldThere = new Set<SehTaskDto>();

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

    const held = spec === null ? '' : frontmatter(spec, 'tracker');
    // A key that does not have the tracker's form names no item: nothing is read for it.
    const itemKey = tracker === null ? null : held ? (tracker.key.test(held) ? held : null) : tracker.key.test(key) ? key : null;
    const item = itemKey === null ? null : trackerDto(itemKey);
    const kept = (part: keyof SehTaskTrackerDto['writes']): boolean => item !== null && item.writes[part];

    const { raw, group } = specStatus(spec, config);
    let status: SehStatusDto;
    if (specUnreadable) status = { kind: 'unreadable' };
    else if (group >= 0) status = { kind: 'group', group, raw };
    else if (raw !== '') status = { kind: 'unknown', raw };
    else status = item !== null && kept('status') ? trackerStatus(item) : { kind: 'none' };

    const docs = {} as Record<SehDocKind, SehDocDto>;
    for (const kind of TASK_KINDS) {
      let file = files[kind].get(key);
      const inTracker = kept(TRACKER_STEP_KINDS[kind]);
      // A bound task whose spec is in the tracker keeps a frontmatter-only stub.
      if (kind === 'spec' && inTracker && spec !== null && !hasBody(spec)) file = undefined;
      docs[kind] = docOf(file, inTracker ? 'tracker' : 'missing');
    }
    docs.tests = docOf(files.tests.get(key) ?? (itemKey === null ? undefined : files.tests.get(itemKey)), 'missing');

    // A spec kept in the tracker is its text there once read; the local stub keeps `ui` and `depends`.
    const remote = docs.spec.state === 'tracker' ? (item === null ? '' : (latest(item)?.spec ?? '')) : '';
    const text = docs.spec.state === 'file' ? (spec ?? '') : remote;
    const ui = [spec ?? '', remote].some((s) => frontmatter(s, 'ui') === 'true');
    const task: SehTaskDto = {
      key,
      title: (spec === null ? '' : frontmatter(spec, 'title')) || (item === null ? '' : (latest(item)?.summary ?? '')) || null,
      status,
      archived: isArchivedDone(present.every((f) => f.archived), apart, { raw, group }),
      worktree: tree ? { branch: tree.worktree.branch, ...(plain ? { dir: tree.worktree.root, checkout: tree.worktree.top } : {}) } : null,
      tracker: item,
      byKey: false,
      docs,
      dates: noDates(),
      needsDesign: text !== '' && config?.designer === true && ui && !UX_SECTION.test(text),
      unmetDepends: [],
      unreadDepends: [],
      trackerDepends: [],
      changes: [],
      logUnread: null,
    };
    if (docs.spec.state === 'tracker') {
      // The block as the renderer reads it: from the first `---`, without a byte order mark.
      const stub = FRONTMATTER.exec(spec ?? '')?.[0].replace(/^\uFEFF/, '');
      if (stub !== undefined && ['depends', 'relates'].some((list) => frontmatterList(stub, list).length > 0)) task.stub = stub;
    }
    const log = await readLog(files.log.get(key));
    task.dates = datesOf(log, task.status, task.archived);
    Object.assign(task, readChanges(task, log));
    tasks.push(task);
    if (raw === '' && kept('status')) heldThere.add(task);
    depends.set(task, [...new Set([...frontmatterList(spec ?? '', 'depends'), ...frontmatterList(remote, 'depends')])]);
  }
  // Keys opened by key: one entry each, unless a local task holds the key.
  for (const key of source.keys) {
    if (tracker === null || !tracker.key.test(key) || tasks.some((t) => isTaskKey(t, key))) continue;
    const item = trackerDto(key) as SehTaskTrackerDto;
    const content = latest(item);
    const spec = (item.writes.spec ? item.read.content?.spec : null) ?? item.item.content?.spec ?? '';
    const none: SehDocDto = { state: 'tracker', path: null, absolutePath: null };
    const task: SehTaskDto = {
      key,
      title: content?.summary || null,
      status: trackerStatus(item),
      archived: false,
      worktree: null,
      tracker: item,
      byKey: true,
      docs: { spec: none, prompt: none, log: none, tests: { state: 'missing', path: null, absolutePath: null } },
      dates: noDates(),
      needsDesign: config?.designer === true && frontmatter(spec, 'ui') === 'true' && !UX_SECTION.test(spec),
      unmetDepends: [],
      unreadDepends: [],
      trackerDepends: [],
      changes: [],
      logUnread: null,
    };
    Object.assign(task, readChanges(task, undefined));
    tasks.push(task);
    heldThere.add(task);
    depends.set(task, frontmatterList(spec, 'depends'));
  }
  const judge: Judge = (local) => {
    const found = tasks.find((t) => isTaskKey(t, local));
    const trackerKey = found === undefined ? (tracker?.key.test(local) ? local : null) : heldThere.has(found) && !found.archived ? (found.tracker?.key ?? null) : null;
    let state = localState(found);
    if (trackerKey !== null) {
      const status = source.read(trackerKey).content?.status ?? '';
      state = status === '' || !tracker?.blocker ? 'unread' : status === tracker.blocker ? 'done' : 'unmet';
    }
    return { state, basename: found?.key ?? local, trackerKey };
  };
  for (const [task, entries] of depends) {
    for (const entry of entries) {
      // In a seh directory `<project>/<key>` is split at the first `/`; an entry without a project is in the task's own.
      const slash = qualify === undefined ? -1 : entry.indexOf('/');
      // '' outside a seh directory, where it is not used.
      const project = slash < 0 ? (qualify?.project ?? '') : entry.slice(0, slash);
      const local = slash < 0 ? entry : entry.slice(slash + 1);
      const name = qualify === undefined ? entry : `${project}/${local}`;
      let state: DependencyState;
      let basename: string;
      if (qualify !== undefined && project !== qualify.project) {
        const other = await qualify.other(project, local);
        ({ state, key: basename } = other);
        if (other.remote !== undefined) {
          (task.crossDepends ??= []).push({ project, key: other.remote.key });
          if (!other.remote.allowed) (task.blockedDepends ??= []).push({ name, project, tracker: other.remote.tracker });
        }
      } else {
        const own = judge(local);
        ({ state, basename } = own);
        if (own.trackerKey !== null) task.trackerDepends.push(own.trackerKey);
      }
      if (state === 'unmet') task.unmetDepends.push(name);
      else if (state === 'unread') task.unreadDepends.push(name);
      else if (qualify !== undefined) met.set(task, [...(met.get(task) ?? []), { name, project, key: basename }]);
    }
  }
  tasks.sort((a, b) => b.key.localeCompare(a.key, 'en', { numeric: true }));

  return { tasks, folderErrors, unreadable: own.readable === 0, met, judge };
}

export async function readSehSnapshot(directory: string, sourceOf?: TrackerSourceOf): Promise<SehSnapshotDto> {
  const location = await locateSeh(directory);
  const root = location.root;
  if (root === null) return { state: 'none' };

  const hasConfig = await exists(path.join(root, CONFIG));
  const repo = await readSehRepo(root);
  const home = await sehHome(root, repo.main);
  const present = hasConfig && home !== null;

  let config: SehConfig | null = null;
  let configError: string | null = null;
  if (hasConfig) {
    try {
      config = await readSehConfig(root);
    } catch (err) {
      configError = messageOf(err);
    }
    // Without seh, a step the config does not name has the seh default (109).
    if (config !== null && !present) config = { ...config, groups: config.groups.map((name, i) => name || STEPS[i]) };
  } else config = { groups: [...STEPS], prefix: '', baseBranch: '', designer: false, tracker: null, git: { worktree: true, commit: true, push: true, pr: true } };
  const plain: SehPlain | null = present
    ? null
    : { reason: hasConfig ? 'not-installed' : home !== null ? 'not-set-up' : 'absent', setup: await setupCommand(config?.prefix ?? '', home) };

  const tracker = config?.tracker ?? null;
  const held = tracker === null || sourceOf === undefined ? NO_SOURCE : await sourceOf(root, tracker, plain !== null);
  const source: TrackerSource = plain === null ? held : { keys: held.keys, read: () => NOT_READ, item: () => NOT_READ };
  const { tasks, folderErrors, unreadable } = await readTasks({
    directory,
    viewDir: location.dir,
    root,
    config,
    worktrees: repo.worktrees,
    apart: false,
    plain: plain !== null,
    source,
  });

  return { state: 'ok', root, prefix: config?.prefix ?? '', groups: config?.groups ?? [], tasks, configError, folderErrors, tracker: null, sehSkew: await sehSkew(home ?? root), unreadable, ...(plain === null ? {} : { plain }) };
}
