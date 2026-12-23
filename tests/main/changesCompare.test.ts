import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, renameSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { commitAll, pushCurrent, readChanges, readDiff } from '../../src/main/changes/gitChanges';
import { listBranches, listCommits } from '../../src/main/changes/comparison';
import { commitReadyState, parseComparison, pushState, UNCOMMITTED, type ChangesSnapshotDto, type ComparisonDto } from '../../src/shared/changes';

// The comparisons of the Changes pane (104), with real git in temporary repositories. The base branch is `trunk`, a name
// nothing in the code knows.
const IDENTITY = {
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.invalid',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.invalid',
  GIT_CONFIG_GLOBAL: '/dev/null',
};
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

const TRUNK = 'refs/heads/trunk';
const ALL: ComparisonDto = { view: 'all', base: null, commit: null };
const against = (base: string): ComparisonDto => ({ view: 'all', base, commit: null });

let root: string;
let repo: string;

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
}
function write(name: string, text: string | Buffer): void {
  writeFileSync(path.join(repo, name), text);
}
function commit(message: string): string {
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', message);
  return git(repo, 'rev-parse', 'HEAD');
}
const listed = (snap: ChangesSnapshotDto) => snap.entries.map((e) => [e.path, e.letter, e.added, e.removed]);
const asCommit = (id: string, base: string | null = null): ComparisonDto => ({ view: 'commit', base, commit: { id, short: id.slice(0, 7), subject: 's' } });

async function diffText(file: string, comparison: ComparisonDto, configured: string | null = 'trunk', orig: string | null = null, untracked = false): Promise<string[]> {
  const diff = await readDiff(repo, file, orig, untracked, comparison, configured);
  if (diff.kind !== 'text') throw new Error(diff.kind);
  return diff.lines.filter((l) => l.type === 'add' || l.type === 'remove').map((l) => `${l.type === 'add' ? '+' : '-'}${l.text}`);
}

