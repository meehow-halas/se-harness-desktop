import { chmodSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { readProjectConfig } from '../../src/main/seh/sehComposed';
import { configValues } from '../../src/main/seh/sehConfigValues';
import { readSehViewSnapshot } from '../../src/main/seh/sehView';
import { git, sehDirectory, tempDir, write } from './sehFixtures';

// Dependencies across the projects of a seh directory, and the local sign of a missing merge (112).

const seh = createRequire(__filename)(path.resolve(__dirname, '../../.seh/scripts/config.cjs')) as {
  compose(data: Record<string, unknown>): { config: unknown };
};

let root: string;
const statuses = { todo: 'new', 'in progress': 'doing', implemented: 'built', 'in review': 'review', done: 'finished' };
const spec = (status: string, depends = ''): string => `---\ntitle: T\nstatus: ${status}\n${depends === '' ? '' : `depends: [${depends}]\n`}---\nbody\n`;
const task = (project: string, key: string, status: string, depends = '', folder = 'features'): void =>
  write(root, `projects/${project}/docs/${folder}/${key}.feature.md`, spec(status, depends));
const projectFile = (project: string, agents: Record<string, unknown> = {}): void =>
  write(root, `projects/${project}/harness.config.project.json`, { agents: { baseBranch: 'main', ...agents } });

const read = async (project: string, key: string) => {
  const snapshot = await readSehViewSnapshot(root, root, { project: () => project });
  const found = snapshot.tasks.find((t) => t.key === key);
  return [found?.unmetDepends, found?.unreadDepends, found?.unmergedDepends ?? []];
};

beforeEach(() => {
  root = tempDir();
  sehDirectory(root, true);
  mkdirSync(path.join(root, '.seh'));
  write(root, 'harness.config.json', { seh: { generatedPrefix: 'x-' }, agents: { statuses } });
  projectFile('app');
  projectFile('web');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('dependencies across projects (112)', () => {
  it('reads `<project>/<key>` in that project, whatever the own project holds under the key', async () => {
    task('app', '001-x', 'finished');
    task('web', '001-x', 'doing');
    task('app', '002-y', 'new', 'web/001-x, 001-x, other/001, web/009');
    expect(await read('app', '002-y')).toEqual([['web/001-x'], ['other/001', 'web/009'], []]);
    task('web', '001-x', 'finished');
    expect(await read('app', '002-y')).toEqual([[], ['other/001', 'web/009'], []]);
  });

  it('cannot check a task of a project with an unreadable config', async () => {
    task('web', '001-x', 'doing');
    task('app', '002-y', 'new', 'web/001-x');
    write(root, 'projects/web/harness.config.project.json', '{');
    expect(await read('app', '002-y')).toEqual([[], ['web/001-x'], []]);
  });

  it('does not count an archived task that is not done', async () => {
    task('web', '001-x', 'review', '', 'archive/features');
    task('app', '002-y', 'new', 'web/001-x');
    expect(await read('app', '002-y')).toEqual([['web/001-x'], [], []]);
  });

  it('says a merge was not checked only while the task branch holds commits the base branch lacks', async () => {
    const web = path.join(root, 'web');
    task('web', '001-x', 'finished');
    task('app', '002-y', 'new', 'web/001-x');
    expect((await read('app', '002-y'))[2]).toEqual([]);
    git(web, 'checkout', '-q', '-b', '001-x-2');
    git(web, 'commit', '-q', '--allow-empty', '-m', 'work');
    git(web, 'checkout', '-q', 'main');
    expect((await read('app', '002-y'))[2]).toEqual(['web/001-x']);
    projectFile('web', { git: { push: false } });
    expect((await read('app', '002-y'))[2]).toEqual([]);
    projectFile('web', { baseBranch: '' });
    expect((await read('app', '002-y'))[2]).toEqual([]);
    projectFile('web');
    git(web, 'merge', '-q', '--no-ff', '-m', 'm', '001-x-2');
    expect((await read('app', '002-y'))[2]).toEqual([]);
  });

  // The git calls of one read, seen by a `git` of our own on PATH.
  const gitCalls = async (): Promise<string[]> => {
    const bin = tempDir();
    const log = path.join(bin, 'calls');
    const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
    writeFileSync(log, '');
    writeFileSync(path.join(bin, 'git'), `#!/bin/sh\necho "$@" >> '${log}'\nexec '${real}' "$@"\n`);
    chmodSync(path.join(bin, 'git'), 0o755);
    const saved = process.env.PATH;
    process.env.PATH = `${bin}${path.delimiter}${saved}`;
    try {
      await readSehViewSnapshot(root, root, { project: () => 'app' });
      return readFileSync(log, 'utf8').split('\n').filter(Boolean);
    } finally {
      process.env.PATH = saved;
      rmSync(bin, { recursive: true, force: true });
    }
  };

  it('asks git nothing more for archived and done tasks with done dependencies (134)', async () => {
    task('web', '001-x', 'finished');
    task('app', '002-open', 'new', 'web/001-x');
    // The first read also asks what later ones remember.
    await gitCalls();
    const before = (await gitCalls()).length;
    for (let i = 10; i < 16; i += 1) {
      task('web', `0${i}-dep`, 'finished');
      // A task branch, so that looking for its missing merge would cost a git call.
      git(path.join(root, 'web'), 'branch', `0${i}-dep`);
      task('app', `1${i}-done`, 'finished', `web/0${i}-dep`);
      task('app', `2${i}-archived`, 'finished', `web/0${i}-dep`, 'archive/features');
    }
    expect((await gitCalls()).length).toBe(before);
  });

  it('lists the branches of a repository once for several unfinished tasks (134)', async () => {
    const web = path.join(root, 'web');
    task('web', '001-x', 'finished');
    task('web', '003-z', 'finished');
    task('app', '002-y', 'new', 'web/001-x, web/003-z');
    task('app', '004-w', 'doing', 'web/001-x');
    git(web, 'checkout', '-q', '-b', '001-x');
    git(web, 'commit', '-q', '--allow-empty', '-m', 'work');
    git(web, 'checkout', '-q', 'main');
    const calls = await gitCalls();
    expect(calls.filter((c) => c.includes('for-each-ref'))).toHaveLength(1);
    expect(calls.filter((c) => c.includes('rev-list'))).toHaveLength(1);
    expect((await read('app', '002-y'))[2]).toEqual(['web/001-x']);
    expect((await read('app', '004-w'))[2]).toEqual(['web/001-x']);
  });

  it('says nothing of the merge where seh is not installed', async () => {
    const web = path.join(root, 'web');
    task('web', '001-x', 'finished');
    task('app', '002-y', 'new', 'web/001-x');
    git(web, 'checkout', '-q', '-b', '001-x');
    git(web, 'commit', '-q', '--allow-empty', '-m', 'work');
    git(web, 'checkout', '-q', 'main');
    rmSync(path.join(root, '.seh'), { recursive: true });
    expect((await read('app', '002-y'))[2]).toEqual([]);
  });

  it.each([
    ['a full block in the project file', {}, { git: { worktree: true, commit: true, push: false, pr: false } }, undefined],
    ['a partial block in the shared file', { git: { pr: false } }, {}, undefined],
    ['partial blocks in two files', { git: { push: false } }, { git: { pr: false } }, { git: { push: true } }],
    ['a partial block in a local file', {}, {}, { git: { commit: false } }],
    ['no block', {}, {}, undefined],
    ['a local file over the project file', {}, { git: { push: false, pr: false } }, { git: { push: true } }],
  ])('reads `agents.git` as seh does: %s', async (_name, shared, project, local) => {
    const files = {
      shared: { seh: { generatedPrefix: 'x-' }, agents: shared },
      project: { agents: project },
      ...(local === undefined ? {} : { local: { agents: local } }),
    };
    write(root, 'harness.config.json', files.shared);
    write(root, 'projects/app/harness.config.project.json', files.project);
    if (files.local !== undefined) write(root, 'harness.config.local.json', files.local);
    const entry = { name: 'app', dir: path.join(root, 'app'), taskDir: path.join(root, 'projects', 'app') };
    const { config } = await readProjectConfig(root, entry);
    expect(config.git).toEqual(configValues(seh.compose({ ...files }).config).git);
  });
});
