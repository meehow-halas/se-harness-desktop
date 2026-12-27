import path from 'node:path';
import { realpath } from 'node:fs/promises';
import { IPC, type FilePreviewDto } from '../../shared/api';
import { relativeUnder } from '../../shared/revealPath';
import type { SehOpenKeyResult, SehSnapshotDto, SehTaskContextDto, SehTasksChangedEvent, SehTaskSessionDto } from '../../shared/sehTasks';
import { readPreview } from '../files/preview';
import type { IpcHandleTarget } from '../ipc';
import { parseShellScope, shellKey } from '../shells/ipc';
import type { ShellScope } from '../shells/shellService';
import { DOC_PATH, isPlain, locateSeh, readSehRepo, readSehSnapshot } from './sehProject';
import { runGit } from '../changes/gitChanges';
import { SehWatches } from './sehWatch';
import type { TrackerService } from './trackerService';

export interface SehTasksIpcDeps {
  // The scope's working directory (the same rule as Files). null: the scope has no directory.
  rootFor(scope: ShellScope): string | null;
  // The open sessions of the tasks of the seh project at `root` (100).
  sessionsOf(root: string): SehTaskSessionDto[];
  // All session ids in sidebar order, for the warning about a shared checkout (109).
  sidebarOrder?(): string[];
  // The workspaces a new session can start in from this view, with their directories (100).
  workspacesOf(scope: ShellScope): { id: string; name: string; directory: string | null }[];
  send(event: SehTasksChangedEvent): void;
  // Tracker reads (101); absent: nothing is read from a tracker.
  tracker?: TrackerService;
}

// The top directory of the checkout a directory belongs to; outside git the directory itself.
async function readCheckout(directory: string): Promise<string> {
  const top = await runGit(directory, ['rev-parse', '--show-toplevel']);
  const found = top.ok ? top.stdout.replace(/\n$/, '') : directory;
  return realpath(found).catch(() => found);
}

// The seh Tasks pane (099): read-only. A document is read only from a task folder of the scope's seh project or of one
// of its task worktrees.
export function registerSehTasksIpc(ipc: IpcHandleTarget, deps: SehTasksIpcDeps): void {
  const watches = new SehWatches((scopeKey) => {
    void deps.tracker?.configChanged(scopeKey).catch(() => undefined);
    deps.send({ scopeKey });
  });
  const directoryOf = (scopeValue: unknown): { key: string; directory: string | null } => {
    const scope = parseShellScope(scopeValue);
    return { key: shellKey(scope), directory: deps.rootFor(scope) };
  };

  ipc.handle(IPC.sehTasksHas, async (_e, scopeValue: unknown): Promise<boolean> => {
    const { directory } = directoryOf(scopeValue);
    return directory !== null && (await locateSeh(directory)).root !== null;
  });
  ipc.handle(IPC.sehTasksList, async (_e, scopeValue: unknown): Promise<SehSnapshotDto> => {
    const { directory } = directoryOf(scopeValue);
    if (directory === null) return { state: 'none' };
    return deps.tracker ? deps.tracker.snapshot(directory) : readSehSnapshot(directory);
  });
  ipc.handle(IPC.sehTasksContext, async (_e, scopeValue: unknown): Promise<SehTaskContextDto> => {
    const scope = parseShellScope(scopeValue);
    const directory = deps.rootFor(scope);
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
    for (const { id, name, directory: dir } of deps.workspacesOf(scope)) {
      if (dir !== null && (await rootOf(dir)) === root) workspaces.push({ id, name, ...(plain ? { checkout: await checkoutOf(dir) } : {}) });
    }
    if (!plain) return { sessions: deps.sessionsOf(root), workspaces };
    const order = deps.sidebarOrder?.() ?? [];
    const sessions = await Promise.all(
      deps.sessionsOf(root).map(async (session, index) => {
        const dir = deps.rootFor({ kind: 'session', id: session.id });
        const rank = order.indexOf(session.id);
        return { ...session, rank: rank < 0 ? order.length + index : rank, ...(dir === null ? {} : { checkout: await checkoutOf(dir) }) };
      }),
    );
    return { sessions, workspaces, ...(scope.kind === 'session' && directory !== null ? { own: await checkoutOf(directory) } : {}) };
  });
  ipc.handle(IPC.sehTasksReadDoc, async (_e, scopeValue: unknown, absValue: unknown): Promise<FilePreviewDto> => {
    const { directory } = directoryOf(scopeValue);
    if (directory === null) throw new Error('This scope has no directory');
    if (typeof absValue !== 'string' || !path.isAbsolute(absValue)) throw new Error('An absolute path is required');
    const { root } = await locateSeh(directory);
    if (root === null) throw new Error('Not a seh project');
    // Resolve the folder, not the file: a file that is itself a symbolic link is refused by the preview read.
    let file: string;
    try {
      file = path.join(await realpath(path.dirname(absValue)), path.basename(absValue));
    } catch {
      throw new Error('File not found');
    }
    const roots = [root, ...(await readSehRepo(root)).worktrees.map((w) => w.root)];
    for (const base of roots) {
      const relative = relativeUnder(base, file);
      if (relative !== null && DOC_PATH.test(relative)) return readPreview(base, relative);
    }
    throw new Error('Not a task document');
  });
  ipc.handle(IPC.sehTasksWatch, async (_e, scopeValue: unknown): Promise<void> => {
    const { key, directory } = directoryOf(scopeValue);
    if (directory !== null) await watches.watch(key, directory);
  });
  ipc.handle(IPC.sehTasksUnwatch, (_e, scopeValue: unknown): void => {
    watches.unwatch(shellKey(parseShellScope(scopeValue)));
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
  tracked(IPC.sehTrackerAllow, undefined, (t, directory) => t.allow(directory));
  tracked(IPC.sehTrackerWithdraw, undefined, (t, directory) => t.withdraw(directory));
  tracked(IPC.sehTrackerShow, undefined, (t, directory, key, [taskKey, label]) => t.show(key, directory, taskKey ?? '', label ?? ''));
  tracked<SehOpenKeyResult>(IPC.sehTrackerOpenKey, { ok: false, failure: { kind: 'other', line: null, program: null } }, (t, directory, key, [itemKey, label]) =>
    t.openKey(key, directory, itemKey ?? '', label ?? ''),
  );
  tracked(IPC.sehTrackerRemoveKey, undefined, (t, directory, _key, [itemKey]) => t.removeKey(directory, itemKey ?? ''));
  tracked(IPC.sehTrackerRestoreKey, undefined, (t, directory, _key, [itemKey]) => t.restoreKey(directory, itemKey ?? ''));
}
