import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_HIDDEN_PATTERNS,
  FolderNotFoundError,
  PathOutsideRootError,
  hiddenPatternsFrom,
  isHiddenPath,
  listDirectory,
  resolveInsideRoot,
  searchFiles,
} from '../../src/main/files/fileTree';

let root: string;

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'seh-files-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function touch(rel: string): void {
  const abs = path.join(root, rel);
  mkdirSync(path.dirname(abs), { recursive: true });
  writeFileSync(abs, '');
}

describe('hidden paths', () => {
  it('matches a pattern without a slash against the name at any depth', () => {
    expect(isHiddenPath('node_modules', ['node_modules'])).toBe(true);
    expect(isHiddenPath('pkg/node_modules', ['node_modules'])).toBe(true);
    expect(isHiddenPath('pkg/src', ['node_modules'])).toBe(false);
  });

  it('matches a pattern with a slash against the path from the root only', () => {
    expect(isHiddenPath('build/out', ['build/out'])).toBe(true);
    expect(isHiddenPath('other/build/out', ['build/out'])).toBe(false);
  });

  it('supports * and ? within a segment', () => {
    expect(isHiddenPath('report.log', ['*.log'])).toBe(true);
    expect(isHiddenPath('a.txt', ['?.txt'])).toBe(true);
    expect(isHiddenPath('ab.txt', ['?.txt'])).toBe(false);
  });

  it('uses .git as the default list and falls back to it for a bad stored value', () => {
    expect(DEFAULT_HIDDEN_PATTERNS).toEqual(['.git']);
    expect(hiddenPatternsFrom(undefined)).toEqual(['.git']);
    expect(hiddenPatternsFrom('x')).toEqual(['.git']);
    expect(hiddenPatternsFrom([])).toEqual([]);
    expect(hiddenPatternsFrom(['  node_modules ', '', 3])).toEqual(['node_modules']);
  });
});

