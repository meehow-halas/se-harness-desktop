import { spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IPC } from '../../src/shared/api';
import type { ChangeActionResultDto, ChangeMarksDto, ChangesSnapshotDto } from '../../src/shared/changes';
import type { SehPlaceDto, SehSnapshotDto, SehTaskContextDto } from '../../src/shared/sehTasks';
import type { WorktreesSnapshotDto } from '../../src/shared/worktrees';
import { registerChangesIpc } from '../../src/main/changes/ipc';
import { registerSehTasksIpc } from '../../src/main/seh/ipc';
import { directoryError, locatePlace, readRegistry } from '../../src/main/seh/sehRegistry';
import { registerWorktreesIpc } from '../../src/main/worktrees/ipc';
import { resolveView } from '../../src/main/worktrees/viewRoot';
import { GIT_ENV, git, repo, tempDir, write } from './sehFixtures';

// 123: seh directories and projects without git, by the rules of seh 5.1.0.

const SCRIPT = path.resolve(__dirname, '../../.seh/scripts/workspace.cjs');

let root: string;
beforeEach(() => {
  root = tempDir();
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const registry = (value: unknown): void => write(root, 'seh.workspace.json', value);
const at = (name: string): string => path.join(root, name);

function script(): string[] | null {
  const res = spawnSync(process.execPath, [SCRIPT, 'projects', root], { encoding: 'utf8', env: GIT_ENV });
  if (res.status === 2) return null;
  expect(res.status, res.stderr).toBe(0);
  return res.stdout.trimEnd().split('\n');
}

async function app(): Promise<string[] | null> {
  const read = await readRegistry(root);
  expect(read.entryProblems).toEqual([]);
  return read.problem === null ? read.projects.map((p) => [p.name, p.dir, p.common, p.taskDir].join('\t')) : null;
}

const SHAPES: [string, Record<string, 'git' | 'plain'>][] = [
  ['a project with git', { api: 'git' }],
  ['a project without git', { web: 'plain' }],
  ['both', { api: 'git', web: 'plain' }],
];

describe.each([
  [true, true],
  [false, true],
  [false, false],
])('the registry reads as workspace.cjs reads it: root with git %s, artifacts %s', (rootGit, artifacts) => {
  it.each(SHAPES)('%s', async (_name, projects) => {
    if (rootGit) repo(root);
    for (const [name, kind] of Object.entries(projects)) {
      if (kind === 'git') repo(at(name));
      else mkdirSync(at(name));
    }
    registry({ projects: Object.fromEntries(Object.keys(projects).map((n) => [n, n])), ...(artifacts ? { artifacts: { commit: 'x', push: 3 } } : {}) });
    const expected = script();
    expect(expected).toHaveLength(Object.keys(projects).length);
    expect(await app()).toEqual(expected);
    expect((await readRegistry(root)).entries.map((e) => [e.name, e.git])).toEqual(Object.entries(projects).map(([n, k]) => [n, k === 'git']));
  });
});

describe('what seh refuses', () => {
  it('refuses a registry that lists its own root, as seh does', async () => {
    registry({ projects: { all: '.' } });
    expect(script()).toBeNull();
    expect((await readRegistry(root)).problem).toBe(`seh.workspace.json entry all (".") is the seh directory itself, which can't be a project`);
  });

  it('names what is wrong with a directory in another repository and with an unusable .git', async () => {
    repo(root);
    repo(at('libs'));
    mkdirSync(at('libs/inner'));
    write(root, 'broken/.git', 'gitdir: /nowhere\n');
    registry({ projects: { inner: 'libs/inner', broken: 'broken' }, artifacts: {} });
    expect(script()).toBeNull();
    const read = await readRegistry(root);
    const [inner, broken] = read.entries.map((e) => directoryError(root, read, e));
    expect(inner).toEqual({ path: 'libs/inner/', why: 'outside', detail: 'libs/' });
    expect(broken).toMatchObject({ path: 'broken/', why: 'unreadable' });
    expect(broken?.detail).toMatch(/^not a git repository/);
  });

  it('sees a repository that appears or goes between the root and the project, without a restart', async () => {
    mkdirSync(at('libs/web'), { recursive: true });
    registry({ projects: { web: 'libs/web' } });
    const whys = async (): Promise<string[]> => (await readRegistry(root)).entryProblems.map((p) => p.why);
    expect(await whys()).toEqual([]);
    git(at('libs'), 'init', '-q');
    expect(await whys()).toEqual(['outside']);
    rmSync(at('libs/.git'), { recursive: true });
    expect(await whys()).toEqual([]);
    git(at('libs/web'), 'init', '-q');
    expect((await readRegistry(root)).entries[0].git).toBe(true);
    rmSync(at('libs/web/.git'), { recursive: true });
    expect((await readRegistry(root)).entries[0].git).toBe(false);
  });

  it('keeps a directory with a .git one with git when git cannot be run', async () => {
    repo(at('api'));
    mkdirSync(at('web'));
    registry({ projects: { api: 'api', web: 'web' } });
    const before = process.env.PATH;
    process.env.PATH = '';
    try {
      const read = await readRegistry(root);
      expect([read.gitMissing, read.entryProblems, read.entries.map((e) => e.git)]).toEqual([true, [], [true, false]]);
      expect((await locatePlace(at('web'))).project?.name).toBe('web');
    } finally {
      process.env.PATH = before;
    }
  });
});

describe.each([true, false])('a project without git, root with git %s', (rootGit) => {
  let handlers: Map<string, (...args: unknown[]) => unknown>;
  let cwd: string;
  const call = <T>(channel: string, ...args: unknown[]): Promise<T> => Promise.resolve(handlers.get(channel)!({}, ...args)) as Promise<T>;
  const scope = (project?: string) => ({ kind: 'session' as const, id: 's1', ...(project === undefined ? {} : { project }) });

  beforeEach(() => {
    if (rootGit) repo(root);
    repo(at('api'));
    mkdirSync(at('web/sub'), { recursive: true });
    repo(at('web/vendor'));
    mkdirSync(at('web/nested'));
    registry({ projects: { api: 'api', web: 'web', nested: 'web/nested' }, ...(rootGit ? { artifacts: {} } : {}) });
    const tasks = rootGit ? 'projects/web' : 'web';
    write(root, `${tasks}/harness.config${rootGit ? '.project' : ''}.json`, { agents: { baseBranch: '' } });
    write(root, `${tasks}/docs/features/001-a.feature.md`, '---\ntitle: T\nstatus: todo\n---\n## Gates\n\n- G1 command: x\n');
    // A branch and a file of the repository around the project.
    if (rootGit) {
      git(root, 'branch', '001-a');
      write(root, 'web/dirty.txt', 'x');
    }
    cwd = root;
    handlers = new Map();
    const target = { handle: (channel: string, listener: unknown) => void handlers.set(channel, listener as (...args: unknown[]) => unknown) };
    registerChangesIpc(target, { rootFor: () => cwd });
    registerWorktreesIpc(target, { rootFor: () => cwd });
    registerSehTasksIpc(target, {
      rootFor: () => cwd,
      sessionsOf: () => [{ taskKey: '001-a', id: 's2', name: 'other', workspaceId: 'w', workspaceName: 'W', projectId: 'p' }],
      workspacesOf: () => [],
      send: () => undefined,
    });
  });

  it('belongs to the nearest registered directory, except in a repository inside it', async () => {
    expect((await locatePlace(at('web/sub'))).project?.name).toBe('web');
    expect((await locatePlace(at('web/nested'))).project?.name).toBe('nested');
    expect(await locatePlace(at('web/vendor'))).toMatchObject({ sehDir: null, project: null });
  });

  it('runs no git for it in Changes, Worktrees, marks, counts, commit and push', async () => {
    const message = rootGit ? null : 'web/';
    expect(await call<ChangesSnapshotDto>(IPC.changesStatus, scope('web'))).toMatchObject({ state: 'project-plain', message, entries: [] });
    expect(await call<WorktreesSnapshotDto>(IPC.worktreesList, scope('web'))).toMatchObject({ state: 'project-plain', message, entries: [] });
    expect(await call<ChangeMarksDto | null>(IPC.changesMarks, scope('web'))).toBeNull();
    expect((await call<Record<string, number | null>>(IPC.changesCounts, scope())).web).toBeNull();
    expect((await call<ChangeActionResultDto>(IPC.changesCommit, scope('web'), 'm')).ok).toBe(false);
    expect((await call<ChangeActionResultDto>(IPC.changesPush, scope('web'))).ok).toBe(false);
  });

  it('lists its tasks, says it has no repository and gives its directory as the checkout of its sessions', async () => {
    cwd = at('web');
    const snapshot = await call<SehSnapshotDto>(IPC.sehTasksList, scope());
    if (snapshot.state !== 'ok' || snapshot.seh === undefined) throw new Error('no tasks');
    expect(snapshot.tasks.map((t) => [t.key, t.status.kind, t.worktree])).toEqual([['001-a', 'group', null]]);
    expect(snapshot.seh.projects.map((p) => [p.name, p.noRepo === true])).toEqual([['api', false], ['web', true], ['nested', true]]);
    expect(snapshot.seh.noRepo).toMatchObject({ path: 'web/', rootRepo: rootGit, baseBranchSet: false });
    expect(snapshot.seh.directoryErrors).toEqual([]);
    const context = await call<SehTaskContextDto>(IPC.sehTasksContext, scope());
    expect([context.own, context.sessions.map((s) => s.checkout)]).toEqual([at('web'), [at('web')]]);
  });

  it('takes its directory, and nothing else of it, as a place for a shell and for Files', async () => {
    for (const kind of ['repo', 'files'] as const) {
      expect(await resolveView(cwd, 'web', at('web'), kind)).toMatchObject({ root: at('web'), keySuffix: `\u0000p:web\u0000wt:${at('web')}` });
      for (const other of [at('web/sub'), at('web/nested'), at('api'), root, at('gone'), '']) await expect(resolveView(cwd, 'web', other, kind), other).rejects.toThrow('Worktree not available');
    }
    expect((await call<WorktreesSnapshotDto>(IPC.worktreesList, scope('web'))).seh?.dir).toBe(at('web'));
  });

  it('names the nearest project that holds the view, and what has a repository', async () => {
    const place = async (): Promise<SehPlaceDto> => (await call<SehPlaceDto | null>(IPC.sehTasksPlace, scope()))!;
    expect(await place()).toMatchObject({ own: root, nearest: null, repos: { api: 'git', web: 'none', nested: 'none' }, rootRepo: rootGit });
    cwd = at('web/nested');
    expect((await place()).nearest).toBe('nested');
    cwd = at('web/sub');
    expect((await place()).nearest).toBe('web');
    git(at('web/nested'), 'init', '-q');
    cwd = at('web/nested');
    expect(await place()).toMatchObject({ nearest: 'nested', repos: { nested: 'git' } });
  });

  it('becomes a project with git after git init, with the same directory as its place', async () => {
    git(at('web'), 'init', '-q');
    expect((await call<ChangesSnapshotDto>(IPC.changesStatus, scope('web'))).state).toBe('ok');
    expect((await resolveView(cwd, 'web', at('web'), 'repo')).root).toBe(at('web'));
  });
});
