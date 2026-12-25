import { describe, expect, it } from 'vitest';
import type { FileEntryDto } from '../../src/shared/api';
import { entryAccessibleName, flattenRows, insertText, quotePathForShell, rowMark, sortEntries, treeMarks, type DirState } from '../../src/renderer/files/filesModel';
import { patternError } from '../../src/shared/filesSettings';

function entry(name: string, kind: FileEntryDto['kind'], extra: Partial<FileEntryDto> = {}): FileEntryDto {
  return { name, path: name, absolutePath: `/root/${name}`, kind, ignored: false, ...extra };
}

describe('flattenRows (031 tree rows)', () => {
  it('shows root entries and no children of a folder that is not expanded', () => {
    const dirs: Record<string, DirState> = { '': { kind: 'loaded', entries: [entry('src', 'directory'), entry('a.txt', 'file')] } };
    const rows = flattenRows(dirs, new Set());
    expect(rows.map((r) => (r.type === 'entry' ? r.entry.name : r.type))).toEqual(['src', 'a.txt']);
  });

  it('places the children of an expanded folder right after it, one level deeper', () => {
    const src = entry('src', 'directory');
    const dirs: Record<string, DirState> = {
      '': { kind: 'loaded', entries: [src, entry('z.txt', 'file')] },
      src: { kind: 'loaded', entries: [entry('app.ts', 'file')] },
    };
    const rows = flattenRows(dirs, new Set(['src']));
    expect(rows.map((r) => [r.type, r.level])).toEqual([['entry', 1], ['entry', 2], ['entry', 1]]);
  });

  it('shows a loading row while an expanded folder is being read, and an error row with its reason', () => {
    const dirs: Record<string, DirState> = {
      '': { kind: 'loaded', entries: [entry('a', 'directory'), entry('b', 'directory')] },
      a: { kind: 'loading' },
      b: { kind: 'error', reason: 'Permission denied' },
    };
    const rows = flattenRows(dirs, new Set(['a', 'b']));
    expect(rows.filter((r) => r.type !== 'entry')).toEqual([
      { type: 'loading', key: 'a#loading', level: 2, parent: 'a' },
      { type: 'error', key: 'b#error', level: 2, parent: 'b', reason: 'Permission denied' },
    ]);
  });

  it('shows an empty row for an empty folder', () => {
    const dirs: Record<string, DirState> = {
      '': { kind: 'loaded', entries: [entry('empty', 'directory')] },
      empty: { kind: 'loaded', entries: [] },
    };
    const rows = flattenRows(dirs, new Set(['empty']));
    expect(rows[1]).toMatchObject({ type: 'empty', level: 2, parent: 'empty' });
  });

  it('never expands a symbolic link even when its path is in the expanded set', () => {
    const dirs: Record<string, DirState> = { '': { kind: 'loaded', entries: [entry('link', 'symlink')] }, link: { kind: 'loaded', entries: [entry('x', 'file')] } };
    const rows = flattenRows(dirs, new Set(['link']));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ type: 'entry', expanded: false });
  });
});

describe('accessible names and ordering', () => {
  it('ends an ignored entry with ", ignored by git" and a symlink with ", symbolic link"', () => {
    expect(entryAccessibleName(entry('build.log', 'file', { ignored: true }))).toBe('build.log, ignored by git');
    expect(entryAccessibleName(entry('link', 'symlink'))).toBe('link, symbolic link');
    expect(entryAccessibleName(entry('a.txt', 'file'))).toBe('a.txt');
  });

  it('sorts folders first, then files, case-insensitively, keeping dotfiles with the rest', () => {
    const sorted = sortEntries([entry('zeta', 'file'), entry('.env', 'file'), entry('Beta', 'directory'), entry('alpha', 'directory'), entry('Apple', 'file')]);
    expect(sorted.map((e) => e.name)).toEqual(['alpha', 'Beta', '.env', 'Apple', 'zeta']);
  });
});

