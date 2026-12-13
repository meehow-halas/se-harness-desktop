import { IPC, type FileEntryDto, type FilePreviewDto, type FilesChangedEvent, type ShellScopeDto } from '../../shared/api';
import type { IpcHandleTarget } from '../ipc';
import type { KeyValueStore } from '../db/keyValueStore';
import { parseShellScope, shellKey } from '../shells/ipc';
import path from 'node:path';
import { realpath } from 'node:fs/promises';
import { relativeUnder } from '../../shared/revealPath';
import { FileNotFoundError, hiddenPatternsFrom, isHiddenAnywhere, listDirectory, resolveListableDirectory } from './fileTree';
import { readPreview } from './preview';
import { FolderWatchers } from './watchers';
import type { ShellScope } from '../shells/shellService';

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

export function registerFilesIpc(ipc: IpcHandleTarget, deps: FilesIpcDeps): void {
  const watchers = new FolderWatchers((scopeKey, path) => deps.send({ scopeKey, path }));
  const rootOf = (scopeValue: unknown): { scope: ShellScopeDto; root: string } => {
    const scope = parseShellScope(scopeValue);
    const root = deps.rootFor(scope);
    if (root === null) throw new Error('This scope has no directory');
    return { scope, root };
  };
  // Watch and unwatch take the same checked path as a listing: inside the root, no symbolic link on the way.
  ipc.handle(IPC.filesWatch, async (_e, scopeValue: unknown, relValue: unknown): Promise<void> => {
    const { scope, root } = rootOf(scopeValue);
    const relPath = parseRelPath(relValue);
    const absolute = await resolveListableDirectory(root, relPath);
    watchers.watch(shellKey(scope), relPath, absolute);
  });
  ipc.handle(IPC.filesUnwatch, (_e, scopeValue: unknown, relValue: unknown): void => {
    const scope = parseShellScope(scopeValue);
    watchers.unwatch(shellKey(scope), parseRelPath(relValue));
  });
  ipc.handle(IPC.filesList, async (_e, scopeValue: unknown, relValue: unknown): Promise<FileEntryDto[]> => {
    const { root } = rootOf(scopeValue);
    const relPath = parseRelPath(relValue);
    const patterns = hiddenPatternsFrom(deps.settings.get(HIDDEN_PATTERNS_KEY, undefined));
    return listDirectory(root, relPath, patterns);
  });
  // Reveal (054): an absolute path under the scope's root, relative to it; null outside the root. The root is compared
  // by its real path, since git reports the top-level already resolved.
  ipc.handle(IPC.filesRelativeTo, async (_e, scopeValue: unknown, absValue: unknown): Promise<string | null> => {
    const { root } = rootOf(scopeValue);
    if (typeof absValue !== 'string') throw new Error('An absolute path is required');
    return relativeUnder(await realpath(root), absValue);
  });
  // The previewer reads one file (032). A hidden file is not in the tree, so it is not previewable either.
  ipc.handle(IPC.filesReadPreview, async (_e, scopeValue: unknown, relValue: unknown): Promise<FilePreviewDto> => {
    const { root } = rootOf(scopeValue);
    const relPath = parseRelPath(relValue);
    const patterns = hiddenPatternsFrom(deps.settings.get(HIDDEN_PATTERNS_KEY, undefined));
    if (isHiddenAnywhere(relPath, patterns)) throw new FileNotFoundError(path.join(root, relPath));
    return readPreview(root, relPath);
  });
}
