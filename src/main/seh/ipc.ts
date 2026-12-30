import path from 'node:path';
import { realpath } from 'node:fs/promises';
import { IPC, type FilePreviewDto } from '../../shared/api';
import { relativeUnder } from '../../shared/revealPath';
import type { SehItemSessionDto, SehOpenKeyResult, SehPlaceDto, SehRepoState, SehSnapshotDto, SehTaskContextDto, SehTasksChangedEvent, SehTaskSessionDto, SehTitleReadResult, SehTitleWriteResult } from '../../shared/sehTasks';
import { readPreview } from '../files/preview';
import type { IpcHandleTarget } from '../ipc';
import { parseShellScope, shellKey } from '../shells/ipc';
import type { ShellScope } from '../shells/shellService';
import { backlogFolder, sehBacklogBases, withItems } from './sehBacklog';
import { DOC_PATH, isItemName, isPlain, locateSeh, readSehRepo, readSehSnapshot } from './sehProject';
import { readTitle, writeTitle } from './sehTitle';
import { SehChoices } from './sehChoice';
import { confinedTo, lacksGit, locatePlace, readRegistry } from './sehRegistry';
import { readProjectCount, readSehViewSnapshot } from './sehView';
import { readProjectConfig } from './sehComposed';
import { findSehDirectory, inSehRepository } from './sehDirectory';
import { viewProject } from '../worktrees/viewProject';
import { runGit } from '../changes/gitChanges';
import { SehWatches } from './sehWatch';
import type { TrackerService } from './trackerService';

export interface SehTasksIpcDeps {
  // The scope's working directory (the same rule as Files). null: the scope has no directory.
  rootFor(scope: ShellScope): string | null;
  // The open sessions of the tasks linked under these directories (100, 112).
  sessionsOf(...roots: string[]): SehTaskSessionDto[];
  // The open sessions of the items in these backlog folders (116).
  itemSessionsOf?(...folders: string[]): SehItemSessionDto[];
  // A seh directory (112): the sidebar workspace of a session, and the task it last named.
  workspaceOf?(sessionId: string): string | null;
  namedBy?(sessionId: string): { sehDir: string; project: string; key: string } | null;
  // Where the harness of a session works now, as it reported it; null: not known (114).
  harnessDirectoryOf?(sessionId: string): string | null;
  // All session ids in sidebar order, for the warning about a shared checkout (109).
  sidebarOrder?(): string[];
  // The workspaces a new session can start in from this view, with their directories (100). Session view: those of the
  // sidebar project that holds the session (112).
  workspacesOf(scope: ShellScope): { id: string; name: string; directory: string | null; projectId?: string }[];
  send(event: SehTasksChangedEvent): void;
  // Tracker reads (101); absent: nothing is read from a tracker.
  tracker?: TrackerService;
  // Which seh project each view shows (111); absent: kept only while the app runs.
  choices?: SehChoices;
}

// The top directory of the checkout a directory belongs to; outside git the directory itself.
async function readCheckout(directory: string): Promise<string> {
  const top = await runGit(directory, ['rev-parse', '--show-toplevel']);
  const found = top.ok ? top.stdout.replace(/\n$/, '') : directory;
  return realpath(found).catch(() => found);
}

function memoryChoices(): SehChoices {
  const records = new Map<string, unknown>();
  return new SehChoices({ get: (key, fallback) => records.get(key) ?? fallback, set: (key, value) => void records.set(key, value) });
}

