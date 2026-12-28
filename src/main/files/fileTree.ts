import { execFile } from 'node:child_process';
import { lstat, readdir } from 'node:fs/promises';
import path from 'node:path';
import { DEFAULT_HIDDEN_PATTERN_LIST, hiddenPatternsFrom } from '../../shared/filesSettings';
import { inSehRepository } from '../seh/sehDirectory';
import { FILE_SEARCH_LIMIT, nameMatches, normalizeQuery } from '../../shared/textSearch';

export { DEFAULT_HIDDEN_PATTERN_LIST as DEFAULT_HIDDEN_PATTERNS, hiddenPatternsFrom };

// Read-only directory listing for the Files pane (031). Only the main process reads the disk; the renderer gets the
// entry contract below and never a general filesystem handle. Nothing here writes, and file contents are never read.

export type FileEntryKind = 'file' | 'directory' | 'symlink';

// The entry contract a later preview reads from (031 architectural decisions): not tied to the tree component.
export interface FileEntry {
  name: string;
  // Path relative to the scope root, with `/` separators. Empty string is the root itself.
  path: string;
  absolutePath: string;
  kind: FileEntryKind;
  // Matched by `git check-ignore` (dimmed in the tree). Always false outside a git repository.
  ignored: boolean;
}


// The root directory is gone or is not a directory: the renderer shows "Folder not found: <path>".
export class FolderNotFoundError extends Error {
  constructor(readonly folder: string) {
    super(`Folder not found: ${folder}`);
    this.name = 'FolderNotFoundError';
  }
}

// The file to preview does not exist, is not a regular file, or is hidden by the hidden-pattern setting.
export class FileNotFoundError extends Error {
  constructor(readonly file: string) {
    super(`File not found: ${file}`);
    this.name = 'FileNotFoundError';
  }
}

// A path that is not inside the root, or goes through a symbolic link: refused by the main process.
export class PathOutsideRootError extends Error {
  constructor(readonly relPath: string) {
    super(`Path is outside the folder: ${relPath}`);
    this.name = 'PathOutsideRootError';
  }
}