beforeEach(() => {
  root = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'seh-compare-')));
  repo = path.join(root, 'work');
  mkdirSync(repo);
  git(repo, 'init', '-q', '-b', 'trunk');
  write('keep.txt', 'one\ntwo\n');
  write('gone.txt', 'bye\n');
  write('old name.ts', 'export const a = 1;\nexport const b = 2;\n');
  commit('init');
  git(repo, 'checkout', '-q', '-b', 'topic');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('all changes', () => {
  it('lists committed, unstaged and untracked files against the fork point, and nothing the base got later', async () => {
    write('committed.txt', 'c\n');
    commit('work');
    git(repo, 'checkout', '-q', 'trunk');
    write('theirs.txt', 'x\n');
    write('keep.txt', 'one\ntwo\ntheirs\n');
    commit('later on the base');
    git(repo, 'checkout', '-q', 'topic');
    write('keep.txt', 'one\nTWO\n');
    write('fresh.txt', 'f\n');
    const snap = await readChanges(repo, ALL, 'trunk');
    expect(listed(snap)).toEqual([
      ['committed.txt', 'A', 1, 0],
      ['fresh.txt', 'U', 1, 0],
      ['keep.txt', 'M', 1, 1],
    ]);
    expect(snap).toMatchObject({ defaultBase: TRUNK, uncommitted: 2, commitCount: 1, issue: null, gone: null });
    expect(await diffText('keep.txt', ALL)).toEqual(['-two', '+TWO']);
    expect(await diffText('committed.txt', ALL)).toEqual(['+c']);
    expect(await diffText('fresh.txt', ALL, 'trunk', null, true)).toEqual(['+f']);
  });

  it('shows a committed rename once with its old path, a deletion, and a binary file as binary', async () => {
    renameSync(path.join(repo, 'old name.ts'), path.join(repo, 'new name.ts'));
    unlinkSync(path.join(repo, 'gone.txt'));
    write('blob.bin', Buffer.from([0, 1, 2, 255]));
    commit('work');
    const snap = await readChanges(repo, ALL, 'trunk');
    expect(snap.entries.map((e) => [e.path, e.origPath, e.letter, e.added])).toEqual([
      ['blob.bin', null, 'A', null],
      ['gone.txt', null, 'D', 0],
      ['new name.ts', 'old name.ts', 'R', 0],
    ]);
    expect(await readDiff(repo, 'blob.bin', null, false, ALL, 'trunk')).toEqual({ kind: 'binary' });
    expect(await diffText('gone.txt', ALL)).toEqual(['-bye']);
    expect(await diffText('new name.ts', ALL, 'trunk', 'old name.ts')).toEqual([]);
  });

  it('lists a conflicted file once, as a conflict', async () => {
    write('keep.txt', 'mine\n');
    commit('mine');
    git(repo, 'checkout', '-q', 'trunk');
    write('keep.txt', 'theirs\n');
    commit('theirs');
    git(repo, 'checkout', '-q', 'topic');
    expect(() => execFileSync('git', ['merge', 'trunk'], { cwd: repo, stdio: 'ignore' })).toThrow();
    const snap = await readChanges(repo, ALL, 'trunk');
    expect(snap.entries.map((e) => [e.path, e.letter, e.conflicted])).toEqual([['keep.txt', 'C', true]]);
    expect(snap.conflicted).toBe(true);
  });

  it('lists a file removed from the index but kept on disk once', async () => {
    git(repo, 'rm', '-q', '--cached', 'keep.txt');
    const snap = await readChanges(repo, ALL, 'trunk');
    expect(snap.entries.map((e) => [e.path, e.letter])).toEqual([['keep.txt', 'U']]);
  });

  it('keeps commit readiness apart from the list', async () => {
    write('keep.txt', 'one\nCHANGED\n');
    commit('work');
    const committed = await readChanges(repo, ALL, 'trunk');
    expect(committed.entries).toHaveLength(1);
    expect(commitReadyState(committed, false)).toEqual({ enabled: false, reason: 'no-changes' });
    // Uncommitted edits that undo the commit: nothing to list, something to commit.
    write('keep.txt', 'one\ntwo\n');
    const undone = await readChanges(repo, ALL, 'trunk');
    expect(undone.entries).toEqual([]);
    expect(commitReadyState(undone, false).enabled).toBe(true);
  });

  it('says why there is no list: no common history, no commits, no base', async () => {
    git(repo, 'checkout', '-q', '--orphan', 'island');
    commit('unrelated');
    expect(await readChanges(repo, ALL, 'trunk')).toMatchObject({ state: 'ok', issue: 'no-history', entries: [] });
    await expect(readDiff(repo, 'keep.txt', null, false, ALL, 'trunk')).rejects.toThrow('not available');
    expect(await readChanges(repo, ALL, null)).toMatchObject({ issue: 'no-base', defaultBase: null, commitCount: null });

    const empty = path.join(root, 'empty');
    mkdirSync(empty);
    git(empty, 'init', '-q', '-b', 'topic');
    writeFileSync(path.join(empty, 'a.txt'), 'a\n');
    expect(await readChanges(empty, ALL)).toMatchObject({ issue: 'no-commits', hasCommits: false, entries: [] });
    expect((await readChanges(empty)).entries.map((e) => e.path)).toEqual(['a.txt']);
    await expect(readDiff(empty, 'a.txt', null, true, ALL)).rejects.toThrow('not available');
  });
});

