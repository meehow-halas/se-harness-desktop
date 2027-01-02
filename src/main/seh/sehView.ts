import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import type { SehCountDto, SehSnapshotDto, SehTrackerDto, SehViewDto } from '../../shared/sehTasks';
import { isTaskKey } from '../../shared/frontMatter';
import { readProjectConfig } from './sehComposed';
import { STEPS, str, type SehTrackerConfig } from './sehConfigValues';
import { exists, isObject, readJsonFile } from './sehDirectory';
import { runGit } from '../changes/gitChanges';
import { frontmatter, isArchivedDone, latest, NO_SOURCE, NOT_READ, readFiles, readSehRepo, readTasks, setupCommand, specStatus, TASK_KINDS, type DependencyState, type Files, type TaskFile, type TaskPlace, type TrackerSource } from './sehProject';
import { directoryError, lacksGit, locatePlace, readRegistry, type SehEntry, type SehRegistry } from './sehRegistry';
import type { SehPrompts } from './sessionTasks';
import { refusalNote, sehSkew } from './sehVersion';

// The Tasks of a seh directory (111): one registered project at a time, with a light count of each. Read-only; no
// script runs here. What a tracker holds (114) comes from the given hooks.

// The steps a count may be of, the one closest to done first: in review, implemented, in progress.
const COUNTED_STEPS = [STEPS.indexOf('in review'), STEPS.indexOf('implemented'), STEPS.indexOf('in progress')];

type Snapshot = Extract<SehSnapshotDto, { state: 'ok' }>;

const problemOf = (registry: SehRegistry, entry: SehEntry) => registry.entryProblems.find((p) => p.name === entry.name)?.why ?? null;
// Git is asked only about a project's own repository (123).
const hasRepo = (registry: SehRegistry, entry: SehEntry): boolean => entry.git && problemOf(registry, entry) === null;
// Without `artifacts` the files of a missing repository are gone with it.
const gone = (registry: SehRegistry, entry: SehEntry): boolean => !registry.artifacts && problemOf(registry, entry) === 'missing';
const worktreesOf = async (registry: SehRegistry, entry: SehEntry) => (hasRepo(registry, entry) ? (await readSehRepo(entry.dir)).worktrees : []);

// What the tracker reading of 101 gives the projects of a seh directory (114).
export interface SehTrackerHooks {
  source(sehDir: string, entry: SehEntry, config: SehTrackerConfig, idle: boolean): Promise<TrackerSource>;
  // The consent and command of the shown project; `viewDir`: the view's directory, resolved.
  describe(sehDir: string, registry: SehRegistry, entry: SehEntry, config: SehTrackerConfig, viewDir: string): Promise<SehTrackerDto>;
}

// The source of a project's tracker; without seh only the opened keys count (109).
async function sourceOf(hooks: SehTrackerHooks | undefined, sehDir: string, entry: SehEntry, config: SehTrackerConfig | null | undefined, plain: boolean): Promise<TrackerSource> {
  if (hooks === undefined || !config) return NO_SOURCE;
  const held = await hooks.source(sehDir, entry, config, plain);
  return plain ? { keys: held.keys, read: () => NOT_READ, item: () => NOT_READ } : held;
}

