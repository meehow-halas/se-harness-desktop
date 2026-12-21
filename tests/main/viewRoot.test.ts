import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { commitAll } from '../../src/main/changes/gitChanges';
import { resolveViewRoot, WORKTREE_NOT_AVAILABLE } from '../../src/main/worktrees/viewRoot';

// Real git on temporary repositories. Nothing leaves the machine.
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

let base: string;
let repo: string;
let linked: string;
let sibling: string;
let unlisted: string;

beforeEach(() => {
  base = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'seh-viewroot-')));
  repo = path.join(base, 'main');
  mkdirSync(repo);
  git(repo, 'init', '-q', '-b', 'main');
  writeFileSync(path.join(repo, 'a.txt'), 'one\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'init');
  linked = path.join(base, 'wt-feature');
  git(repo, 'worktree', 'add', '-q', '-b', 'feature/x', linked);

  // A sibling repository with its own worktree: listed by its own git, never by this one.
  const otherRepo = path.join(base, 'other');
  mkdirSync(otherRepo);
  git(otherRepo, 'init', '-q', '-b', 'main');
  writeFileSync(path.join(otherRepo, 'b.txt'), 'x\n');
  git(otherRepo, 'add', '-A');
  git(otherRepo, 'commit', '-q', '-m', 'init');
  sibling = path.join(base, 'other-wt');
  git(otherRepo, 'worktree', 'add', '-q', '-b', 'other/y', sibling);

  unlisted = path.join(base, 'unlisted');
  mkdirSync(unlisted);
});

afterEach(() => {
  rmSync(base, { recursive: true, force: true });
});

describe('resolveViewRoot', () => {
  it('returns the default root when no worktree is given', async () => {
    expect(await resolveViewRoot(repo, null)).toEqual({ root: repo, keySuffix: '' });
    expect(await resolveViewRoot(repo, undefined)).toEqual({ root: repo, keySuffix: '' });
  });

  it('accepts a listed linked worktree and keys it by its real path', async () => {
    const real = realpathSync(linked);
    expect(await resolveViewRoot(repo, linked)).toEqual({ root: real, keySuffix: `\u0000wt:${real}` });
  });

  it('accepts a listed worktree given through a symbolic link, using the real path as the root', async () => {
    const link = path.join(base, 'link-to-wt');
    symlinkSync(linked, link);
    expect((await resolveViewRoot(repo, link)).root).toBe(realpathSync(linked));
  });

  it('accepts the main checkout, which git lists as a worktree', async () => {
    expect((await resolveViewRoot(linked, repo)).root).toBe(realpathSync(repo));
  });

  it.each([
    ['a random directory', () => unlisted],
    ['the parent of a worktree', () => base],
    ['a path with .. that leaves the list', () => path.join(linked, '..', 'unlisted')],
    ['a symbolic link to a directory git does not list', () => symlinkTo(unlisted)],
    ['a worktree of a sibling repository', () => sibling],
    ['a path that does not exist', () => path.join(base, 'gone')],
  ])('rejects %s', async (_label, pick) => {
    await expect(resolveViewRoot(repo, pick())).rejects.toThrow(WORKTREE_NOT_AVAILABLE);
  });

  it('rejects a worktree that was removed after it was listed by a fresh call', async () => {
    const removed = path.join(base, 'wt-removed');
    git(repo, 'worktree', 'add', '-q', '-b', 'feature/removed', removed);
    expect((await resolveViewRoot(repo, removed)).root).toBe(realpathSync(removed));
    git(repo, 'worktree', 'remove', '--force', removed);
    await expect(resolveViewRoot(repo, removed)).rejects.toThrow(WORKTREE_NOT_AVAILABLE);
  });

  it('rejects a non-string value', async () => {
    await expect(resolveViewRoot(repo, 42)).rejects.toThrow(WORKTREE_NOT_AVAILABLE);
    await expect(resolveViewRoot(repo, '')).rejects.toThrow(WORKTREE_NOT_AVAILABLE);
  });

  it('a non-repository default root: no worktree is listed, the default still reads', async () => {
    expect(await resolveViewRoot(unlisted, null)).toEqual({ root: unlisted, keySuffix: '' });
    await expect(resolveViewRoot(unlisted, linked)).rejects.toThrow(WORKTREE_NOT_AVAILABLE);
  });
});

describe('commit into a chosen worktree', () => {
  it('lands the commit on the worktree branch, not on the main checkout', async () => {
    const view = await resolveViewRoot(repo, linked);
    writeFileSync(path.join(linked, 'from-wt.txt'), 'hello\n');
    const result = await commitAll(view.root, 'wt commit');
    expect(result.ok).toBe(true);
    expect(git(linked, 'rev-parse', '--abbrev-ref', 'HEAD').trim()).toBe('feature/x');
    expect(git(linked, 'log', '-1', '--format=%s', 'feature/x').trim()).toBe('wt commit');
    expect(git(repo, 'log', '-1', '--format=%s', 'main').trim()).toBe('init');
  });
});

function symlinkTo(target: string): string {
  const link = path.join(base, 'sym-unlisted');
  symlinkSync(target, link);
  return link;
}
