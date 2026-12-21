import type { FileEntryDto } from '../../shared/api';
import { ARTIFACT_DRAG_TYPE } from '../../shared/artifacts';

// The Files tree's state, pure (031). The renderer keeps one of these per scope; the main process lists the disk.

// The message prefix of a folder that is missing (main process FolderNotFoundError). Over IPC only the message survives,
// so the renderer tells "missing" from a transient read error by this prefix (062).
export const FOLDER_NOT_FOUND_PREFIX = 'Folder not found: ';

// One directory's read state. A directory is read only when it is expanded (lazy).
export type DirState =
  | { kind: 'loading' }
  | { kind: 'loaded'; entries: readonly FileEntryDto[] }
  | { kind: 'error'; reason: string };

// A visible row: an entry, or a child row that stands in for a folder's loading, empty or error state.
export type TreeRow =
  | { type: 'entry'; key: string; level: number; parent: string | null; entry: FileEntryDto; expanded: boolean }
  | { type: 'loading'; key: string; level: number; parent: string }
  | { type: 'empty'; key: string; level: number; parent: string }
  | { type: 'error'; key: string; level: number; parent: string; reason: string };

// The flattened visible rows: root entries, then the children of each expanded folder, in order.
// `dirs` holds the read state of each expanded folder by its path ('' is the root).
export function flattenRows(
  dirs: Readonly<Record<string, DirState | undefined>>,
  expanded: ReadonlySet<string>,
): TreeRow[] {
  const rows: TreeRow[] = [];
  const walk = (folder: string, level: number, parent: string | null): void => {
    const state = dirs[folder];
    if (state === undefined || state.kind === 'loading') {
      rows.push({ type: 'loading', key: `${folder}#loading`, level, parent: folder });
      return;
    }
    if (state.kind === 'error') {
      rows.push({ type: 'error', key: `${folder}#error`, level, parent: folder, reason: state.reason });
      return;
    }
    if (state.entries.length === 0 && level > 0) {
      rows.push({ type: 'empty', key: `${folder}#empty`, level, parent: folder });
      return;
    }
    for (const entry of state.entries) {
      const isOpen = entry.kind === 'directory' && expanded.has(entry.path);
      rows.push({ type: 'entry', key: entry.path, level, parent, entry, expanded: isOpen });
      if (isOpen) walk(entry.path, level + 1, entry.path);
    }
  };
  walk('', 1, null);
  return rows;
}

// Accessible name of a row (031 D7, D8): an ignored entry ends ", ignored by git", a symlink ", symbolic link".
export function entryAccessibleName(entry: FileEntryDto): string {
  const suffixes: string[] = [];
  if (entry.kind === 'symlink') suffixes.push('symbolic link');
  if (entry.ignored) suffixes.push('ignored by git');
  return suffixes.length === 0 ? entry.name : `${entry.name}, ${suffixes.join(', ')}`;
}

// Files are listed after folders; each group is case-insensitive alphabetical. The main process already sorts; this keeps
// a re-read or a test input in the same order.
export function sortEntries(entries: readonly FileEntryDto[]): FileEntryDto[] {
  return [...entries].sort((a, b) => {
    const aDir = a.kind === 'directory' ? 0 : 1;
    const bDir = b.kind === 'directory' ? 0 : 1;
    if (aDir !== bDir) return aDir - bDir;
    return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  });
}

// Path text inserted into the harness (031): absolute paths, each shell-quoted when it has a space or a shell special
// character, separated by single spaces, one trailing space. No `@`, no Enter.
const SAFE_PATH = /^[A-Za-z0-9_\/.,:+@%-]+$/;

export function quotePathForShell(absolutePath: string): string {
  if (SAFE_PATH.test(absolutePath)) return absolutePath;
  return `'${absolutePath.replace(/'/g, `'\\''`)}'`;
}

export function insertText(absolutePaths: readonly string[]): string {
  return absolutePaths.map(quotePathForShell).join(' ') + ' ';
}

// The app-specific drag type of a drag from session Files (031 D15): only this type shows the harness drop outline.
export const FILES_DRAG_TYPE = 'application/x-seh-files';

// A payload that is not a JSON array of strings yields no paths (the drop does nothing).
export function parseDraggedPaths(value: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return [];
  }
  return Array.isArray(parsed) ? parsed.filter((p): p is string => typeof p === 'string') : [];
}

// The harness pane accepts a drag from session Files (FILES_DRAG_TYPE) or an OS file drag (the standard 'Files' type, 041).
// Any other drag (text, links) is not accepted.
export function acceptsHarnessDrop(types: ArrayLike<string>): boolean {
  return Array.from(types).some((t) => t === FILES_DRAG_TYPE || t === 'Files' || t === ARTIFACT_DRAG_TYPE);
}

// The text a paste inserts for files on the clipboard (041 D6): the drop's format; null when there are none (the text route).
export function filePasteText(paths: readonly string[]): string | null {
  return paths.length > 0 ? insertText(paths) : null;
}

// Absolute paths of OS-dropped files (041). A File with no resolvable path (the resolver throws or gives '') is skipped,
// so the rest still insert.
export function osFilePaths(files: ArrayLike<File>, resolve: (file: File) => string): string[] {
  const paths: string[] = [];
  for (const file of Array.from(files)) {
    try {
      const path = resolve(file);
      if (path !== '') paths.push(path);
    } catch {
      // not a local file: skipped
    }
  }
  return paths;
}