// The count of one project's tasks, by the status alone: no log or prompt is read, and of a tracker only what was
// already read. null: no task to name, or its config or tasks cannot be read.
export async function readProjectCount(sehDir: string, name: string, hooks?: SehTrackerHooks): Promise<SehCountDto | null> {
  const registry = await readRegistry(sehDir);
  const entry = registry.entries.find((e) => e.name === name);
  if (entry === undefined || gone(registry, entry)) return null;
  const { config, errors, plain } = await readProjectConfig(sehDir, entry);
  if (errors.length > 0) return null;
  const apart = registry.artifacts;
  const failed: { path: string; reason: string }[] = [];
  const own = await readFiles(entry.taskDir, failed);
  if (failed.length > 0 || own.readable === 0) return null;
  const sources = new Map<string, Files>();
  for (const kind of TASK_KINDS) for (const task of own.files[kind].keys()) sources.set(task, own.files);
  if (!apart) {
    for (const worktree of await worktreesOf(registry, entry)) {
      const { files } = await readFiles(worktree.root, null);
      if (TASK_KINDS.some((kind) => files[kind].has(worktree.name))) sources.set(worktree.name, files);
    }
  }
  const tracker = config.tracker;
  const source = await sourceOf(hooks, sehDir, entry, tracker, plain !== null);
  // The step a tracker-kept status gives, once read; -1 otherwise.
  const trackerStep = (key: string): number => {
    const raw = latest({ read: source.read(key), item: source.item(key) })?.status ?? '';
    return raw === '' ? -1 : (tracker?.statuses.indexOf(raw) ?? -1);
  };
  const byStep = new Map<number, number>();
  const add = (step: number): void => void byStep.set(step, (byStep.get(step) ?? 0) + 1);
  const held = new Set<string>();
  await Promise.all(
    [...sources].map(async ([task, files]) => {
      const specFile = files.spec.get(task);
      const spec = specFile === undefined ? null : await readFile(specFile.file, 'utf8').catch(() => null);
      const bound = spec === null ? '' : frontmatter(spec, 'tracker');
      const itemKey = tracker === null ? null : [bound || task].find((k) => tracker.key.test(k)) ?? null;
      held.add(task);
      if (itemKey !== null) held.add(itemKey);
      let status = specStatus(spec, config);
      if (status.raw === '' && itemKey !== null && tracker?.writes.status && (specFile === undefined || spec !== null)) status = { raw: '', group: trackerStep(itemKey) };
      const present = TASK_KINDS.map((kind) => files[kind].get(task)).filter((f): f is TaskFile => f !== undefined);
      if (status.group < 0 || isArchivedDone(present.length > 0 && present.every((f) => f.archived), apart, status)) return;
      add(status.group);
    }),
  );
  // Tasks opened by key are listed beside the local ones.
  for (const key of source.keys) {
    if (tracker === null || !tracker.key.test(key) || held.has(key)) continue;
    const step = trackerStep(key);
    if (step >= 0) add(step);
  }
  const step = COUNTED_STEPS.find((s) => byStep.has(s));
  return step === undefined ? null : { n: byStep.get(step) as number, status: config.groups[step] };
}

// The app's own sentence about a refused file or registry.
function sentence(reason: string): string {
  const text = /^(is|cannot|lists)\b/.test(reason) ? `It ${reason}` : reason.charAt(0).toUpperCase() + reason.slice(1);
  return /[.!?]$/.test(text) ? text : `${text}.`;
}

async function sharedPrefix(sehDir: string): Promise<string> {
  const read = await readJsonFile(path.join(sehDir, 'harness.config.json'));
  return read.state === 'ok' && isObject(read.value) && isObject(read.value.seh) ? str(read.value.seh.generatedPrefix) : '';
}

export interface SehViewOptions {
  // The project this view shows, out of the registry's names.
  project(names: string[]): string | null;
  // Absent: no counts are wanted.
  count?(name: string): Promise<SehCountDto | null>;
  tracker?: SehTrackerHooks;
}

// The tasks of one registered project with its composed config, without its dependencies across projects.
async function readEntry(sehDir: string, registry: SehRegistry, entry: SehEntry, directory: string, hooks?: SehTrackerHooks, qualify?: TaskPlace['qualify']) {
  const project = await readProjectConfig(sehDir, entry);
  // An unreadable config gives no status strings: one flat list.
  const used = project.errors.length > 0 ? null : project.config;
  const worktrees = await worktreesOf(registry, entry);
  const source = await sourceOf(hooks, sehDir, entry, used?.tracker, project.plain !== null);
  const read = await readTasks({
    directory,
    viewDir: await realpath(directory).catch(() => directory),
    root: entry.taskDir,
    config: used,
    worktrees,
    apart: registry.artifacts,
    plain: project.plain !== null,
    source,
    qualify,
  });
  return { ...project, used, worktrees, read, source };
}

type EntryReading = Awaited<ReturnType<typeof readEntry>>;

