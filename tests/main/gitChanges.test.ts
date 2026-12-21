import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, unlinkSync, writeFileSync, existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { commitAll, commitAndPush, pushCurrent, readChanges, readDiff } from '../../src/main/changes/gitChanges';
import { DIFF_BYTE_LIMIT } from '../../src/shared/changes';

// Real git against temporary repositories. A bare folder is the remote; nothing leaves the machine.
// Git identity of the test repositories, independent of ~/.gitconfig (063). The code under test runs git with
// process.env (commitAll, commitAndPush), so the identity is set there for this file and restored after it.
const IDENTITY = {
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.invalid',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.invalid',
  GIT_CONFIG_GLOBAL: '/dev/null',
};
const ENV = { ...process.env, ...IDENTITY };
const savedEnv = Object.fromEntries(Object.keys(IDENTITY).map((k) => [k, process.env[k]]));
beforeAll(() => {
  Object.assign(process.env, IDENTITY);
});
afterAll(() => {
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' });
}

let root: string;
let repo: string;
let remote: string;

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'seh-changes-'));
  repo = path.join(root, 'work');
  remote = path.join(root, 'remote.git');
  mkdirSync(repo);
  git(repo, 'init', '-q', '-b', 'main');
  writeFileSync(path.join(repo, 'keep.txt'), 'one\ntwo\n');
  writeFileSync(path.join(repo, 'gone.txt'), 'bye\n');
  writeFileSync(path.join(repo, 'old name.ts'), 'export const a = 1;\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'init');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function commitsOf(dir: string): number {
  return Number(git(dir, 'rev-list', '--count', 'HEAD').trim());
}

describe('readChanges on a temporary repository', () => {
  it('lists exactly the modified, untracked and deleted files with badges and counts', async () => {
    writeFileSync(path.join(repo, 'keep.txt'), 'one\nTWO\nthree\n');
    unlinkSync(path.join(repo, 'gone.txt'));
    writeFileSync(path.join(repo, 'fresh.md'), 'a\nb\n');
    const snap = await readChanges(repo);
    expect(snap.state).toBe('ok');
    expect(snap.branch).toBe('main');
    expect(snap.entries.map((e) => [e.path, e.letter, e.added, e.removed])).toEqual([
      ['fresh.md', 'U', 2, 0],
      ['gone.txt', 'D', 0, 1],
      ['keep.txt', 'M', 2, 1],
    ]);
  });

  it('reports a rename with its old path', async () => {
    git(repo, 'mv', 'old name.ts', 'new name.ts');
    const snap = await readChanges(repo);
    expect(snap.entries).toHaveLength(1);
    expect(snap.entries[0]).toMatchObject({ path: 'new name.ts', origPath: 'old name.ts', letter: 'R' });
  });

  it('is an empty state outside a repository, never an error', async () => {
    const plain = path.join(root, 'plain');
    mkdirSync(plain);
    const snap = await readChanges(plain);
    expect(snap.state).toBe('no-repo');
    expect(snap.entries).toEqual([]);
  });

  it('sees a commit made outside seh (the view reads git on each call)', async () => {
    writeFileSync(path.join(repo, 'more.txt'), 'x\n');
    expect((await readChanges(repo)).entries.map((e) => e.path)).toEqual(['more.txt']);
    git(repo, 'add', '-A');
    git(repo, 'commit', '-q', '-m', 'outside');
    expect((await readChanges(repo)).entries).toEqual([]);
  });
});

describe('readDiff', () => {
  it('diffs a tracked file against HEAD and treats an untracked file as all added', async () => {
    writeFileSync(path.join(repo, 'keep.txt'), 'one\nTWO\n');
    writeFileSync(path.join(repo, 'new.txt'), 'alpha\nbeta\n');
    const tracked = await readDiff(repo, 'keep.txt', null, false);
    expect(tracked.kind).toBe('text');
    if (tracked.kind !== 'text') return;
    expect(tracked.lines.filter((l) => l.type === 'remove').map((l) => l.text)).toEqual(['two']);
    expect(tracked.lines.filter((l) => l.type === 'add').map((l) => l.text)).toEqual(['TWO']);
    const untracked = await readDiff(repo, 'new.txt', null, true);
    expect(untracked).toMatchObject({ kind: 'text', added: 2, removed: 0 });
  });

  it('shows a placeholder for a binary file and for a file over the limit, not its content', async () => {
    writeFileSync(path.join(repo, 'blob.bin'), Buffer.from([0, 1, 2, 3, 255]));
    expect(await readDiff(repo, 'blob.bin', null, true)).toEqual({ kind: 'binary' });
    writeFileSync(path.join(repo, 'big.txt'), 'x'.repeat(DIFF_BYTE_LIMIT + 10));
    const large = await readDiff(repo, 'big.txt', null, true);
    expect(large).toEqual({ kind: 'large', size: DIFF_BYTE_LIMIT + 10, limit: DIFF_BYTE_LIMIT });
  });

  it('refuses paths outside the repository', async () => {
    await expect(readDiff(repo, '../outside.txt', null, true)).rejects.toThrow(/outside the repository/);
    await expect(readDiff(repo, '/etc/hosts', null, true)).rejects.toThrow(/outside the repository/);
  });
});

describe('commit and push', () => {
  it('refuses an empty message and makes no commit', async () => {
    writeFileSync(path.join(repo, 'keep.txt'), 'changed\n');
    const before = commitsOf(repo);
    const res = await commitAll(repo, '   ');
    expect(res).toMatchObject({ ok: false, code: 'empty-message' });
    expect(commitsOf(repo)).toBe(before);
  });

  it('stages everything (including untracked) and commits, leaving the list empty', async () => {
    writeFileSync(path.join(repo, 'keep.txt'), 'changed\n');
    writeFileSync(path.join(repo, 'brand-new.txt'), 'hi\n');
    unlinkSync(path.join(repo, 'gone.txt'));
    const before = commitsOf(repo);
    expect(await commitAll(repo, 'all of it')).toEqual({ ok: true });
    expect(commitsOf(repo)).toBe(before + 1);
    expect(git(repo, 'log', '-1', '--format=%s').trim()).toBe('all of it');
    expect((await readChanges(repo)).entries).toEqual([]);
  });

  it('push without an upstream is refused; with a local bare remote it pushes, never forcing', async () => {
    git(root, 'init', '-q', '--bare', remote);
    git(repo, 'remote', 'add', 'origin', remote);
    expect(await pushCurrent(repo)).toMatchObject({ ok: false, code: 'no-upstream' });
    git(repo, 'push', '-q', '-u', 'origin', 'main');
    writeFileSync(path.join(repo, 'keep.txt'), 'pushed\n');
    expect(await commitAll(repo, 'to push')).toEqual({ ok: true });
    expect(await pushCurrent(repo)).toEqual({ ok: true });
    expect(git(remote, 'rev-parse', 'main').trim()).toBe(git(repo, 'rev-parse', 'HEAD').trim());
  });

  it('commit+push does not push when the commit fails', async () => {
    git(root, 'init', '-q', '--bare', remote);
    git(repo, 'remote', 'add', 'origin', remote);
    git(repo, 'push', '-q', '-u', 'origin', 'main');
    const remoteBefore = git(remote, 'rev-parse', 'main').trim();
    // Nothing changed: the commit fails, so the push must not run.
    const res = await commitAndPush(repo, 'nothing here');
    expect(res.ok).toBe(false);
    expect(git(remote, 'rev-parse', 'main').trim()).toBe(remoteBefore);
    expect(existsSync(path.join(remote, 'HEAD'))).toBe(true);
  });
});
