import type { FileEntryDto, FileSearchDto } from '../../shared/api';
import type { ChangeLetter, ChangeMarksDto } from '../../shared/changes';
import { ARTIFACT_DRAG_TYPE } from '../../shared/artifacts';
import { joinInserted } from '../../shared/fileReference';
import { quotePathForShell } from '../../shared/shellQuote';
import { comparisonText } from '../changes/compareText';
import { STRINGS } from '../projects/strings';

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

// The rows of a search (120): the matches under their folders, which are open. A folder matched by name, and every
// folder inside one, shows its whole listing from `dirs` when open. `toggled` holds the user's choices for this query.
// `listed` are the open folders whose whole listing the rows need.
export function searchRows(
  result: FileSearchDto,
  dirs: Readonly<Record<string, DirState | undefined>>,
  toggled: Readonly<Record<string, boolean>>,
): { rows: TreeRow[]; matched: Set<string>; listed: string[] } {
  const children = new Map<string, FileEntryDto[]>();
  const matched = new Set<string>();
  for (const { matched: isMatch, ...entry } of result.entries) {
    const folder = entry.path.slice(0, Math.max(0, entry.path.lastIndexOf('/')));
    const list = children.get(folder) ?? [];
    list.push(entry);
    children.set(folder, list);
    if (isMatch) matched.add(entry.path);
  }
  const rows: TreeRow[] = [];
  const listed: string[] = [];
  const walk = (folder: string, level: number, parent: string | null, whole: boolean): void => {
    let entries: readonly FileEntryDto[] = children.get(folder) ?? [];
    if (whole) {
      listed.push(folder);
      const state = dirs[folder];
      if (state === undefined || state.kind === 'loading') {
        rows.push({ type: 'loading', key: `${folder}#loading`, level, parent: folder });
        return;
      }
      if (state.kind === 'error') {
        rows.push({ type: 'error', key: `${folder}#error`, level, parent: folder, reason: state.reason });
        return;
      }
      if (state.entries.length === 0) {
        rows.push({ type: 'empty', key: `${folder}#empty`, level, parent: folder });
        return;
      }
      entries = state.entries;
    }
    for (const entry of entries) {
      const open = entry.kind === 'directory' && (toggled[entry.path] ?? children.has(entry.path));
      rows.push({ type: 'entry', key: entry.path, level, parent, entry, expanded: open });
      if (open) walk(entry.path, level + 1, entry.path, whole || matched.has(entry.path));
    }
  };
  walk('', 1, null, false);
  return { rows, matched, listed };
}

// The change marks of the tree (106), by path relative to the root. Paths are NFC: git composes names on macOS, the disk
// may not.
export interface TreeMarks {
  files: ReadonlyMap<string, ChangeLetter>;
  // Changes at any depth inside a folder, and a change of the folder itself (submodule, nested repository). Computed from
  // the whole list, so collapsed and hidden content counts.
  folders: ReadonlyMap<string, { changed: number; deleted: number }>;
  // The comparison shown, in the words of the Changes tab.
  comparison: string;
}

export function treeMarks(dto: ChangeMarksDto): TreeMarks {
  const files = new Map<string, ChangeLetter>();
  const folders = new Map<string, { changed: number; deleted: number }>();
  for (const entry of dto.entries) {
    const path = entry.path.normalize('NFC');
    files.set(path, entry.letter);
    const segments = path.split('/');
    for (let depth = 1; depth <= segments.length; depth += 1) {
      const folder = segments.slice(0, depth).join('/');
      const count = folders.get(folder) ?? { changed: 0, deleted: 0 };
      if (entry.letter === 'D') count.deleted += 1;
      else count.changed += 1;
      folders.set(folder, count);
    }
  }
  return { files, folders, comparison: comparisonText(dto.comparison, dto.defaultBase) };
}

// What one row shows: the chip's text and tooltip, and the last part of the row's accessible name.
export interface RowMark {
  kind: 'file' | 'folder';
  text: string;
  tooltip: string;
  spoken: string;
}

export function rowMark(marks: TreeMarks | null, entry: FileEntryDto): RowMark | null {
  if (marks === null) return null;
  const path = entry.path.normalize('NFC');
  if (entry.kind === 'directory') {
    const count = marks.folders.get(path);
    if (count === undefined) return null;
    const total = count.changed + count.deleted;
    const parts = [
      ...(count.changed > 0 ? [STRINGS.files.changed(count.changed)] : []),
      ...(count.deleted > 0 ? [STRINGS.files.deleted(count.deleted)] : []),
    ];
    return { kind: 'folder', text: String(total), tooltip: `${parts.join(', ')} (${marks.comparison})`, spoken: STRINGS.files.changes(total) };
  }
  const letter = marks.files.get(path);
  if (letter === undefined) return null;
  const status = STRINGS.changes.statusLabel[letter];
  return { kind: 'file', text: letter, tooltip: `${status} (${marks.comparison})`, spoken: status.toLowerCase() };
}

// Accessible name of a row (031 D7, D8): an ignored entry ends ", ignored by git", a symlink ", symbolic link". A marked
// row ends with its status or number of changes (106).
export function entryAccessibleName(entry: FileEntryDto, mark: RowMark | null = null): string {
  const suffixes: string[] = [];
  if (entry.kind === 'symlink') suffixes.push('symbolic link');
  if (entry.ignored) suffixes.push('ignored by git');
  if (mark !== null) suffixes.push(mark.spoken);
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

// Plain path text for the harness (031): absolute paths, each shell-quoted when it has a space or a shell special
// character, separated by single spaces, one trailing space, no Enter. Since 105 only for a drop with the plain-path key
// and when the main process gives no text (harnessPaths.ts).
export { quotePathForShell };

export function insertText(absolutePaths: readonly string[]): string {
  return joinInserted(absolutePaths.map(quotePathForShell));
}

// The app-specific drag type of a drag from session Files (031 D15): only this type shows the harness drop outline.
export const FILES_DRAG_TYPE = 'application/x-seh-files';

// A drag of a task whose prompt is kept in its tracker (127): a line of text, not a file.
export const LINE_DRAG_TYPE = 'application/x-seh-line';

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
  return Array.from(types).some((t) => t === FILES_DRAG_TYPE || t === LINE_DRAG_TYPE || t === 'Files' || t === ARTIFACT_DRAG_TYPE);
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