describe('the default base', () => {
  const ref = (name: string): void => {
    git(repo, 'update-ref', name, 'HEAD');
  };

  it('prefers the configured branch to origin/HEAD, and origin to the local copy', async () => {
    ref('refs/remotes/origin/prod');
    git(repo, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/prod');
    expect((await listBranches(repo, 'trunk')).defaultBase).toBe(TRUNK);
    ref('refs/remotes/origin/trunk');
    expect((await listBranches(repo, 'trunk')).defaultBase).toBe('refs/remotes/origin/trunk');
  });

  it('falls through a configured branch that does not exist: origin/HEAD, main, master, none', async () => {
    expect((await listBranches(repo, 'absent')).defaultBase).toBeNull();
    ref('refs/heads/master');
    expect((await listBranches(repo, 'absent')).defaultBase).toBe('refs/heads/master');
    ref('refs/heads/main');
    expect((await listBranches(repo, 'absent')).defaultBase).toBe('refs/heads/main');
    ref('refs/remotes/origin/prod');
    git(repo, 'symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/prod');
    const list = await listBranches(repo, 'absent');
    expect(list.defaultBase).toBe('refs/remotes/origin/prod');
    // The default first, then every other branch; the symbolic origin/HEAD is not a branch to pick.
    expect(list.branches).toEqual(['refs/remotes/origin/prod', 'refs/heads/main', 'refs/heads/master', 'refs/heads/topic', TRUNK]);
  });
});

describe('a picked branch', () => {
  it('compares with that branch\'s merge-base', async () => {
    write('first.txt', '1\n');
    commit('first');
    git(repo, 'branch', 'stack');
    write('second.txt', '2\n');
    commit('second');
    expect(listed(await readChanges(repo, against('refs/heads/stack'), 'trunk'))).toEqual([['second.txt', 'A', 1, 0]]);
    expect((await readChanges(repo, ALL, 'trunk')).entries).toHaveLength(2);
  });

  it('that is gone gives uncommitted changes and names it', async () => {
    git(repo, 'branch', 'stack');
    write('fresh.txt', 'f\n');
    git(repo, 'branch', '-D', 'stack');
    const snap = await readChanges(repo, against('refs/heads/stack'), 'trunk');
    expect(snap.gone).toEqual({ kind: 'branch', name: 'refs/heads/stack', next: UNCOMMITTED });
    expect(listed(snap)).toEqual([['fresh.txt', 'U', 1, 0]]);
  });

  it.each(['--output=pwned', 'trunk', 'HEAD', 'refs/heads/trunk~0', 'refs/heads/trunk --output=pwned'])('refuses %s, which is not a listed branch', async (base) => {
    const snap = await readChanges(repo, against(base), 'trunk');
    expect(snap.gone?.name).toBe(base);
    await expect(readDiff(repo, 'keep.txt', null, false, against(base), 'trunk')).rejects.toThrow('not available');
    expect(git(repo, 'status', '--porcelain')).toBe('');
  });
});

describe('one commit', () => {
  it('lists every commit on a branch far from its base, as many as it counts', async () => {
    const total = 1203;
    const from = git(repo, 'rev-parse', 'HEAD');
    const stream = Array.from({ length: total }, (_, i) => {
      const message = `step ${i + 1}`;
      return `commit refs/heads/far\ncommitter Test <test@example.invalid> ${1_700_000_000 + i} +0000\ndata ${message.length}\n${message}\n${i === 0 ? `from ${from}\n` : ''}\n`;
    }).join('');
    execFileSync('git', ['fast-import', '--quiet'], { cwd: repo, input: stream });
    git(repo, 'checkout', '-q', 'far');
    const commits = await listCommits(repo, null, 'trunk');
    expect(commits).toHaveLength(total);
    expect(commits.at(-1)?.subject).toBe('step 1');
    expect((await readChanges(repo, UNCOMMITTED, 'trunk')).commitCount).toBe(total);
  });

  it('lists the commits the base lacks, newest first, with the matching count', async () => {
    write('a.txt', 'a\n');
    commit('first: a | b');
    write('b.txt', 'b\n');
    const second = commit('second');
    const commits = await listCommits(repo, null, 'trunk');
    expect(commits.map((c) => c.subject)).toEqual(['second', 'first: a | b']);
    expect(commits[0]).toMatchObject({ id: second });
    expect(second.startsWith(commits[0].short)).toBe(true);
    expect((await readChanges(repo, UNCOMMITTED, 'trunk')).commitCount).toBe(2);
    expect((await listCommits(repo, 'refs/heads/topic', 'trunk'))).toEqual([]);
    await expect(listCommits(repo, 'refs/heads/absent', 'trunk')).rejects.toThrow('not available');
    // A branch with no commits yet, next to a base that has some.
    git(repo, 'checkout', '-q', '--orphan', 'unborn');
    expect(await listCommits(repo, null, 'trunk')).toEqual([]);
  });

  it('shows its own changes only: not a later commit\'s and not uncommitted ones', async () => {
    write('keep.txt', 'one\nmiddle\n');
    write('a.txt', 'a\n');
    const middle = commit('middle');
    write('keep.txt', 'one\nlater\n');
    commit('later');
    write('keep.txt', 'one\nnow\n');
    write('fresh.txt', 'f\n');
    const snap = await readChanges(repo, asCommit(middle), 'trunk');
    expect(listed(snap)).toEqual([['a.txt', 'A', 1, 0], ['keep.txt', 'M', 1, 1]]);
    expect(snap.uncommitted).toBe(2);
    expect(await diffText('keep.txt', asCommit(middle))).toEqual(['-two', '+middle']);
  });

  it('shows a merge against its first parent and the first commit as all added', async () => {
    write('mine.txt', 'm\n');
    commit('mine');
    git(repo, 'checkout', '-q', '-b', 'side', 'trunk');
    write('side.txt', 's\n');
    commit('side');
    git(repo, 'checkout', '-q', 'topic');
    git(repo, 'merge', '-q', '--no-ff', '-m', 'merge side', 'side');
    const merge = git(repo, 'rev-parse', 'HEAD');
    expect(listed(await readChanges(repo, asCommit(merge), 'trunk'))).toEqual([['side.txt', 'A', 1, 0]]);

    git(repo, 'checkout', '-q', '--orphan', 'island');
    const first = commit('unrelated');
    const snap = await readChanges(repo, asCommit(first), 'trunk');
    expect(snap.gone).toBeNull();
    expect(snap.entries.map((e) => e.letter)).toEqual(['A', 'A', 'A', 'A', 'A']);
    expect(await diffText('gone.txt', asCommit(first))).toEqual(['+bye']);
  });

  it('that a rewrite dropped, the base holds, or is no commit id, gives uncommitted changes and keeps the picked base', async () => {
    write('a.txt', 'a\n');
    const dropped = commit('dropped');
    git(repo, 'commit', '-q', '--amend', '-m', 'rewritten');
    for (const id of [dropped, git(repo, 'rev-parse', 'trunk'), '--output=pwned', 'HEAD']) {
      const snap = await readChanges(repo, asCommit(id, TRUNK), null);
      expect(snap.gone).toEqual({ kind: 'commit', name: id.slice(0, 7), next: { view: 'uncommitted', base: TRUNK, commit: null } });
      await expect(readDiff(repo, 'a.txt', null, false, asCommit(id, TRUNK))).rejects.toThrow('not available');
    }
    expect(git(repo, 'status', '--porcelain')).toBe('');
  });
});

describe('push readiness', () => {
  it('follows unpushed commits, with a clean tree and with uncommitted changes', async () => {
    const remote = path.join(root, 'remote.git');
    git(root, 'init', '-q', '--bare', remote);
    git(repo, 'remote', 'add', 'origin', remote);
    git(repo, 'push', '-q', '-u', 'origin', 'topic');
    write('a.txt', 'a\n');
    expect(pushState(await readChanges(repo), false)).toEqual({ enabled: false, reason: 'nothing-to-push' });
    expect(await commitAll(repo, 'work')).toEqual({ ok: true });
    for (const comparison of [UNCOMMITTED, ALL]) expect(pushState(await readChanges(repo, comparison, 'trunk'), false).enabled).toBe(true);
    expect(await pushCurrent(repo)).toEqual({ ok: true });
    expect(git(remote, 'rev-parse', 'topic')).toBe(git(repo, 'rev-parse', 'HEAD'));
    expect(pushState(await readChanges(repo), false).reason).toBe('nothing-to-push');
  });

  it('counts an upstream whose branch is gone as unpushed', async () => {
    const remote = path.join(root, 'remote.git');
    git(root, 'init', '-q', '--bare', remote);
    git(repo, 'remote', 'add', 'origin', remote);
    git(repo, 'push', '-q', '-u', 'origin', 'topic');
    git(repo, 'update-ref', '-d', 'refs/remotes/origin/topic');
    expect(pushState(await readChanges(repo), false).enabled).toBe(true);
  });
});

describe('parseComparison', () => {
  it('reads each view and drops a commit outside the commit view', () => {
    const commit = { id: 'a', short: 'b', subject: 'c' };
    expect(parseComparison({ view: 'commit', base: 'refs/heads/x', commit, extra: 1 })).toEqual({ view: 'commit', base: 'refs/heads/x', commit });
    expect(parseComparison({ view: 'all', base: null, commit })).toEqual({ view: 'all', base: null, commit: null });
  });

  it.each([null, 'all', {}, { view: 'other', base: null }, { view: 'all' }, { view: 'all', base: 3 }, { view: 'commit', base: null, commit: null }, { view: 'commit', base: null, commit: { id: 1, short: 'b', subject: 'c' } }])(
    'refuses %j',
    (value) => {
      expect(parseComparison(value)).toBeNull();
    },
  );
});
