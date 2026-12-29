import { execFileSync } from 'node:child_process';
import { mkdirSync, realpathSync, renameSync, rmSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { IPC, type ShellScopeDto } from '../../src/shared/api';
import type { ChangeActionResultDto, ChangeMarksDto, ChangesSnapshotDto } from '../../src/shared/changes';
import type { WorktreesSnapshotDto } from '../../src/shared/worktrees';
import { registerSehTasksIpc } from '../../src/main/seh/ipc';
import type { SehPlaceDto } from '../../src/shared/sehTasks';
import { registerChangesIpc } from '../../src/main/changes/ipc';
import type { IpcHandleTarget } from '../../src/main/ipc';
import { ShellService } from '../../src/main/shells/shellService';
import { registerWorktreesIpc } from '../../src/main/worktrees/ipc';
import { resolveView } from '../../src/main/worktrees/viewRoot';
import { viewProject } from '../../src/main/worktrees/viewProject';
import { git, GIT_ENV, repo, sehDirectory, tempDir, write } from './sehFixtures';

// Changes, Worktrees and Files roots of a seh directory with several projects (113).

const saved = { ...process.env };
beforeAll(() => Object.assign(process.env, GIT_ENV));
afterAll(() => {
  process.env = saved;
});

type Handler = (event: unknown, ...args: unknown[]) => unknown;
let handlers: Map<string, Handler>;
let root: string;
let cwd: string;

const target: IpcHandleTarget = { handle: (channel, listener) => void handlers.set(channel, listener as Handler) };
const call = <T,>(channel: string, ...args: unknown[]): Promise<T> => Promise.resolve().then(() => handlers.get(channel)!(undefined, ...args) as T);
const scope = (project?: string): ShellScopeDto => ({ kind: 'session', id: 's1', ...(project === undefined ? {} : { project }) });
const head = (dir: string): string => git(dir, 'rev-parse', 'HEAD');
const indexOf = (dir: string): string => git(dir, 'diff', '--cached', '--name-only');
const status = (project: string, worktree: string | null = null): Promise<ChangesSnapshotDto> => call(IPC.changesStatus, scope(project), worktree);
const paths = async (project: string): Promise<string[]> => (await status(project)).entries.map((e) => e.path);

beforeEach(() => {
  root = tempDir();
  sehDirectory(root, true);
  cwd = root;
  handlers = new Map();
  registerChangesIpc(target, { rootFor: () => cwd });
  registerWorktreesIpc(target, { rootFor: () => cwd });
  write(root, 'app/src/index.ts', 'app\n');
  write(root, 'web/src/index.ts', 'web\n');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('seh project of a request (113)', () => {
  it('lists the changes of the named project only', async () => {
    write(root, 'web/only-web.txt', 'x');
    expect(await paths('app')).toEqual(['src/index.ts']);
    expect(await paths('web')).toEqual(['only-web.txt', 'src/index.ts']);
  });

  it('compares each project with its own base branch, and a broken config leaves the other', async () => {
    git(path.join(root, 'app'), 'branch', 'develop');
    git(path.join(root, 'web'), 'branch', 'trunk');
    write(root, 'harness.config.json', {});
    write(root, 'projects/app/harness.config.project.json', { agents: { baseBranch: 'develop' } });
    write(root, 'projects/web/harness.config.project.json', { agents: { baseBranch: 'trunk' } });
    expect((await status('app')).defaultBase).toBe('refs/heads/develop');
    expect((await status('web')).defaultBase).toBe('refs/heads/trunk');
    write(root, 'projects/app/harness.config.project.json', '{');
    expect((await status('web')).defaultBase).toBe('refs/heads/trunk');
  });

  it('commits in the named project and its worktree, leaving the others and the seh directory', async () => {
    const before = { app: head(path.join(root, 'app')), seh: head(root), index: indexOf(root) };
    expect(await call<ChangeActionResultDto>(IPC.changesCommit, scope('web'), 'change', null)).toEqual({ ok: true });
    expect(git(path.join(root, 'web'), 'log', '--format=%s', '-1')).toBe('change\n');
    expect([head(path.join(root, 'app')), head(root), indexOf(root)]).toEqual([before.app, before.seh, before.index]);
    expect(indexOf(path.join(root, 'app'))).toBe('');
    const tree = path.join(root, 'tree-web');
    git(path.join(root, 'web'), 'worktree', 'add', '-q', '-b', 'topic', tree);
    write(tree, 'in-tree.txt', 'x');
    const webHead = head(path.join(root, 'web'));
    expect(await call<ChangeActionResultDto>(IPC.changesCommit, scope('web'), 'in tree', tree)).toEqual({ ok: true });
    expect(git(tree, 'log', '--format=%s', '-1')).toBe('in tree\n');
    expect(head(path.join(root, 'web'))).toBe(webHead);
  });

  it('says that Commit + Push committed when only the push failed', async () => {
    const web = path.join(root, 'web');
    const remote = path.join(root, 'remote.git');
    execFileSync('git', ['init', '-q', '--bare', remote], { env: GIT_ENV });
    git(web, 'remote', 'add', 'origin', remote);
    git(web, 'push', '-q', '-u', 'origin', 'main');
    rmSync(remote, { recursive: true, force: true });
    const result = await call<ChangeActionResultDto>(IPC.changesCommitPush, scope('web'), 'change', null);
    expect(result).toMatchObject({ ok: false, code: 'git', committed: true });
  });

  it('refuses an unregistered name, a worktree of another project and the seh directory', async () => {
    const tree = path.join(root, 'tree-web');
    git(path.join(root, 'web'), 'worktree', 'add', '-q', '-b', 'topic', tree);
    const before = head(path.join(root, 'web'));
    for (const [project, worktree] of [['nope', null], ['app', tree], ['app', root], ['web', root], ['app', path.join(root, 'web')]] as const) {
      await expect(call(IPC.changesStatus, scope(project), worktree)).rejects.toThrow(/not available/);
      await expect(call(IPC.changesCommit, scope(project), 'm', worktree)).rejects.toThrow(/not available/);
      await expect(call(IPC.changesPush, scope(project), worktree)).rejects.toThrow(/not available/);
      await expect(resolveView(root, project, worktree, 'files')).rejects.toThrow(/not available/);
    }
    expect([head(path.join(root, 'web')), head(path.join(root, 'app'))]).toEqual([before, head(path.join(root, 'app'))]);
  });

  it('refuses a worktree terminal outside the named project', async () => {
    const tree = path.join(root, 'tree-web');
    git(path.join(root, 'web'), 'worktree', 'add', '-q', '-b', 'topic', tree);
    const started: string[] = [];
    const tmux = {
      panes: async () => [],
      createSession: async (o: { cwd: string }) => void started.push(o.cwd),
      killSession: async () => ({ code: 0, stdout: '', stderr: '' }),
      setWindowOption: async () => ({ code: 0, stdout: '', stderr: '' }),
    } as never;
    const shells = new ShellService({
      tmux,
      sessions: { get: () => ({ directory: root, workspaceId: 'w' }) },
      projects: { getWorkspace: () => null, getProject: () => null },
      baseEnv: () => ({ SHELL: '/bin/zsh' }),
      exists: () => true,
    });
    await expect(shells.start({ kind: 'session', id: 's1', worktree: tree, project: 'app' })).rejects.toThrow(/not available/);
    await expect(shells.start({ kind: 'session', id: 's1', worktree: root, project: 'web' })).rejects.toThrow(/not available/);
    await expect(shells.start({ kind: 'session', id: 's1', worktree: tree })).rejects.toThrow(/not available/);
    expect(started).toEqual([]);
    await shells.start({ kind: 'session', id: 's1', worktree: tree, project: 'web' });
    expect(started).toEqual([tree]);
  });

  it('starts in the session directory inside the project, a task worktree too, else in the project directory', async () => {
    const tree = path.join(root, 'app', '.git', 'seh-worktrees', 't1');
    git(path.join(root, 'app'), 'worktree', 'add', '-q', '-b', 't1', tree);
    mkdirSync(path.join(root, 'app', 'sub'));
    expect((await viewProject(tree, 'app')).start).toBe(tree);
    expect((await viewProject(path.join(root, 'app', 'sub'), 'app')).start).toBe(path.join(root, 'app'));
    expect((await viewProject(root, 'app')).start).toBe(path.join(root, 'app'));
    for (const [from, project, shown] of [
      [root, 'web', root],
      [tree, 'app', tree],
      [path.join(root, 'app'), 'web', path.join(root, 'web')],
      [path.join(root, 'app', 'sub'), 'app', path.join(root, 'app', 'sub')],
    ]) {
      expect((await resolveView(from, project, null, 'files')).root).toBe(shown);
    }
  });

  it('places the marks of the named project under the Files root', async () => {
    write(root, 'docs-of-seh.txt', 'x');
    const marks = await call<ChangeMarksDto>(IPC.changesMarks, scope('app'), null);
    expect(marks.entries).toEqual([{ path: 'app/src/index.ts', letter: expect.any(String) }]);
    // A session in `app` with `web` chosen shows the directory of `web`.
    cwd = path.join(root, 'app');
    expect((await call<ChangeMarksDto>(IPC.changesMarks, scope('web'), null)).entries.map((e) => e.path)).toEqual(['src/index.ts']);
  });

  it('counts the uncommitted files of each starting place, not of a task worktree', async () => {
    write(root, 'app/two.txt', 'x');
    write(root, 'app/three.txt', 'x');
    git(path.join(root, 'app'), 'worktree', 'add', '-q', '-b', 't1', path.join(root, 'app', '.git', 'seh-worktrees', 't1'));
    write(root, 'app/.git/seh-worktrees/t1/dirty.txt', 'x');
    git(path.join(root, 'web'), 'add', '-A');
    git(path.join(root, 'web'), 'commit', '-q', '-m', 'w');
    write(root, 'seh.workspace.json', { projects: { app: 'app', web: 'web', docs: 'docs' }, artifacts: {} });
    expect(await call(IPC.changesCounts, scope())).toEqual({ app: 3, web: 0, docs: null });
  });

  it('names a missing project directory and works when it appears', async () => {
    renameSync(path.join(root, 'web'), path.join(root, 'web-away'));
    expect(await status('web')).toMatchObject({ state: 'project-missing', message: 'web', entries: [] });
    expect(await call<WorktreesSnapshotDto>(IPC.worktreesList, scope('web'))).toMatchObject({ state: 'project-missing', message: 'web' });
    expect((await call<WorktreesSnapshotDto>(IPC.worktreesList, scope('app'))).state).toBe('ok');
    renameSync(path.join(root, 'web-away'), path.join(root, 'web'));
    expect((await status('web')).state).toBe('ok');
    rmSync(path.join(root, 'web'), { recursive: true });
    // A `.git` git cannot use.
    mkdirSync(path.join(root, 'web', '.git'), { recursive: true });
    expect(await status('web')).toMatchObject({ state: 'project-not-repo', message: 'web', problem: { path: 'web/', why: 'unreadable' } });
    rmSync(path.join(root, 'web', '.git'), { recursive: true });
    repo(path.join(root, 'web'));
  });

  it('lists the worktrees of the named project with the starting place', async () => {
    const tree = path.join(root, 'tree-web');
    git(path.join(root, 'web'), 'worktree', 'add', '-q', '-b', 'topic', tree);
    const list = await call<WorktreesSnapshotDto>(IPC.worktreesList, scope('web'));
    expect(list.entries.map((e) => [e.path, e.current])).toEqual([[path.join(root, 'web'), false], [tree, false]]);
    expect(list.seh).toEqual({ own: root, start: path.join(root, 'web'), dir: path.join(root, 'web') });
  });
});

describe('project directories of a seh view (113)', () => {
  it('gives each project its directory with links resolved', async () => {
    const real = path.join(root, 'web-real');
    renameSync(path.join(root, 'web'), real);
    symlinkSync(real, path.join(root, 'web'));
    registerSehTasksIpc(target, { rootFor: () => cwd, sessionsOf: () => [], send: () => undefined } as unknown as Parameters<typeof registerSehTasksIpc>[1]);
    const place = await call<SehPlaceDto>(IPC.sehTasksPlace, scope());
    expect(place.dirs).toEqual({ app: realpathSync(path.join(root, 'app')), web: realpathSync(real) });
  });
});
