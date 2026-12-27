import { readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import type { SehCountDto, SehSnapshotDto, SehViewDto } from '../../shared/sehTasks';
import { readProjectConfig } from './sehComposed';
import { STEPS, str } from './sehConfigValues';
import { isObject, readJsonFile } from './sehDirectory';
import { NO_SOURCE, readFiles, readSehRepo, readTasks, setupCommand, specStatus, isArchivedDone, TASK_KINDS, type Files, type TaskFile } from './sehProject';
import { readRegistry, type SehEntry, type SehRegistry } from './sehRegistry';
import { refusalNote, sehSkew } from './sehVersion';

// The Tasks of a seh directory (111): one registered project at a time, with a light count of each. Read-only; no
// script runs and no tracker is read.

// The steps a count may be of, the one closest to done first: in review, implemented, in progress.
const COUNTED_STEPS = [STEPS.indexOf('in review'), STEPS.indexOf('implemented'), STEPS.indexOf('in progress')];

type Snapshot = Extract<SehSnapshotDto, { state: 'ok' }>;

const problemOf = (registry: SehRegistry, entry: SehEntry) => registry.entryProblems.find((p) => p.name === entry.name)?.why ?? null;
// Without `artifacts` the files of a missing repository are gone with it.
const gone = (registry: SehRegistry, entry: SehEntry): boolean => !registry.artifacts && problemOf(registry, entry) === 'missing';
const worktreesOf = async (registry: SehRegistry, entry: SehEntry) => (problemOf(registry, entry) === null ? (await readSehRepo(entry.dir)).worktrees : []);

// The count of one project's tasks, by the status alone: no log, prompt or tracker is read. null: no task to name, or
// its config or tasks cannot be read.
export async function readProjectCount(sehDir: string, name: string): Promise<SehCountDto | null> {
  const registry = await readRegistry(sehDir);
  const entry = registry.entries.find((e) => e.name === name);
  if (entry === undefined || gone(registry, entry)) return null;
  const { config, errors } = await readProjectConfig(sehDir, entry);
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
  const byStep = new Map<number, number>();
  await Promise.all(
    [...sources].map(async ([task, files]) => {
      const specFile = files.spec.get(task);
      if (specFile === undefined) return;
      const spec = await readFile(specFile.file, 'utf8').catch(() => null);
      const status = specStatus(spec, config);
      const present = TASK_KINDS.map((kind) => files[kind].get(task)).filter((f): f is TaskFile => f !== undefined);
      if (status.group < 0 || isArchivedDone(present.every((f) => f.archived), apart, status)) return;
      byStep.set(status.group, (byStep.get(status.group) ?? 0) + 1);
    }),
  );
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
}

export async function readSehViewSnapshot(directory: string, sehDir: string, options: SehViewOptions): Promise<Snapshot> {
  const registry = await readRegistry(sehDir);
  const skew = await sehSkew(sehDir);
  const names = registry.entries.map((e) => e.name);
  const name = registry.problem === null ? options.project(names) : null;
  const entry = registry.entries.find((e) => e.name === name);
  const view: SehViewDto = { dir: sehDir, projects: [], project: null, taskDir: '', registry: null, configErrors: [], directoryErrors: [] };
  const empty: Snapshot = { state: 'ok', root: sehDir, prefix: '', groups: [], tasks: [], configError: null, folderErrors: [], tracker: null, sehSkew: skew, unreadable: false, seh: view };
  if (entry === undefined) {
    const kind = registry.problem === null ? 'empty' : 'invalid';
    const reason = registry.problem === null ? '' : sentence(registry.problem.replace(/^seh\.workspace\.json:? /, '')) + (await refusalNote(sehDir));
    return { ...empty, seh: { ...view, registry: { kind, reason, setup: await setupCommand(await sharedPrefix(sehDir), sehDir) } } };
  }
  const relative = (file: string): string => path.relative(sehDir, file) || '.';
  view.project = entry.name;
  view.taskDir = relative(entry.taskDir);
  view.projects = await Promise.all(names.map(async (n) => ({ name: n, count: options.count ? await options.count(n) : null })));
  view.directoryErrors = registry.entries.flatMap((e) => {
    const why = problemOf(registry, e);
    return why === null ? [] : [{ path: relative(e.dir), why }];
  });
  if (gone(registry, entry)) return { ...empty, root: entry.taskDir, unreadable: true };

  const { config, errors } = await readProjectConfig(sehDir, entry);
  view.configErrors = errors.map((e) => ({ file: relative(e.file), reason: sentence(e.reason) }));
  // An unreadable config gives no status strings: one flat list.
  const used = errors.length > 0 ? null : config;
  const read = await readTasks({
    directory,
    viewDir: await realpath(directory).catch(() => directory),
    root: entry.taskDir,
    config: used,
    worktrees: await worktreesOf(registry, entry),
    apart: registry.artifacts,
    plain: false,
    source: NO_SOURCE,
  });
  return {
    ...empty,
    root: entry.taskDir,
    prefix: config.prefix,
    groups: used?.groups ?? [],
    tasks: read.tasks,
    configError: view.configErrors[0]?.reason ?? null,
    folderErrors: read.folderErrors.map((e) => ({ ...e, path: relative(e.path) })),
    unreadable: read.unreadable,
  };
}
