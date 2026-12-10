import type { FileEntryDto } from '../../shared/api';

// The directory "Open in terminal" (046) targets: a directory is itself; a file is the directory that contains it.
// Paths are POSIX (Windows is out of v1), so the parent is the text before the last '/'.
export function terminalDirectoryOf(entry: Pick<FileEntryDto, 'kind' | 'absolutePath'>): string {
  if (entry.kind === 'directory') return entry.absolutePath;
  const slash = entry.absolutePath.lastIndexOf('/');
  return slash <= 0 ? '/' : entry.absolutePath.slice(0, slash);
}

// The line typed into a running shell (046 Q1): `cd` to the directory, its single-quoted path with each ' written as '\'',
// then Enter. Single quotes stop every expansion, so spaces, apostrophes and other characters reach cd unchanged.
export function cdCommandFor(directory: string): string {
  return `cd -- '${directory.replace(/'/g, `'\\''`)}'\r`;
}