// Other projects, each read once, for the dependencies that name them (112).
function readerOfOthers(sehDir: string, registry: SehRegistry, directory: string, hooks?: SehTrackerHooks) {
  const readings = new Map<string, Promise<EntryReading | null>>();
  return (name: string): Promise<EntryReading | null> => {
    const known = readings.get(name);
    if (known !== undefined) return known;
    const entry = registry.entries.find((e) => e.name === name);
    const reading = entry === undefined || gone(registry, entry) ? Promise.resolve(null) : readEntry(sehDir, registry, entry, directory, hooks);
    readings.set(name, reading);
    return reading;
  };
}

// The local sign that a done dependency may not be merged (112): its task branch still holds commits that the local base
// branch does not. Local refs only; nothing is said when it cannot be told or when git or `pr` is off in its project.
// One per read of the list: a repository's branches are listed once and a branch is counted once.
function mergeSign(): (entry: SehEntry, config: { baseBranch: string; git: Record<string, boolean> }, key: string) => Promise<boolean> {
  const branchesOf = new Map<string, Promise<string[]>>();
  const aheadOf = new Map<string, Promise<boolean>>();
  const list = async (dir: string): Promise<string[]> => {
    const listed = await runGit(dir, ['for-each-ref', '--format=%(refname:short)', 'refs/heads']);
    return listed.ok ? listed.stdout.split('\n') : [];
  };
  const count = async (dir: string, base: string, branch: string): Promise<boolean> => {
    const ahead = await runGit(dir, ['rev-list', '--count', `refs/heads/${base}..refs/heads/${branch}`]);
    return ahead.ok && Number(ahead.stdout.trim()) > 0;
  };
  const once = <T>(map: Map<string, Promise<T>>, key: string, make: () => Promise<T>): Promise<T> => {
    let value = map.get(key);
    if (value === undefined) map.set(key, (value = make()));
    return value;
  };
  return async (entry, config, key) => {
    if (config.baseBranch === '' || Object.values(config.git).some((on) => !on)) return false;
    // The task's branch is its basename, or `<basename>-N` when an earlier one was closed.
    const branches = (await once(branchesOf, entry.dir, () => list(entry.dir))).filter((b) => b === key || (b.startsWith(`${key}-`) && /^\d+$/.test(b.slice(key.length + 1))));
    for (const branch of branches) {
      if (await once(aheadOf, [entry.dir, config.baseBranch, branch].join('\0'), () => count(entry.dir, config.baseBranch, branch))) return true;
    }
    return false;
  };
}

// Every registered project of the seh directory that holds `directory`, to match a prompt against (112).
export async function readSehPrompts(directory: string, hooks?: SehTrackerHooks): Promise<SehPrompts | null> {
  const { sehDir } = await locatePlace(directory);
  if (sehDir === null) return null;
  const registry = await readRegistry(sehDir);
  const projects = await Promise.all(
    registry.entries.map(async (entry) => {
      const reading = gone(registry, entry) ? null : await readEntry(sehDir, registry, entry, directory, hooks);
      return { name: entry.name, prefix: reading?.config.prefix ?? '', plain: reading?.plain ?? null, root: entry.taskDir, dir: entry.dir, tasks: reading?.read.tasks ?? [] };
    }),
  );
  return { sehDir, projects };
}

