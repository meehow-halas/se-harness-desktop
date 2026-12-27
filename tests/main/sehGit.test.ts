import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { listBranches } from '../../src/main/changes/comparison';
import { commitAll, commitAndPush, pushCurrent, readChangeMarks, readChanges, readDiff, repoRoot } from '../../src/main/changes/gitChanges';
import { gitIgnoredNames } from '../../src/main/files/fileTree';
import { readBaseBranch, readSehRepo } from '../../src/main/seh/sehProject';
import { readWorktrees } from '../../src/main/worktrees/gitWorktrees';
import { resolveViewRoot } from '../../src/main/worktrees/viewRoot';
import { git, GIT_ENV, repo, sehDirectory, tempDir, write } from './sehFixtures';

// The git of a seh directory is left alone, its projects are repositories as usual (110).

const saved = { ...process.env };
beforeAll(() => {
  Object.assign(process.env, GIT_ENV);
});
afterAll(() => {
  process.env = saved;
});

let dir: string;
beforeEach(() => {
  dir = tempDir();
  sehDirectory(dir, true);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'seh files');
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const below = (): string => path.join(dir, 'projects/app');

describe.each<[string, unknown]>([
  ['commit on', { dir: 'projects' }],
  ['commit off', { commit: false }],
  ['a registry that cannot be read', null],
])('the repository of a seh directory, %s', (_name, artifacts) => {
  beforeEach(() => {
    write(dir, 'seh.workspace.json', artifacts === null ? '{' : { projects: { app: 'app' }, artifacts });
    write(dir, 'projects/app/note.md', 'changed');
    write(dir, '.gitignore', '/app/\n/web/\nskipped\n');
    write(dir, 'projects/app/skipped', 'x');
  });

  it('is as outside a repository (AC3, AC5)', async () => {
    const before = git(dir, 'log', '--oneline') + git(dir, 'status', '--porcelain');
    for (const at of [dir, below()]) {
      expect(await repoRoot(at)).toEqual({ ok: false, state: 'seh-dir', message: null });
      expect(await readChanges(at)).toMatchObject({ state: 'seh-dir', entries: [], top: null });
      expect(await readWorktrees(at)).toMatchObject({ state: 'seh-dir', entries: [] });
      expect(await readChangeMarks(at)).toBeNull();
      await expect(readDiff(at, 'note.md', null, true)).rejects.toThrow();
      await expect(resolveViewRoot(at, dir)).rejects.toThrow();
      expect(await readSehRepo(at)).toEqual({ commonDir: null, worktrees: [], main: null });
      for (const result of [await commitAll(at, 'm'), await pushCurrent(at), await commitAndPush(at, 'm')]) expect(result.ok).toBe(false);
    }
    expect((await gitIgnoredNames(below(), ['skipped'])).size).toBe(0);
    expect(git(dir, 'log', '--oneline') + git(dir, 'status', '--porcelain')).toBe(before);
  });

  // Every seh version: the rule does not read it.
  it.each(['9.0.0', '3.7.0', null])('is left alone with seh %s (AC8)', async (version) => {
    mkdirSync(path.join(dir, '.seh'), { recursive: true });
    if (version !== null) write(dir, '.seh/VERSION', version);
    expect((await commitAll(dir, 'm')).ok).toBe(false);
  });
});

it('keeps a project repository below a seh directory a repository (AC4, AC5)', async () => {
  const app = path.join(dir, 'app');
  write(dir, 'harness.config.json', { agents: { baseBranch: 'wrong' } });
  write(dir, 'projects/app/harness.config.project.json', { agents: { baseBranch: 'trunk' } });
  write(app, '.gitignore', 'skipped\n');
  write(app, 'skipped', 'x');
  git(app, 'branch', 'trunk');
  git(app, 'worktree', 'add', '-q', '.git/seh-worktrees/t1', '-b', 't1');
  expect(await readChanges(app)).toMatchObject({ state: 'ok', top: app });
  expect((await gitIgnoredNames(app, ['skipped'])).has('skipped')).toBe(true);
  for (const at of [app, path.join(app, '.git/seh-worktrees/t1')]) expect(await readBaseBranch(at), at).toBe('trunk');
  expect((await listBranches(app, await readBaseBranch(app))).defaultBase).toBe('refs/heads/trunk');
  // Neither the seh directory nor a project without a base branch of its own takes the shared one.
  expect(await readBaseBranch(dir)).toBeNull();
  expect(await readBaseBranch(path.join(dir, 'web'))).toBeNull();
  // A repository that is not registered keeps the config of its own.
  const other = path.join(dir, 'other');
  repo(other);
  expect(await readBaseBranch(other)).toBeNull();
  write(other, 'harness.config.json', { agents: { baseBranch: 'own' } });
  expect(await readBaseBranch(other)).toBe('own');
});

it('keeps the text of a directory outside any repository (AC5)', async () => {
  const plain = tempDir();
  sehDirectory(plain, false);
  expect(await repoRoot(plain)).toMatchObject({ ok: false, state: 'no-repo' });
  expect((await readChanges(plain)).state).toBe('no-repo');
  rmSync(plain, { recursive: true, force: true });
});