describe('path insertion text (031)', () => {
  it('quotes a path only when it has a space or a shell special character', () => {
    expect(quotePathForShell('/abs/src')).toBe('/abs/src');
    expect(quotePathForShell('/abs/a b.txt')).toBe("'/abs/a b.txt'");
    expect(quotePathForShell("/abs/it's")).toBe("'/abs/it'\\''s'");
    expect(quotePathForShell('/abs/$HOME')).toBe("'/abs/$HOME'");
  });

  it('joins absolute paths with single spaces and one trailing space, with no @ and no newline', () => {
    expect(insertText(['/abs/a b.txt', '/abs/src'])).toBe("'/abs/a b.txt' /abs/src ");
    expect(insertText(['/abs/one'])).toBe('/abs/one ');
    expect(insertText(['/abs/one'])).not.toMatch(/[@\n\r]/);
  });
});

describe('hidden-path pattern validation (031 D19)', () => {
  it('rejects an empty and a duplicate pattern with the spec wording, and accepts a new one', () => {
    expect(patternError('   ', ['.git'])).toBe('empty');
    expect(patternError(' .git ', ['.git'])).toBe('duplicate');
    expect(patternError('node_modules', ['.git'])).toBeNull();
  });
});

describe('change marks (106)', () => {
  const file = (path: string, kind: FileEntryDto['kind'] = 'file', ignored = false): FileEntryDto => ({
    name: path.slice(path.lastIndexOf('/') + 1),
    path,
    absolutePath: `/r/${path}`,
    kind,
    ignored,
  });
  const marks = treeMarks({
    comparison: { view: 'all', base: null, commit: null },
    defaultBase: 'refs/remotes/origin/dev',
    entries: [
      { path: 'src/a.ts', letter: 'M' },
      { path: 'src/deep/b.ts', letter: 'M' },
      { path: 'src/deep/er/c.ts', letter: 'M' },
      { path: 'src/deep/er/gone.ts', letter: 'D' },
      { path: 'src-old/x.ts', letter: 'A' },
      { path: 'vendor/nested', letter: 'U' },
      { path: 'zaż.txt', letter: 'R' },
    ],
  });

  it('counts a folder at any depth, deleted apart, without its prefix neighbour', () => {
    expect(rowMark(marks, file('src', 'directory'))).toEqual({ kind: 'folder', text: '4', tooltip: '3 changed, 1 deleted (vs origin/dev)', spoken: '4 changes' });
    expect(rowMark(marks, file('src-old', 'directory'))).toEqual({ kind: 'folder', text: '1', tooltip: '1 changed (vs origin/dev)', spoken: '1 change' });
    expect(rowMark(marks, file('other', 'directory'))).toBeNull();
  });

  it('leaves a zero part out and marks an existing file listed as deleted', () => {
    const gone = treeMarks({ comparison: { view: 'uncommitted', base: null, commit: null }, defaultBase: null, entries: [{ path: 'd/back.txt', letter: 'D' }] });
    expect(rowMark(gone, file('d', 'directory'))?.tooltip).toBe('1 deleted (Uncommitted)');
    expect(rowMark(gone, file('d/back.txt'))).toEqual({ kind: 'file', text: 'D', tooltip: 'Deleted (Uncommitted)', spoken: 'deleted' });
  });

  it('counts a change of the folder itself', () => {
    expect(rowMark(marks, file('vendor/nested', 'directory'))?.text).toBe('1');
    expect(rowMark(marks, file('vendor', 'directory'))?.text).toBe('1');
  });

  it('gives a file its letter, also when the disk has a decomposed name', () => {
    expect(rowMark(marks, file('src/a.ts'))).toEqual({ kind: 'file', text: 'M', tooltip: 'Modified (vs origin/dev)', spoken: 'modified' });
    expect(rowMark(marks, file('zaż.txt'.normalize('NFD')))?.text).toBe('R');
    expect(rowMark(marks, file('src/clean.ts'))).toBeNull();
    expect(rowMark(null, file('src/a.ts'))).toBeNull();
  });

  it('ends the accessible name with the status', () => {
    const entry = file('src/a.ts', 'symlink', true);
    expect(entryAccessibleName(entry, rowMark(marks, entry))).toBe('a.ts, symbolic link, ignored by git, modified');
  });
});