export async function readSehViewSnapshot(directory: string, sehDir: string, options: SehViewOptions): Promise<Snapshot> {
  const registry = await readRegistry(sehDir);
  const skew = await sehSkew(sehDir);
  const names = registry.entries.map((e) => e.name);
  const name = registry.problem === null ? options.project(names) : null;
  const entry = registry.entries.find((e) => e.name === name);
  const view: SehViewDto = { dir: sehDir, projects: [], project: null, taskDir: '', projectDir: '', projectPath: '', registry: null, configErrors: [], directoryErrors: [] };
  const empty: Snapshot = { state: 'ok', root: sehDir, prefix: '', groups: [], tasks: [], configError: null, folderErrors: [], tracker: null, sehSkew: skew, unreadable: false, seh: view };
  if (entry === undefined) {
    const kind = registry.problem === null ? 'empty' : 'invalid';
    const reason = registry.problem === null ? '' : sentence(registry.problem.replace(/^seh\.workspace\.json:? /, '')) + (await refusalNote(sehDir));
    return { ...empty, seh: { ...view, registry: { kind, reason, setup: await setupCommand(await sharedPrefix(sehDir), sehDir) } } };
  }
  const relative = (file: string): string => path.relative(sehDir, file) || '.';
  view.project = entry.name;
  if (registry.artifacts) view.artifacts = true;
  view.taskDir = relative(entry.taskDir);
  view.projectDir = entry.dir;
  view.projectPath = relative(entry.dir);
  view.projects = await Promise.all(
    registry.entries.map(async (e) => ({ name: e.name, count: options.count ? await options.count(e.name) : null, ...(lacksGit(registry, e) ? { noRepo: true } : {}) })),
  );
  view.directoryErrors = registry.entries.flatMap((e) => directoryError(sehDir, registry, e) ?? []);
  if (registry.gitMissing) view.gitMissing = true;
  if (gone(registry, entry)) return { ...empty, root: entry.taskDir, unreadable: true };

  const others = readerOfOthers(sehDir, registry, directory, options.tracker);
  const project = await readEntry(sehDir, registry, entry, directory, options.tracker, {
    project: entry.name,
    other: async (name, key): ReturnType<NonNullable<TaskPlace['qualify']>['other']> => {
      const other = await others(name);
      // A status that cannot be read, also that of an unknown project, disables nothing.
      if (other === null || other.used === null) return { state: 'unread' as DependencyState, key };
      const { state, basename, trackerKey } = other.read.judge(key);
      const { allowed } = other.source;
      const tracker = other.used.tracker;
      const remote = trackerKey === null || tracker === null || allowed === undefined || other.plain !== null ? {} : { remote: { key: trackerKey, allowed, tracker: tracker.name } };
      return { state, key: basename, ...remote };
    },
  });
  const { config, errors, plain, sharedMissing, read } = project;
  view.configErrors = errors.map((e) => ({ file: relative(e.file), reason: sentence(e.reason) }));
  if (sharedMissing) view.sharedMissing = true;
  // With `artifacts` seh also needs a done dependency's pull request merged; said only with a local sign (112).
  if (registry.artifacts && plain === null) {
    const mergeMayBeMissing = mergeSign();
    for (const [task, met] of read.met) {
      // A finished task offers no actions and never shows the line (134).
      if (task.archived || (task.status.kind === 'group' && task.status.group === STEPS.length - 1)) continue;
      for (const dependency of met) {
        const own = registry.entries.find((e) => e.name === dependency.project);
        const settings = dependency.project === entry.name ? project : await others(dependency.project);
        if (own === undefined || settings === null || settings.plain !== null || !hasRepo(registry, own)) continue;
        if (await mergeMayBeMissing(own, settings.config, dependency.key)) task.unmergedDepends = [...(task.unmergedDepends ?? []), dependency.name];
      }
    }
  }
  const home = (await exists(path.join(sehDir, '.seh'))) ? sehDir : null;
  if (lacksGit(registry, entry)) {
    view.noRepo = {
      path: `${relative(entry.dir)}/`,
      rootRepo: registry.rootRepo,
      baseBranchSet: config.baseBranch !== '',
      setup: await setupCommand(config.prefix || (await sharedPrefix(sehDir)), home),
    };
  }
  const trackerConfig = project.used?.tracker ?? null;
  const tracker =
    options.tracker === undefined || trackerConfig === null || plain !== null
      ? null
      : await options.tracker.describe(sehDir, registry, entry, trackerConfig, await realpath(directory).catch(() => directory));
  return {
    ...empty,
    tracker,
    root: entry.taskDir,
    prefix: config.prefix,
    groups: project.used?.groups ?? [],
    tasks: read.tasks,
    configError: view.configErrors[0]?.reason ?? null,
    folderErrors: read.folderErrors.map((e) => ({ ...e, path: relative(e.path) })),
    unreadable: read.unreadable,
    ...(plain === null ? {} : { plain: { reason: plain, setup: await setupCommand(config.prefix || (await sharedPrefix(sehDir)), home) } }),
  };
}
