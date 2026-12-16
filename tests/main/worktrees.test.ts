import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readWorktrees, listFailureSnapshot } from '../../src/main/worktrees/gitWorktrees';
import { registerWorktreesIpc } from '../../src/main/worktrees/ipc';
import { IPC } from '../../src/shared/api';
import type { WorktreesSnapshotDto } from '../../src/shared/worktrees';

// Real git in temporary folders: the states and the worktree list are what git itself reports.
const GIT_ENV = { ...process.env, GIT_AUTHOR_NAME: 'seh', GIT_AUTHOR_EMAIL: 'seh@example.invalid', GIT_COMMITTER_NAME: 'seh', GIT_COMMITTER_EMAIL: 'seh@example.invalid' };
function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, { cwd, env: GIT_ENV, encoding: 'utf8' });
}

let base: string;
beforeEach(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), 'worktrees-test-')));
});
afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

function repoWithCommit(name: string): string {
  const repo = join(base, name);
  mkdirSync(repo);
  git(repo, ['init', '--quiet', '-b', 'dev']);
  writeFileSync(join(repo, 'README.md'), 'x\n');
  git(repo, ['add', 'README.md']);
  git(repo, ['commit', '--quiet', '-m', 'init']);
  return repo;
}

describe('readWorktrees (real git)', () => {
  it('lists the main and linked worktrees, marks the one holding the session directory, and reads detached and missing entries', () => {
    const repo = repoWithCommit('main repo');
    const linked = join(base, "it's a linked tree");
    git(repo, ['worktree', 'add', '--quiet', '-b', 'feature/x', linked]);
    const detached = join(base, 'detached tree');
    git(repo, ['worktree', 'add', '--quiet', '--detach', detached]);
    const gone = join(base, 'gone tree');
    git(repo, ['worktree', 'add', '--quiet', '-b', 'feature/gone', gone]);
    rmSync(gone, { recursive: true, force: true });

    return readWorktrees(join(linked)).then((snap) => {
      expect(snap.state).toBe('ok');
      // git's order of the linked worktrees is not part of the contract: each entry is found by its path.
      expect(snap.entries).toHaveLength(4);
      const at = (p: string) => snap.entries.find((e) => e.path === p);
      expect(snap.entries[0]).toMatchObject({ path: realpathSync(repo), main: true, current: false, branch: 'dev' });
      expect(at(realpathSync(linked))).toMatchObject({ main: false, current: true, branch: 'feature/x' });
      expect(at(realpathSync(detached))).toMatchObject({ detached: true, branch: null, current: false });
      expect(at(gone)).toMatchObject({ prunable: true, current: false, branch: 'feature/gone' });
    });
  });

  it('marks the main worktree as current when the session directory is the repository root', () => {
    const repo = repoWithCommit('root repo');
    const sub = join(repo, 'src');
    mkdirSync(sub);
    return readWorktrees(sub).then((snap) => {
      expect(snap.entries.filter((e) => e.current).map((e) => e.path)).toEqual([realpathSync(repo)]);
    });
  });

  it('reports a single worktree (no extra worktrees) as a normal list', () => {
    const repo = repoWithCommit('single');
    return readWorktrees(repo).then((snap) => {
      expect(snap.state).toBe('ok');
      expect(snap.entries).toHaveLength(1);
      expect(snap.entries[0]).toMatchObject({ main: true, current: true });
    });
  });

  it('reports a folder outside any repository as the no-repo state, without an error', () => {
    const folder = join(base, 'plain folder');
    mkdirSync(folder);
    return readWorktrees(folder).then((snap) => {
      expect(snap).toMatchObject({ state: 'no-repo', entries: [] });
    });
  });

  it('reports a folder that is gone as the no-repo state', () => {
    return readWorktrees(join(base, 'never created')).then((snap) => {
      expect(snap.state).toBe('no-repo');
    });
  });
});

describe('listFailureSnapshot', () => {
  it('maps a missing git to no-git and a timeout or other failure to an error with text', () => {
    expect(listFailureSnapshot({ ok: false, reason: 'missing', stderr: '' })).toMatchObject({ state: 'no-git', entries: [] });
    expect(listFailureSnapshot({ ok: false, reason: 'timeout', stderr: '' })).toEqual({ state: 'error', message: null, entries: [] });
    expect(listFailureSnapshot({ ok: false, reason: 'failed', stderr: 'fatal: boom' })).toEqual({ state: 'error', message: null, entries: [] });
  });
});

describe('worktrees IPC handler', () => {
  function handlerFor(rootFor: (scope: { kind: 'session' | 'workspace' | 'project'; id: string }) => string | null) {
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
    registerWorktreesIpc({ handle: (channel, listener) => handlers.set(channel, listener) }, { rootFor });
    const handler = handlers.get(IPC.worktreesList);
    if (handler === undefined) throw new Error('no handler registered');
    return (scope: unknown) => handler({}, scope) as Promise<WorktreesSnapshotDto>;
  }

  it('answers with the worktrees of the scope directory the handler resolves', async () => {
    const repo = repoWithCommit('ipc repo');
    const list = handlerFor((scope) => (scope.id === 'session-1' ? repo : null));
    const snap = await list({ kind: 'session', id: 'session-1' });
    expect(snap.state).toBe('ok');
    expect(snap.entries).toHaveLength(1);
  });

  it('maps a scope without a directory to no-repo', async () => {
    const list = handlerFor(() => null);
    expect(await list({ kind: 'session', id: 'lost' })).toMatchObject({ state: 'no-repo', entries: [] });
  });

  it('maps a folder that is not a repository to no-repo, not an error', async () => {
    const folder = join(base, 'not a repo');
    mkdirSync(folder);
    const list = handlerFor(() => folder);
    expect((await list({ kind: 'session', id: 'x' })).state).toBe('no-repo');
  });

  it('rejects a malformed scope before any git call', () => {
    const list = handlerFor(() => base);
    expect(() => list({ kind: 'nope', id: 'x' })).toThrow();
  });
});
