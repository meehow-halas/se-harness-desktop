import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findSehDirectory } from '../../src/main/seh/sehDirectory';
import { locatePlace, readRegistry } from '../../src/main/seh/sehRegistry';
import { GIT_ENV, git, repo, sehDirectory, tempDir, write } from './sehFixtures';

const SCRIPT = path.resolve(__dirname, '../../.seh/scripts/workspace.cjs');

let dir: string;
beforeEach(() => {
  dir = tempDir();
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const registry = (value: unknown): void => write(dir, 'seh.workspace.json', value);

// What the real script makes of the registry: its lines, or null when it refuses.
function script(): string[] | null {
  const res = spawnSync(process.execPath, [SCRIPT, 'projects', dir], { encoding: 'utf8', env: GIT_ENV });
  if (res.status === 2) return null;
  expect(res.status, res.stderr).toBe(0);
  return res.stdout.trimEnd().split('\n');
}

async function app(): Promise<string[] | null> {
  const read = await readRegistry(dir);
  expect(read.entryProblems).toEqual([]);
  return read.problem === null ? read.projects.map((p) => [p.name, p.dir, p.common, p.taskDir].join('\t')) : null;
}

describe('the registry reads as workspace.cjs reads it (AC1)', () => {
  beforeEach(() => {
    repo(dir);
    repo(path.join(dir, 'app'));
    repo(path.join(dir, 'libs/web'));
    mkdirSync(path.join(dir, 'app/inner'));
  });

  const projects = { app: 'app', web: 'libs/web' };
  it.each<[string, unknown]>([
    ['no artifacts', { projects }],
    ['artifacts defaults', { projects, artifacts: {} }],
    ['artifacts dir and switches', { projects, artifacts: { dir: 'seh/files', commit: false, push: false } }],
  ])('%s', async (_name, value) => {
    registry(value);
    const expected = script();
    expect(expected).toHaveLength(2);
    expect(await app()).toEqual(expected);
  });

  it.each<[string, unknown]>([
    ['not JSON', '{'],
    ['an array', '[]'],
    ['no projects key', {}],
    ['projects not an object', { projects: ['app'] }],
    ['bad name', { projects: { '.x': 'app' } }],
    ['absolute directory', { projects: { app: '/tmp' } }],
    ['directory with ..', { projects: { app: 'libs/../app' } }],
    ['directory not a string', { projects: { app: 3 } }],
    ['listed twice', { projects: { a: 'app', b: './app' } }],
    ['artifacts not an object', { projects, artifacts: true }],
    ['unknown artifacts key', { projects, artifacts: { other: 1 } }],
    ['artifacts dir outside', { projects, artifacts: { dir: '../x' } }],
    ['artifacts dir null', { projects, artifacts: { dir: null } }],
    ['artifacts commit not a boolean', { projects, artifacts: { commit: 'yes' } }],
    ['artifacts push without commit', { projects, artifacts: { commit: false, push: true } }],
    ['artifacts dir over a project', { projects, artifacts: { dir: 'app' } }],
    ['artifacts dir over a nested project', { projects, artifacts: { dir: 'libs' } }],
  ])('refuses %s', async (_name, value) => {
    registry(value);
    expect(script()).toBeNull();
    expect(await app()).toBeNull();
  });

  it('refuses a project with its own .seh/', async () => {
    registry({ projects });
    mkdirSync(path.join(dir, 'app/.seh'));
    expect(script()).toBeNull();
    expect(await app()).toBeNull();
  });

  it('refuses artifacts in a root that is no repository', async () => {
    registry({ projects, artifacts: {} });
    rmSync(path.join(dir, '.git'), { recursive: true });
    expect(script()).toBeNull();
    expect(await app()).toBeNull();
  });

  // The three registries the script refuses and the app does not.
  it('gives the other projects when a directory is missing or is no top level of a repository', async () => {
    registry({ projects: { app: 'app', gone: 'nowhere', sub: 'app/inner', web: 'libs/web' } });
    const read = await readRegistry(dir);
    expect(read.problem).toBeNull();
    expect(read.projects.map((p) => p.name)).toEqual(['app', 'web']);
    expect(read.entryProblems).toEqual([
      { name: 'gone', why: 'missing' },
      { name: 'sub', why: 'not-repo' },
    ]);
  });

  it('gives no projects and no error for an empty list', async () => {
    registry({ projects: {} });
    expect(await readRegistry(dir)).toMatchObject({ projects: [], entryProblems: [], problem: null });
  });

  it('follows the files without a restart', async () => {
    registry({ projects: { late: 'late' } });
    expect((await readRegistry(dir)).entryProblems).toEqual([{ name: 'late', why: 'missing' }]);
    repo(path.join(dir, 'late'));
    expect((await readRegistry(dir)).projects.map((p) => p.name)).toEqual(['late']);
    registry({ projects: { app: 'app' } });
    expect((await readRegistry(dir)).projects.map((p) => p.name)).toEqual(['app']);
  });
});

describe.each([true, false])('the locator, artifacts %s (AC2)', (artifacts) => {
  const taskDir = (): string => (artifacts ? path.join(dir, 'projects/app') : path.join(dir, 'app'));
  beforeEach(() => {
    sehDirectory(dir, artifacts);
    mkdirSync(taskDir(), { recursive: true });
    git(path.join(dir, 'app'), 'worktree', 'add', '-q', '.git/seh-worktrees/t1', '-b', 't1');
  });

  it('finds the same seh directory and project from each place', async () => {
    const places = [path.join(dir, 'app'), taskDir(), path.join(dir, 'app/.git/seh-worktrees/t1')];
    for (const at of places) {
      const place = await locatePlace(at);
      expect(place.sehDir, at).toBe(dir);
      expect(place.project?.name, at).toBe('app');
      // The task directory of `artifacts` lies in the repository of the seh directory.
      const common = artifacts && at === taskDir() ? path.join(dir, '.git') : path.join(dir, 'app/.git');
      expect(place.commonDir, at).toBe(common);
    }
    const tree = await locatePlace(places[2]);
    expect(tree.codeDir).toBe(places[2]);
    expect(tree.taskDir).toBe(artifacts ? taskDir() : places[2]);
    expect(await locatePlace(dir)).toMatchObject({ sehDir: dir, project: null });
  });

  it('keeps a repository below that is not registered an ordinary project', async () => {
    repo(path.join(dir, 'other'));
    expect(await locatePlace(path.join(dir, 'other'))).toMatchObject({ sehDir: null, project: null, codeDir: path.join(dir, 'other') });
  });

  it('resolves a link to a project', async () => {
    const link = path.join(tempDir(), 'link');
    symlinkSync(path.join(dir, 'app'), link);
    expect((await locatePlace(link)).project?.name).toBe('app');
    rmSync(path.dirname(link), { recursive: true, force: true });
  });
});

// AC11.
describe('what is a seh directory', () => {
  const rule = async (content: string, isRepo: boolean): Promise<string | null> => {
    const at = path.join(dir, 'x');
    mkdirSync(at);
    if (isRepo) execFileSync('git', ['init', '-q'], { cwd: at });
    write(at, 'seh.workspace.json', content);
    return findSehDirectory(at);
  };
  const plain = JSON.stringify({ projects: {} });
  it.each<[string, string, boolean, boolean]>([
    ['no artifacts, repository', plain, true, false],
    ['no artifacts, no repository', plain, false, true],
    ['artifacts, repository', JSON.stringify({ artifacts: {} }), true, true],
    ['not JSON, repository', '{', true, true],
    ['not JSON, no repository', '{', false, true],
  ])('%s', async (_name, content, isRepo, counts) => {
    expect(await rule(content, isRepo)).toBe(counts ? path.join(dir, 'x') : null);
  });

  it('goes on above a repository without artifacts, with and without .seh/', async () => {
    registry(plain);
    const inner = path.join(dir, 'x');
    repo(inner);
    write(inner, 'seh.workspace.json', plain);
    expect(await findSehDirectory(inner)).toBe(dir);
    mkdirSync(path.join(dir, '.seh'));
    expect(await findSehDirectory(inner)).toBe(dir);
  });
});
