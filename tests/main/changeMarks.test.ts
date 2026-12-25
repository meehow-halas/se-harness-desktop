import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { registerChangesIpc } from '../../src/main/changes/ipc';
import { readChangeMarks, readChanges } from '../../src/main/changes/gitChanges';
import { IPC } from '../../src/shared/api';
import type { ChangeMarksDto, ComparisonDto } from '../../src/shared/changes';

// 106: the light read behind the marks of the Files tree, against real repositories.

let base: string;
let repo: string;

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', ['-C', cwd, '-c', 'user.email=t@t', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', '-c', 'protocol.file.allow=always', ...args], { encoding: 'utf8' });
}

function write(rel: string, text: string, root: string = repo): void {
  mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  writeFileSync(path.join(root, rel), text);
}

function commit(message: string): string {
  git(repo, 'add', '-A');
  git(repo, 'commit', '-qm', message);
  return git(repo, 'rev-parse', 'HEAD').trim();
}

const letters = (marks: ChangeMarksDto | null): Record<string, string> => Object.fromEntries((marks?.entries ?? []).map((e) => [e.path, e.letter]));

const ALL: ComparisonDto = { view: 'all', base: null, commit: null };

beforeEach(() => {
  base = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'seh-marks-')));
  repo = path.join(base, 'repo');
  mkdirSync(repo);
  git(repo, 'init', '-q', '-b', 'main');
});

afterEach(() => rmSync(base, { recursive: true, force: true }));

describe('readChangeMarks', () => {
  it('gives the letters of the Changes list, renames at the new path only', async () => {
    write('modified.txt', 'one\n');
    write('old.txt', 'a long enough text to be found again as a rename\n');
    write('conflict.txt', 'base\n');
    commit('init');
    git(repo, 'checkout', '-qb', 'other');
    write('conflict.txt', 'other\n');
    commit('other');
    git(repo, 'checkout', '-q', 'main');
    write('conflict.txt', 'main\n');
    commit('main');
    expect(() => git(repo, 'merge', 'other')).toThrow();
    write('modified.txt', 'two\n');
    write('staged.txt', 'new\n');
    git(repo, 'add', 'staged.txt');
    git(repo, 'mv', 'old.txt', 'renamed.txt');
    write('untracked.txt', 'loose\n');

    const marks = await readChangeMarks(repo);
    expect(letters(marks)).toEqual({ 'modified.txt': 'M', 'staged.txt': 'A', 'renamed.txt': 'R', 'untracked.txt': 'U', 'conflict.txt': 'C' });
    const changes = await readChanges(repo);
    expect(letters(marks)).toEqual(Object.fromEntries(changes.entries.map((e) => [e.path, e.letter])));
    // No line counts.
    expect(marks?.entries.every((e) => Object.keys(e).join() === 'path,letter')).toBe(true);
  });

  it('follows All changes and a single commit', async () => {
    write('a.txt', '1\n');
    commit('init');
    git(repo, 'checkout', '-qb', 'work');
    write('committed.txt', '1\n');
    const id = commit('on the branch');
    write('dirty.txt', '1\n');
    expect(letters(await readChangeMarks(repo))).toEqual({ 'dirty.txt': 'U' });
    expect(letters(await readChangeMarks(repo, ALL, 'main'))).toEqual({ 'committed.txt': 'A', 'dirty.txt': 'U' });
    const one: ComparisonDto = { view: 'commit', base: null, commit: { id, short: id.slice(0, 7), subject: 'on the branch' } };
    expect(letters(await readChangeMarks(repo, one))).toEqual({ 'committed.txt': 'A' });
  });

  it('uses the replacement of a comparison that is gone', async () => {
    write('a.txt', '1\n');
    commit('init');
    write('a.txt', '2\n');
    const marks = await readChangeMarks(repo, { view: 'all', base: 'refs/heads/gone', commit: null });
    expect(marks?.comparison).toEqual({ view: 'uncommitted', base: null, commit: null });
    expect(letters(marks)).toEqual({ 'a.txt': 'M' });
  });

  it('marks nothing before the first commit when the comparison needs one, outside a repository or for a missing folder', async () => {
    write('a.txt', '1\n');
    expect(await readChangeMarks(repo, ALL)).toBeNull();
    expect(await readChangeMarks(base)).toBeNull();
    expect(await readChangeMarks(path.join(base, 'missing'))).toBeNull();
  });

  it('marks uncommitted files before the first commit, as Changes lists them', async () => {
    write('a.txt', '1\n');
    expect(letters(await readChangeMarks(repo))).toEqual({ 'a.txt': 'U' });
  });

  it('gives paths under a subfolder root, also through a symbolic link, with spaces and non-ASCII names', async () => {
    write('sub/zażółć gęś.txt', '1\n');
    write('sub-old/x.txt', '1\n');
    write('outside.txt', '1\n');
    commit('init');
    write('sub/zażółć gęś.txt', '2\n');
    write('sub-old/x.txt', '2\n');
    write('outside.txt', '2\n');
    const link = path.join(base, 'link');
    symlinkSync(path.join(repo, 'sub'), link);
    for (const root of [path.join(repo, 'sub'), link]) {
      expect(letters(await readChangeMarks(root))).toEqual({ 'zażółć gęś.txt': 'M' });
    }
  });

  it('lists an untracked nested repository as its folder', async () => {
    write('a.txt', '1\n');
    commit('init');
    const nested = path.join(repo, 'vendor/nested');
    mkdirSync(nested, { recursive: true });
    git(nested, 'init', '-q');
    write('inner.txt', '1\n', nested);
    expect(letters(await readChangeMarks(repo))).toEqual({ 'vendor/nested': 'U' });
  });

  it('has a deleted file that exists again listed as deleted', async () => {
    write('back.txt', '1\n');
    commit('init');
    git(repo, 'rm', '-q', 'back.txt');
    const id = commit('delete');
    write('back.txt', '2\n');
    const one: ComparisonDto = { view: 'commit', base: 'refs/heads/start', commit: { id, short: id.slice(0, 7), subject: 'delete' } };
    git(repo, 'branch', 'start', 'HEAD~1');
    expect(letters(await readChangeMarks(repo, one))).toEqual({ 'back.txt': 'D' });
  });
});

describe('changes:marks', () => {
  it('reads through IPC and refuses a malformed comparison', async () => {
    write('a.txt', '1\n');
    const handlers = new Map<string, (...args: unknown[]) => unknown>();
    registerChangesIpc({ handle: (channel, listener) => void handlers.set(channel, listener as (...args: unknown[]) => unknown) }, { rootFor: () => repo });
    const marks = handlers.get(IPC.changesMarks);
    const read = (comparison: unknown): unknown => marks?.({}, { kind: 'session', id: 's1' }, null, comparison);
    expect(letters((await read(null)) as ChangeMarksDto)).toEqual({ 'a.txt': 'U' });
    await expect(Promise.resolve(read({ view: 'nope' }))).rejects.toThrow('Invalid comparison');
  });
});
