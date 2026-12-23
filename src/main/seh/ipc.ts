import path from 'node:path';
import { realpath } from 'node:fs/promises';
import { IPC, type FilePreviewDto } from '../../shared/api';
import { relativeUnder } from '../../shared/revealPath';
import type { SehSnapshotDto, SehTasksChangedEvent } from '../../shared/sehTasks';
import { readPreview } from '../files/preview';
import type { IpcHandleTarget } from '../ipc';
import { parseShellScope, shellKey } from '../shells/ipc';
import type { ShellScope } from '../shells/shellService';
import { DOC_PATH, locateSeh, readSehRepo, readSehSnapshot } from './sehProject';
import { SehWatches } from './sehWatch';

export interface SehTasksIpcDeps {
  // The scope's working directory (the same rule as Files). null: the scope has no directory.
  rootFor(scope: ShellScope): string | null;
  send(event: SehTasksChangedEvent): void;
}

// The seh Tasks pane (099): read-only. A document is read only from a task folder of the scope's seh project or of one
// of its task worktrees.
export function registerSehTasksIpc(ipc: IpcHandleTarget, deps: SehTasksIpcDeps): void {
  const watches = new SehWatches((scopeKey) => deps.send({ scopeKey }));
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
    return directory === null ? { state: 'none' } : readSehSnapshot(directory);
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
}
