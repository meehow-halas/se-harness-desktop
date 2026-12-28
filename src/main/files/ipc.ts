import { IPC, type FileEntryDto, type FilePreviewDto, type FileSearchDto, type FilesChangedEvent, type ShellScopeDto } from '../../shared/api';
import type { IpcHandleTarget } from '../ipc';
import type { KeyValueStore } from '../db/keyValueStore';
import { parseShellScope, shellKey } from '../shells/ipc';
import path from 'node:path';
import { realpath } from 'node:fs/promises';
import { relativeUnder } from '../../shared/revealPath';
import { FileNotFoundError, hiddenPatternsFrom, isHiddenAnywhere, listDirectory, resolveListableDirectory, searchFiles } from './fileTree';
import { readPreview } from './preview';
import { FolderWatchers } from './watchers';
import type { ShellScope } from '../shells/shellService';
import { projectKeySuffix, resolveView, worktreeKeySuffix, type ViewRoot } from '../worktrees/viewRoot';

import { HIDDEN_PATTERNS_KEY } from '../../shared/filesSettings';

export interface FilesIpcDeps {
  // The scope's root: ShellService.cwdFor (one directory rule). null: the scope has no directory.
  rootFor(scope: ShellScope): string | null;
  settings: KeyValueStore;
  // Sends a change of a watched folder to the window.
  send(event: FilesChangedEvent): void;
}

// Parses the renderer's relPath: a string only. Path safety is checked by listDirectory (resolveInsideRoot).
function parseRelPath(value: unknown): string {
  if (typeof value !== 'string') throw new Error('A relative path is required');
  return value;
}

// The key suffix an unwatch removes: the real path when it still resolves, else the given text. The watcher was keyed by
// the real path, so a removed worktree (realpath fails) matches nothing and is harmless.
async function unwatchKeySuffix(worktreeValue: unknown): Promise<string> {
  if (worktreeValue === null || worktreeValue === undefined || typeof worktreeValue !== 'string' || worktreeValue === '') return '';
  let real = worktreeValue;
  try {
    real = await realpath(worktreeValue);
  } catch {
    // Gone: keep the text; no watcher can have that real key anymore.
  }
  return worktreeKeySuffix(real);
}

export function registerFilesIpc(ipc: IpcHandleTarget, deps: FilesIpcDeps): void {
  const watchers = new FolderWatchers((scopeKey, path) => deps.send({ scopeKey, path }));
  const rootOf = (scopeValue: unknown): { scope: ShellScopeDto; root: string } => {
    const scope = parseShellScope(scopeValue);
    const root = deps.rootFor(scope);
    if (root === null) throw new Error('This scope has no directory');
    return { scope, root };
  };
  // Every call takes an optional worktree (061): null / absent is the scope's root, or the Files root of the named seh
  // project (113); otherwise it is validated by resolveView and the call reads, watches or writes nothing else.
  const viewOf = async (scopeValue: unknown, worktreeValue: unknown): Promise<{ scope: ShellScopeDto; view: ViewRoot }> => {
    const { scope, root } = rootOf(scopeValue);
    return { scope, view: await resolveView(root, scope.project, worktreeValue, 'files') };
  };
  // Watch and unwatch take the same checked path as a listing: inside the root, no symbolic link on the way.
  ipc.handle(IPC.filesWatch, async (_e, scopeValue: unknown, relValue: unknown, worktreeValue?: unknown): Promise<void> => {
    const { scope, view } = await viewOf(scopeValue, worktreeValue);
    const relPath = parseRelPath(relValue);
    const absolute = await resolveListableDirectory(view.root, relPath);
    watchers.watch(shellKey(scope) + view.keySuffix, relPath, absolute);
  });
  // Unwatch only removes a map entry: it reads and writes no files, so a worktree that was removed still releases its
  // watcher. Without a worktree it needs no root at all (as before 061).
  ipc.handle(IPC.filesUnwatch, async (_e, scopeValue: unknown, relValue: unknown, worktreeValue?: unknown): Promise<void> => {
    const scope = parseShellScope(scopeValue);
    const relPath = parseRelPath(relValue);
    const suffix = projectKeySuffix(scope.project) + (await unwatchKeySuffix(worktreeValue));
    watchers.unwatch(shellKey(scope) + suffix, relPath);
  });
  ipc.handle(IPC.filesList, async (_e, scopeValue: unknown, relValue: unknown, worktreeValue?: unknown): Promise<FileEntryDto[]> => {
    const { view } = await viewOf(scopeValue, worktreeValue);
    const relPath = parseRelPath(relValue);
    const patterns = hiddenPatternsFrom(deps.settings.get(HIDDEN_PATTERNS_KEY, undefined));
    return listDirectory(view.root, relPath, patterns);
  });
  // The search (120). A newer one of the same view stops the walk of the older.
  const searches = new Map<string, number>();
  let searched = 0;
  ipc.handle(IPC.filesSearch, async (_e, scopeValue: unknown, queryValue: unknown, worktreeValue?: unknown): Promise<FileSearchDto> => {
    const { scope, view } = await viewOf(scopeValue, worktreeValue);
    if (typeof queryValue !== 'string') throw new Error('A search text is required');
    const key = shellKey(scope) + view.keySuffix;
    const token = (searched += 1);
    searches.set(key, token);
    const patterns = hiddenPatternsFrom(deps.settings.get(HIDDEN_PATTERNS_KEY, undefined));
    try {
      return await searchFiles(view.root, queryValue, patterns, () => searches.get(key) !== token);
    } finally {
      if (searches.get(key) === token) searches.delete(key);
    }
  });
  // Reveal (054): an absolute path under the view's root, relative to it; null outside the root. The root is compared
  // by its real path, since git reports the top-level already resolved.
  ipc.handle(IPC.filesRelativeTo, async (_e, scopeValue: unknown, absValue: unknown, worktreeValue?: unknown): Promise<string | null> => {
    const { view } = await viewOf(scopeValue, worktreeValue);
    if (typeof absValue !== 'string') throw new Error('An absolute path is required');
    return relativeUnder(await realpath(view.root), absValue);
  });
  // The previewer reads one file (032). A hidden file is not in the tree, so it is not previewable either.
  ipc.handle(IPC.filesReadPreview, async (_e, scopeValue: unknown, relValue: unknown, worktreeValue?: unknown): Promise<FilePreviewDto> => {
    const { view } = await viewOf(scopeValue, worktreeValue);
    const relPath = parseRelPath(relValue);
    const patterns = hiddenPatternsFrom(deps.settings.get(HIDDEN_PATTERNS_KEY, undefined));
    if (isHiddenAnywhere(relPath, patterns)) throw new FileNotFoundError(path.join(view.root, relPath));
    return readPreview(view.root, relPath);
  });
}