// The seh Tasks pane (099): read-only, but for a title (128). A document is read only from a task folder of the scope's seh project or of one
// of its task worktrees, or from a backlog folder of the project (115).
export function registerSehTasksIpc(ipc: IpcHandleTarget, deps: SehTasksIpcDeps): void {
  const choices = deps.choices ?? memoryChoices();
  const watches: SehWatches = new SehWatches(
    (scopeKey, itemsOnly) => {
      // A change of parked items alone reads no tracker and no other project (115).
      if (!itemsOnly) void deps.tracker?.configChanged(scopeKey).catch(() => undefined);
      deps.send({ scopeKey });
    },
    (scopeKey, sehDir, names, own) => choices.resolve(scopeKey, sehDir, names, own),
  );
  // Counts hold what a tracker read gave (114).
  deps.tracker?.onContent((home) => watches.forgetCounts(home));
  const directoryOf = (scopeValue: unknown): { key: string; directory: string | null } => {
    const scope = parseShellScope(scopeValue);
    return { key: shellKey(scope), directory: deps.rootFor(scope) };
  };

  ipc.handle(IPC.sehTasksHas, async (_e, scopeValue: unknown): Promise<boolean> => {
    const { directory } = directoryOf(scopeValue);
    return directory !== null && ((await locatePlace(directory)).sehDir !== null || (await locateSeh(directory)).root !== null);
  });
  async function snapshotOf(key: string, directory: string): Promise<SehSnapshotDto> {
    const { sehDir, project } = await locatePlace(directory);
    // A seh directory has its own reading (111): one registered project.
    if (sehDir !== null) {
      const count = watches.counting(key) ? (name: string) => watches.projectCount(sehDir, name, () => readProjectCount(sehDir, name, deps.tracker?.viewHooks())) : undefined;
      if (deps.tracker) return deps.tracker.snapshot(directory, key, count);
      return readSehViewSnapshot(directory, sehDir, { project: (names) => choices.resolve(key, sehDir, names, project?.name ?? null), ...(count ? { count } : {}) });
    }
    return deps.tracker ? deps.tracker.snapshot(directory) : readSehSnapshot(directory);
  }
  ipc.handle(IPC.sehTasksList, async (_e, scopeValue: unknown): Promise<SehSnapshotDto> => {
    const { key, directory } = directoryOf(scopeValue);
    if (directory === null) return { state: 'none' };
    // The parked items are read for a view only (115), not for a prompt or a count.
    return withItems(await snapshotOf(key, directory), directory);
  });
  // Where the view lies in its seh directory (113); no task is read.
  ipc.handle(IPC.sehTasksPlace, async (_e, scopeValue: unknown): Promise<SehPlaceDto | null> => {
    const { directory } = directoryOf(scopeValue);
    if (directory === null) return null;
    const { sehDir } = await locatePlace(directory);
    if (sehDir === null) return null;
    const registry = await readRegistry(sehDir);
    const views = await Promise.all(registry.entries.map(async ({ name }) => ({ name, view: await viewProject(directory, name, { sehDir, registry }) })));
    // The nearest project that holds the view's directory, with or without git (124).
    let nearest: { name: string; holds: string } | null = null;
    for (const { name, view } of views) {
      if (view.holds !== null && (nearest === null || view.holds.length > nearest.holds.length)) nearest = { name, holds: view.holds };
    }
    return {
      ownRepo: await inSehRepository(directory),
      filesOwn: Object.fromEntries(views.map(({ name, view }) => [name, view.filesOwn])),
      dirs: Object.fromEntries(registry.entries.map(({ name, dir }) => [name, dir])),
      own: await realpath(directory).catch(() => directory),
      nearest: nearest?.name ?? null,
      repos: Object.fromEntries(views.map(({ name, view }): [string, SehRepoState] => [name, view.problem !== null ? 'problem' : view.noRepo ? 'none' : 'git'])),
      rootRepo: registry.rootRepo,
    };
  });
  ipc.handle(IPC.sehTasksContext, async (_e, scopeValue: unknown): Promise<SehTaskContextDto> => {
    const scope = parseShellScope(scopeValue);
    const directory = deps.rootFor(scope);
    if (directory !== null) {
      const place = await locatePlace(directory);
      if (place.sehDir !== null) return sehContext(scope, directory, place.sehDir, place.project?.name ?? null);
    }
    const location = directory === null ? null : await locateSeh(directory);
    const root = location?.root ?? null;
    if (location === null || root === null) return { sessions: [], workspaces: [] };
    // Without seh nothing gives a task its own checkout, so where each session works is reported (109).
    const plain = await isPlain(location);
    const checkouts = new Map<string, Promise<string>>();
    const checkoutOf = (dir: string): Promise<string> => {
      const known = checkouts.get(dir) ?? readCheckout(dir);
      checkouts.set(dir, known);
      return known;
    };
    // Several workspaces usually share one directory: it is looked up once.
    const roots = new Map<string, Promise<string | null>>();
    const rootOf = (dir: string): Promise<string | null> => {
      const known = roots.get(dir) ?? locateSeh(dir).then((location) => location.root);
      roots.set(dir, known);
      return known;
    };
    const workspaces: SehTaskContextDto['workspaces'] = [];
    // An ordinary project's session view starts no new session.
    for (const { id, name, directory: dir } of scope.kind === 'session' ? [] : deps.workspacesOf(scope)) {
      if (dir !== null && (await rootOf(dir)) === root) workspaces.push({ id, name, ...(plain ? { checkout: await checkoutOf(dir) } : {}) });
    }
    // A project moved out of a seh directory it still lies in keeps the links made in its artifacts dir (112).
    const above = await findSehDirectory(path.dirname(root));
    const linked = deps.sessionsOf(root, ...(above === null ? [] : [path.join(above, 'projects', path.basename(root))]));
    const items = await itemSessions([root]);
    if (!plain) return { sessions: linked, workspaces, ...items };
    const order = deps.sidebarOrder?.() ?? [];
    const sessions = await Promise.all(
      linked.map(async (session, index) => {
        const dir = deps.rootFor({ kind: 'session', id: session.id });
        const rank = order.indexOf(session.id);
        return { ...session, rank: rank < 0 ? order.length + index : rank, ...(dir === null ? {} : { checkout: await checkoutOf(dir) }) };
      }),
    );
    return { sessions, workspaces, ...items, ...(scope.kind === 'session' && directory !== null ? { own: await checkoutOf(directory) } : {}) };
  });
  // The open sessions of the items these directories list (116).
  async function itemSessions(bases: readonly string[]): Promise<{ itemSessions?: SehItemSessionDto[] }> {
    const folders = (await Promise.all(bases.map((base) => realpath(backlogFolder(base)).catch(() => null)))).filter((f): f is string => f !== null);
    const found = folders.length === 0 ? [] : (deps.itemSessionsOf?.(...folders) ?? []);
    return found.length === 0 ? {} : { itemSessions: found };
  }
  // The task actions of a seh directory (112): the shown project's sessions and the workspaces of the seh directory.
  async function sehContext(scope: ShellScope, directory: string, sehDir: string, own: string | null): Promise<SehTaskContextDto> {
    const registry = await readRegistry(sehDir);
    const name = registry.problem === null ? choices.resolve(shellKey(scope), sehDir, registry.entries.map((e) => e.name), own) : null;
    const entry = registry.entries.find((e) => e.name === name);
    if (entry === undefined) return { sessions: [], workspaces: [] };
    const plain = (await readProjectConfig(sehDir, entry)).plain !== null;
    // One directory for every task of the project: without seh (109), and without git (123).
    const shared = plain || lacksGit(registry, entry);
    // The two directories a move of the seh files switches between. A project that another entry uses is not one.
    const others = new Set(registry.entries.filter((e) => e !== entry).flatMap((e) => [e.dir, e.taskDir]));
    const roots = [...new Set([entry.taskDir, entry.dir, path.join(sehDir, 'projects', entry.name)])].filter((r) => !others.has(r));
    const order = shared ? (deps.sidebarOrder?.() ?? []) : [];
    // Without seh a prompt names the project's directory to work in, and without git the agent edits it: that is the
    // checkout of the project's sessions.
    const sessions = deps.sessionsOf(...roots).map((session, index) => {
      if (!shared) return session;
      const rank = order.indexOf(session.id);
      return { ...session, rank: rank < 0 ? order.length + index : rank, checkout: entry.dir };
    });
    const belongs = new Map<string, Promise<boolean>>();
    const inside = (dir: string): Promise<boolean> => {
      const known = belongs.get(dir) ?? locatePlace(dir).then((place) => place.sehDir === sehDir);
      belongs.set(dir, known);
      return known;
    };
    const listed: (SehTaskContextDto['workspaces'][number])[] = [];
    for (const { id, name: label, directory: dir, projectId } of deps.workspacesOf(scope)) {
      if (dir === null || !(await inside(dir))) continue;
      listed.push({ id, name: label, ...(shared ? { checkout: entry.dir } : {}), ...(scope.kind === 'session' && projectId !== undefined ? { projectId } : {}) });
    }
    const items = await itemSessions(sehBacklogBases(sehDir, [entry]));
    if (scope.kind !== 'session') return { sessions, workspaces: listed, ...items };
    // The directory the session started in counts, not the one its agent is in now.
    const elsewhere = (await realpath(directory).catch(() => directory)) !== sehDir;
    const mine = listed.filter((w) => w.id === deps.workspaceOf?.(scope.id));
    const named = deps.namedBy?.(scope.id) ?? null;
    const only = await confinedTo(sehDir, deps.harnessDirectoryOf?.(scope.id) ?? directory);
    return {
      sessions,
      ...items,
      workspaces: !elsewhere ? [] : mine.length > 0 ? mine : listed,
      ...(shared ? { own: entry.dir } : {}),
      seh: { elsewhere, named: named === null || named.sehDir !== sehDir ? null : { project: named.project, key: named.key }, ...(only === undefined ? {} : { confinedTo: only }) },
    };
  }

  // The folder and the name under it of a document of the view: a task document or a parked item (115).
  async function locateDoc(directory: string, absValue: unknown): Promise<{ base: string; relative: string }> {
    if (typeof absValue !== 'string' || !path.isAbsolute(absValue)) throw new Error('An absolute path is required');
    const { sehDir } = await locatePlace(directory);
    const root = sehDir === null ? (await locateSeh(directory)).root : null;
    if (sehDir === null && root === null) throw new Error('Not a seh project');
    // Resolve the folder, not the file: a file that is itself a symbolic link is refused by the preview read.
    let file: string;
    try {
      file = path.join(await realpath(path.dirname(absValue)), path.basename(absValue));
    } catch {
      throw new Error('File not found');
    }
    // In a seh directory: the task folders of the registered projects and their task worktrees (111).
    const owners = sehDir === null ? [{ taskDir: root as string, dir: root as string }] : (await readRegistry(sehDir)).entries;
    // A parked item (115): directly in a backlog folder of the project, or of the seh directory.
    const name = path.basename(file);
    if (isItemName(name)) {
      for (const base of sehDir === null ? [root as string] : sehBacklogBases(sehDir, owners)) {
        const folder = await realpath(backlogFolder(base)).catch(() => null);
        if (folder === path.dirname(file)) return { base: folder, relative: name };
      }
    }
    const roots = (await Promise.all(owners.map(async (o) => [o.taskDir, ...('git' in o && !o.git ? [] : (await readSehRepo(o.dir)).worktrees.map((w) => w.root))]))).flat();
    for (const base of roots) {
      const relative = relativeUnder(base, file);
      if (relative !== null && DOC_PATH.test(relative)) return { base, relative };
    }
    throw new Error('Not a task document');
  }

  ipc.handle(IPC.sehTasksReadDoc, async (_e, scopeValue: unknown, absValue: unknown): Promise<FilePreviewDto> => {
    const { directory } = directoryOf(scopeValue);
    if (directory === null) throw new Error('This scope has no directory');
    const { base, relative } = await locateDoc(directory, absValue);
    return readPreview(base, relative);
  });

  // The file whose title may be changed (128): a spec or a backlog item the view lists now, never a prompt or a log.
  async function titleFile(scopeValue: unknown, absValue: unknown): Promise<string | null> {
    const { key, directory } = directoryOf(scopeValue);
    if (directory === null || typeof absValue !== 'string') return null;
    const snapshot = await withItems(await snapshotOf(key, directory), directory);
    if (snapshot.state !== 'ok') return null;
    const listed = snapshot.tasks.some((t) => t.docs.spec.absolutePath === absValue) || (snapshot.items ?? []).some((i) => i.absolutePath === absValue);
    if (!listed) return null;
    const { base, relative } = await locateDoc(directory, absValue);
    return path.join(base, relative);
  }
  ipc.handle(IPC.sehTasksReadTitle, async (_e, scopeValue: unknown, absValue: unknown): Promise<SehTitleReadResult> => {
    const file = await titleFile(scopeValue, absValue);
    return file === null ? { ok: false, refusal: 'not-listed' } : readTitle(file);
  });
  ipc.handle(IPC.sehTasksWriteTitle, async (_e, scopeValue: unknown, absValue: unknown, from: unknown, to: unknown): Promise<SehTitleWriteResult> => {
    if (typeof from !== 'string' || typeof to !== 'string') throw new Error('Expected strings');
    const file = await titleFile(scopeValue, absValue);
    return file === null ? { status: 'refused', refusal: 'not-listed' } : writeTitle(file, from, to);
  });
  ipc.handle(IPC.sehTasksWatch, async (_e, scopeValue: unknown): Promise<void> => {
    const { key, directory } = directoryOf(scopeValue);
    if (directory !== null) await watches.watch(key, directory);
  });
  ipc.handle(IPC.sehTasksUnwatch, (_e, scopeValue: unknown): void => {
    watches.unwatch(shellKey(parseShellScope(scopeValue)));
  });

  ipc.handle(IPC.sehTasksChooseProject, async (_e, scopeValue: unknown, name: unknown): Promise<void> => {
    const { key, directory } = directoryOf(scopeValue);
    if (directory === null || typeof name !== 'string') return;
    const { sehDir } = await locatePlace(directory);
    if (sehDir === null || !(await readRegistry(sehDir)).entries.some((e) => e.name === name)) return;
    choices.choose(key, sehDir, name);
    await watches.resync(key);
  });
  ipc.handle(IPC.sehTasksWatchCounts, (_e, scopeValue: unknown): Promise<void> => watches.count(shellKey(parseShellScope(scopeValue)), 1));
  ipc.handle(IPC.sehTasksUnwatchCounts, (_e, scopeValue: unknown): Promise<void> => watches.count(shellKey(parseShellScope(scopeValue)), -1));
  ipc.handle(IPC.sehTasksViewing, (_e, sessionId: unknown): void => {
    choices.viewing(typeof sessionId === 'string' ? sessionId : null);
  });

  // Each tracker request is about one view's directory; a view without one is ignored.
  const tracked = <T>(channel: string, fallback: T, run: (tracker: TrackerService, directory: string, key: string, args: string[]) => Promise<T> | T): void => {
    ipc.handle(channel, async (_e, scopeValue: unknown, ...args: unknown[]): Promise<T> => {
      const { key, directory } = directoryOf(scopeValue);
      if (!args.every((a): a is string => typeof a === 'string')) throw new Error('Expected strings');
      return deps.tracker === undefined || directory === null ? fallback : run(deps.tracker, directory, key, args);
    });
  };
  tracked(IPC.sehTrackerRefresh, undefined, (t, directory, key) => t.refresh(key, directory));
  ipc.handle(IPC.sehTrackerClose, (_e, scopeValue: unknown): void => deps.tracker?.close(shellKey(parseShellScope(scopeValue))));
  tracked(IPC.sehTrackerRead, undefined, (t, directory, key, [taskKey]) => t.open(key, directory, taskKey ?? ''));
  tracked(IPC.sehTrackerAllow, undefined, (t, directory, key) => t.allow(directory, key));
  tracked(IPC.sehTrackerWithdraw, undefined, (t, directory, key) => t.withdraw(directory, key));
  tracked(IPC.sehTrackerShow, undefined, (t, directory, key, [taskKey, label]) => t.show(key, directory, taskKey ?? '', label ?? ''));
  tracked<SehOpenKeyResult>(IPC.sehTrackerOpenKey, { ok: false, failure: { kind: 'other', line: null, program: null } }, (t, directory, key, [itemKey, label]) =>
    t.openKey(key, directory, itemKey ?? '', label ?? ''),
  );
  tracked(IPC.sehTrackerRemoveKey, undefined, (t, directory, key, [itemKey]) => t.removeKey(directory, itemKey ?? '', key));
  tracked(IPC.sehTrackerRestoreKey, undefined, (t, directory, key, [itemKey]) => t.restoreKey(directory, itemKey ?? '', key));
}