describe('path guard', () => {
  it('resolves a relative path inside the root', () => {
    expect(resolveInsideRoot(root, 'src/a')).toBe(path.join(root, 'src', 'a'));
  });

  it('refuses a path that climbs out of the root, an absolute path and a NUL byte', () => {
    expect(() => resolveInsideRoot(root, '../etc')).toThrow(PathOutsideRootError);
    expect(() => resolveInsideRoot(root, 'a/../../x')).toThrow(PathOutsideRootError);
    expect(() => resolveInsideRoot(root, '/etc')).toThrow(PathOutsideRootError);
    expect(() => resolveInsideRoot(root, 'a\0b')).toThrow(PathOutsideRootError);
  });

  it('refuses to enter a symbolic link that points outside the root', async () => {
    const outside = mkdtempSync(path.join(tmpdir(), 'seh-outside-'));
    try {
      writeFileSync(path.join(outside, 'x.txt'), '');
      symlinkSync(outside, path.join(root, 'link'));
      await expect(listDirectory(root, 'link', [])).rejects.toBeInstanceOf(PathOutsideRootError);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });
});

describe('listDirectory', () => {
  it('lists directories first, then files, case-insensitively, and shows dotfiles', async () => {
    mkdirSync(path.join(root, 'beta'));
    mkdirSync(path.join(root, 'Alpha'));
    touch('zeta.txt');
    touch('Apple.txt');
    touch('.hidden');
    const entries = await listDirectory(root, '', []);
    expect(entries.map((e) => e.name)).toEqual(['Alpha', 'beta', '.hidden', 'Apple.txt', 'zeta.txt']);
    expect(entries.find((e) => e.name === 'Alpha')?.kind).toBe('directory');
    expect(entries.find((e) => e.name === 'Apple.txt')?.path).toBe('Apple.txt');
  });

  it('does not list hidden entries or their contents, and lists a folder given with a trailing or leading ./', async () => {
    touch('.git/HEAD');
    touch('node_modules/pkg/index.js');
    touch('src/app.ts');
    const rootEntries = await listDirectory(root, '', ['.git', 'node_modules']);
    expect(rootEntries.map((e) => e.name)).toEqual(['src']);
    const src = await listDirectory(root, 'src', ['.git', 'node_modules']);
    expect(src.map((e) => e.path)).toEqual(['src/app.ts']);
    const dotted = await listDirectory(root, './src/', ['.git', 'node_modules']);
    expect(dotted.map((e) => e.path)).toEqual(['src/app.ts']);
  });

  it('shows a symbolic link as a symlink entry and does not expand it', async () => {
    const target = mkdtempSync(path.join(tmpdir(), 'seh-target-'));
    try {
      writeFileSync(path.join(target, 'inside.txt'), '');
      symlinkSync(target, path.join(root, 'link'));
      const entries = await listDirectory(root, '', []);
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({ name: 'link', kind: 'symlink' });
      await expect(listDirectory(root, 'link', [])).rejects.toBeInstanceOf(PathOutsideRootError);
    } finally {
      rmSync(target, { recursive: true, force: true });
    }
  });

  it('reports a missing root as a folder-not-found error naming the path', async () => {
    const gone = path.join(root, 'gone');
    await expect(listDirectory(gone, '', [])).rejects.toBeInstanceOf(FolderNotFoundError);
    await expect(listDirectory(gone, '', [])).rejects.toThrow(`Folder not found: ${gone}`);
  });

  it('marks git-ignored entries and keeps dotfiles that are not ignored visible and unmarked', async () => {
    execFileGit(['init', '-q']);
    writeFileSync(path.join(root, '.gitignore'), 'build.log\n');
    touch('build.log');
    touch('.github/workflows/ci.yml');
    const entries = await listDirectory(root, '', []);
    const byName = Object.fromEntries(entries.map((e) => [e.name, e.ignored]));
    expect(byName['build.log']).toBe(true);
    expect(byName['.github']).toBe(false);
    expect(byName['.gitignore']).toBe(false);
  });

  it('marks nothing as ignored outside a git repository', async () => {
    touch('build.log');
    const entries = await listDirectory(root, '', []);
    expect(entries.every((e) => e.ignored === false)).toBe(true);
  });
});

function execFileGit(args: string[]): void {
  execFileSync('git', ['-C', root, ...args], { stdio: 'ignore' });
}

describe('searchFiles', () => {
  const found = async (query: string, patterns: readonly string[] = ['.git'], limit?: number) => {
    const result = await searchFiles(root, query, patterns, undefined, limit);
    return {
      matched: result.entries.filter((e) => e.matched).map((e) => e.path).sort(),
      parents: result.entries.filter((e) => !e.matched).map((e) => e.path).sort(),
      ignored: result.entries.filter((e) => e.ignored).map((e) => e.path).sort(),
      truncated: result.truncated,
    };
  };

  it('finds names at any depth with their parents, by path only for a query with a slash, hidden entries left out', async () => {
    touch('a/b/Needle.ts');
    touch('needle/other.ts');
    touch('skip/needle.md');
    expect(await found('NEEDLE', ['skip'])).toEqual({ matched: ['a/b/Needle.ts', 'needle'], parents: ['a', 'a/b'], ignored: [], truncated: false });
    expect((await found('b/nee')).matched).toEqual(['a/b/Needle.ts']);
    expect((await found('  ')).matched).toEqual([]);
  });

  it('finds an ignored folder and an ignored file, not the folder contents, also in a nested repository with a non-ASCII name', async () => {
    execFileGit(['init', '-q']);
    writeFileSync(path.join(root, '.gitignore'), 'out-key/\nżółw-key.txt\n');
    touch('out-key/inner-key.txt');
    touch('żółw-key.txt');
    mkdirSync(path.join(root, 'sub'));
    execFileSync('git', ['init', '-q'], { cwd: path.join(root, 'sub') });
    writeFileSync(path.join(root, 'sub', '.gitignore'), 'own-key.txt\n');
    touch('sub/own-key.txt');
    const result = await found('key');
    expect(result.matched).toEqual(['out-key', 'sub/own-key.txt', 'żółw-key.txt'].sort());
    expect(result.ignored).toEqual(['out-key', 'sub/own-key.txt', 'żółw-key.txt'].sort());
  });

  it('finds a symbolic link and never enters it', async () => {
    touch('real/target.txt');
    symlinkSync(path.join(root, 'real'), path.join(root, 'link-target'));
    expect((await found('target')).matched).toEqual(['link-target', 'real/target.txt']);
  });

  it('cuts the list at the limit, nearest the root first, and says so only when more match', async () => {
    touch('deep/x1.txt');
    touch('x2.txt');
    touch('x3.txt');
    expect(await found('txt', [], 2)).toMatchObject({ matched: ['x2.txt', 'x3.txt'], truncated: true });
    expect((await found('txt', [], 3)).truncated).toBe(false);
  });

  it('answers with nothing when stopped, and fails for a missing root', async () => {
    touch('x.txt');
    expect((await searchFiles(root, 'x', [], () => true)).entries).toEqual([]);
    await expect(searchFiles(path.join(root, 'gone'), 'x', [])).rejects.toThrow('Folder not found');
  });
});