// Glob → RegExp for the hidden-path patterns: `**` any text, `*` any text within a segment, `?` one character.
function globToRegExp(glob: string): RegExp {
  let out = '';
  for (let i = 0; i < glob.length; i += 1) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      out += '.*';
      i += 1;
    } else if (c === '*') {
      out += '[^/]*';
    } else if (c === '?') {
      out += '[^/]';
    } else {
      out += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${out}$`);
}

// A pattern without `/` matches an entry name at any depth; a pattern with `/` matches the path from the root.
export function isHiddenPath(relPath: string, patterns: readonly string[]): boolean {
  const name = relPath.slice(relPath.lastIndexOf('/') + 1);
  return patterns.some((pattern) => {
    if (pattern === '') return false;
    const target = pattern.includes('/') ? relPath : name;
    return globToRegExp(pattern.replace(/^\/+/, '')).test(target);
  });
}


// A relative path from the renderer: a string, no NUL, not absolute. `..` segments are resolved and then checked.
export function resolveInsideRoot(root: string, relPath: string): string {
  if (typeof relPath !== 'string' || relPath.includes('\0') || path.isAbsolute(relPath)) {
    throw new PathOutsideRootError(String(relPath));
  }
  const absolute = path.resolve(root, relPath);
  const back = path.relative(root, absolute);
  if (back === '..' || back.startsWith(`..${path.sep}`) || path.isAbsolute(back)) {
    throw new PathOutsideRootError(relPath);
  }
  return absolute;
}

// Refuses a path whose existing segments include a symbolic link: a link is shown, never entered (031).
async function assertNoSymlinkOnPath(root: string, absolute: string): Promise<void> {
  const rel = path.relative(root, absolute);
  if (rel === '') return;
  let current = root;
  for (const segment of rel.split(path.sep)) {
    current = path.join(current, segment);
    let st;
    try {
      st = await lstat(current);
    } catch {
      return; // a missing segment is reported by the directory read itself
    }
    if (st.isSymbolicLink()) throw new PathOutsideRootError(path.relative(root, absolute));
  }
}

// The absolute path of a folder that may be listed or watched: inside the root, no symbolic link on the way, and a
// directory that exists. Throws the same errors as listDirectory.
export async function resolveListableDirectory(root: string, relPath: string): Promise<string> {
  const absolute = resolveInsideRoot(root, relPath);
  await assertNoSymlinkOnPath(root, absolute);
  let st;
  try {
    st = await lstat(absolute);
  } catch {
    throw new FolderNotFoundError(absolute);
  }
  if (!st.isDirectory()) throw new FolderNotFoundError(absolute);
  return absolute;
}

// The file that may be previewed: inside the root, no symbolic link on the way, and a regular file that exists.
export async function resolveReadableFile(root: string, relPath: string): Promise<string> {
  const absolute = resolveInsideRoot(root, relPath);
  await assertNoSymlinkOnPath(root, absolute);
  let st;
  try {
    st = await lstat(absolute);
  } catch {
    throw new FileNotFoundError(absolute);
  }
  if (st.isSymbolicLink()) throw new PathOutsideRootError(relPath);
  if (!st.isFile()) throw new FileNotFoundError(absolute);
  return absolute;
}

// True when the path or any of its parent segments matches a hidden pattern: such an entry is not in the tree (031).
export function isHiddenAnywhere(relPath: string, patterns: readonly string[]): boolean {
  const segments = relPath.split('/').filter((seg) => seg !== '');
  for (let i = 1; i <= segments.length; i += 1) {
    if (isHiddenPath(segments.slice(0, i).join('/'), patterns)) return true;
  }
  return false;
}

// Git's view of the ignored entries of one directory, batched on stdin. Any git failure means "not ignored".
export async function gitIgnoredNames(directory: string, relPaths: readonly string[]): Promise<Set<string>> {
  // Nothing is dimmed by the rules of a seh directory's own repository (110).
  if (relPaths.length === 0 || (await inSehRepository(directory))) return new Set();
  return new Promise((resolve) => {
    const child = execFile(
      'git',
      // NUL in and out: a name is never quoted (120).
      ['-C', directory, 'check-ignore', '--stdin', '-z'],
      { timeout: 10_000, maxBuffer: 16 * 1024 * 1024 },
      (err, stdout) => {
        // Exit 1 means nothing matched; other failures (not a repository, git missing) also mean nothing is dimmed.
        if (err) {
          resolve(new Set());
          return;
        }
        resolve(new Set(stdout.split('\0').filter((name) => name !== '')));
      },
    );
    child.on('error', () => resolve(new Set()));
    child.stdin?.on('error', () => undefined);
    child.stdin?.end(`${relPaths.join('\0')}\0`);
  });
}

// Lists one directory of a scope. Directories are read only when the renderer asks (lazy). Order: directories first,
// then files and symlinks, each case-insensitive alphabetical.
export async function listDirectory(
  root: string,
  relPath: string,
  patterns: readonly string[],
): Promise<FileEntry[]> {
  const absolute = resolveInsideRoot(root, relPath);
  await assertNoSymlinkOnPath(root, absolute);
  let st;
  try {
    st = await lstat(absolute);
  } catch {
    throw new FolderNotFoundError(absolute);
  }
  if (!st.isDirectory()) throw new FolderNotFoundError(absolute);

  // Normalised relative prefix (no `./`, no doubled or trailing separators) so entry paths keep the contract.
  const prefix = path.relative(root, absolute).split(path.sep).filter((seg) => seg !== '').join('/');
  const dirents = await readdir(absolute, { withFileTypes: true });
  const visible: { name: string; path: string; kind: FileEntryKind }[] = [];
  for (const dirent of dirents) {
    const rel = prefix === '' ? dirent.name : `${prefix}/${dirent.name}`;
    if (isHiddenPath(rel, patterns)) continue;
    const kind: FileEntryKind = dirent.isSymbolicLink() ? 'symlink' : dirent.isDirectory() ? 'directory' : 'file';
    visible.push({ name: dirent.name, path: rel, kind });
  }

  const ignored = await gitIgnoredNames(absolute, visible.map((v) => v.name));
  const entries: FileEntry[] = visible.map((v) => ({
    name: v.name,
    path: v.path,
    absolutePath: path.join(absolute, v.name),
    kind: v.kind,
    ignored: ignored.has(v.name),
  }));

  return entries.sort(byTreeOrder);
}

function byTreeOrder(a: FileEntry, b: FileEntry): number {
  const aDir = a.kind === 'directory' ? 0 : 1;
  const bDir = b.kind === 'directory' ? 0 : 1;
  if (aDir !== bDir) return aDir - bDir;
  return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
}

// Folders read at the same time by a search.
const SEARCH_BATCH = 16;

export interface FileSearch {
  // The matches and the folders on the way to them, in the order of the tree within one folder.
  entries: (FileEntry & { matched: boolean })[];
  // More than FILE_SEARCH_LIMIT entries match.
  truncated: boolean;
}

interface Found {
  name: string;
  path: string;
  kind: FileEntryKind;
}

// A folder to read, with the nearest folder above it (or itself) whose repository decides what is ignored in it.
interface Level {
  path: string;
  base: string;
}

// Searches the names of the whole directory (120), level by level, so the matches nearest the root come first when the
// list is cut. Hidden entries are left out, a symbolic link is never entered, and an ignored folder is found but not
// entered. A folder below the root that cannot be read is skipped.
export async function searchFiles(
  root: string,
  search: string,
  patterns: readonly string[],
  aborted: () => boolean = () => false,
  limit = FILE_SEARCH_LIMIT,
): Promise<FileSearch> {
  const query = normalizeQuery(search);
  const none: FileSearch = { entries: [], truncated: false };
  if (query === '') return none;
  await resolveListableDirectory(root, '');
  const folders = new Map<string, FileEntry>();
  const results = new Map<string, FileEntry & { matched: boolean }>();
  let count = 0;
  let level: Level[] = [{ path: '', base: '' }];

  const addFolder = (folder: string): void => {
    if (folder === '' || results.has(folder)) return;
    const entry = folders.get(folder);
    if (entry === undefined) return;
    addFolder(folder.slice(0, Math.max(0, folder.lastIndexOf('/'))));
    results.set(folder, { ...entry, matched: false });
  };

  while (level.length > 0) {
    // Entries of this level by the repository that judges them.
    const byBase = new Map<string, Found[]>();
    const nextBase = new Map<string, string>();
    for (let i = 0; i < level.length; i += SEARCH_BATCH) {
      if (aborted()) return none;
      const batch = level.slice(i, i + SEARCH_BATCH);
      const read = await Promise.all(
        batch.map(async ({ path: folder, base }) => {
          try {
            return { folder, base, dirents: await readdir(path.join(root, folder), { withFileTypes: true }) };
          } catch (err) {
            if (folder === '') throw err;
            return { folder, base, dirents: [] };
          }
        }),
      );
      for (const { folder, base, dirents } of read) {
        // A folder with its own `.git` judges what is inside it.
        const own = dirents.some((d) => d.name === '.git') ? folder : base;
        for (const dirent of dirents) {
          const rel = folder === '' ? dirent.name : `${folder}/${dirent.name}`;
          if (isHiddenPath(rel, patterns)) continue;
          const kind: FileEntryKind = dirent.isSymbolicLink() ? 'symlink' : dirent.isDirectory() ? 'directory' : 'file';
          // Only folders (to know which to enter) and matches are asked about.
          if (kind !== 'directory' && !nameMatches(dirent.name, rel, query)) continue;
          const list = byBase.get(own) ?? [];
          list.push({ name: dirent.name, path: rel, kind });
          byBase.set(own, list);
          if (kind === 'directory') nextBase.set(rel, own);
        }
      }
    }

    const found: FileEntry[] = [];
    for (const [base, list] of byBase) {
      if (aborted()) return none;
      const relative = (p: string): string => (base === '' ? p : p.slice(base.length + 1));
      const ignored = await gitIgnoredNames(path.join(root, base), list.map((f) => relative(f.path)));
      for (const f of list) found.push({ ...f, absolutePath: path.join(root, f.path), ignored: ignored.has(relative(f.path)) });
    }
    found.sort((a, b) => a.path.localeCompare(b.path));

    level = [];
    for (const entry of found) {
      if (entry.kind === 'directory') {
        folders.set(entry.path, entry);
        if (!entry.ignored) level.push({ path: entry.path, base: nextBase.get(entry.path) ?? '' });
      }
      if (!nameMatches(entry.name, entry.path, query)) continue;
      if (count === limit) return { entries: [...results.values()].sort(byTreeOrder), truncated: true };
      count += 1;
      addFolder(entry.path.slice(0, Math.max(0, entry.path.lastIndexOf('/'))));
      const known = results.get(entry.path);
      if (known) known.matched = true;
      else results.set(entry.path, { ...entry, matched: true });
    }
  }
  return { entries: [...results.values()].sort(byTreeOrder), truncated: false };
}
