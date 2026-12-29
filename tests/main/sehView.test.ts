import { rmSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { IPC, type FilePreviewDto } from '../../src/shared/api';
import type { SehSnapshotDto } from '../../src/shared/sehTasks';
import { SehChoices } from '../../src/main/seh/sehChoice';
import { registerSehTasksIpc } from '../../src/main/seh/ipc';
import { SehWatches } from '../../src/main/seh/sehWatch';
import { git, repo, sehDirectory, tempDir, write } from './sehFixtures';

// The Tasks of a seh directory (111): one project at a time, its counts, the choice and the documents allowed.

type Snapshot = Extract<SehSnapshotDto, { state: 'ok' }>;

const spec = (status: string): string => `---\ntitle: T\nstatus: ${status}\n---\nbody\n`;

let root: string;
let records: Map<string, unknown>;
let choices: SehChoices;
let handlers: Map<string, (...args: unknown[]) => unknown>;
let directories: Map<string, string>;
let sent: string[];

const call = <T>(channel: string, ...args: unknown[]): Promise<T> => Promise.resolve(handlers.get(channel)!({}, ...args)) as Promise<T>;
const pane = (id: string) => ({ kind: 'workspace' as const, id });
const list = async (id: string): Promise<Snapshot> => {
  const snapshot = await call<SehSnapshotDto>(IPC.sehTasksList, pane(id));
  if (snapshot.state !== 'ok') throw new Error('no tasks');
  return snapshot;
};
const keys = (s: Snapshot): string[] => s.tasks.map((t) => t.key);
const task = (project: string, key: string, status: string, folder = 'features'): void =>
  write(root, `projects/${project}/docs/${folder}/${key}.feature.md`, spec(status));

beforeEach(() => {
  root = tempDir();
  sehDirectory(root, true);
  write(root, 'harness.config.json', { seh: { generatedPrefix: 'x-' }, agents: { statuses: { 'in review': 'review', implemented: 'built', 'in progress': 'doing', todo: 'new', done: 'fin' } } });
  write(root, 'projects/app/harness.config.project.json', { agents: {} });
  write(root, 'projects/web/harness.config.project.json', { agents: { statuses: { 'in progress': 'wip' } } });
  records = new Map();
  choices = new SehChoices({ get: (key, fallback) => records.get(key) ?? fallback, set: (key, value) => void records.set(key, value) });
  handlers = new Map();
  sent = [];
  directories = new Map([['root', root]]);
  registerSehTasksIpc(
    { handle: (channel, listener) => void handlers.set(channel, listener as (...args: unknown[]) => unknown) },
    { choices, rootFor: (scope) => directories.get(scope.id) ?? null, sessionsOf: () => [], workspacesOf: () => [], send: (e) => sent.push(e.scopeKey) },
  );
});
afterEach(async () => {
  for (const id of directories.keys()) await call(IPC.sehTasksUnwatch, pane(id));
  rmSync(root, { recursive: true, force: true });
});

describe('the snapshot of a seh directory', () => {
  it('lists the chosen project with its own statuses, prefix and task folder', async () => {
    task('app', '001-a', 'doing');
    task('web', '002-w', 'wip');
    const first = await list('root');
    expect([first.seh?.project, keys(first), first.prefix, first.tasks[0].status]).toEqual(['app', ['001-a'], 'x-', { kind: 'group', group: 1, raw: 'doing' }]);
    expect(first.seh?.taskDir).toBe(path.join('projects', 'app'));
    await call(IPC.sehTasksChooseProject, pane('root'), 'web');
    const second = await list('root');
    expect([second.seh?.project, keys(second), second.tasks[0].status]).toEqual(['web', ['002-w'], { kind: 'group', group: 1, raw: 'wip' }]);
  });

  it('keeps an unfinished archived task under its status, and a done one archived', async () => {
    task('app', '001-a', 'review', 'archive/features');
    task('app', '002-b', 'fin', 'archive/features');
    const snapshot = await list('root');
    expect(snapshot.tasks.map((t) => [t.key, t.archived])).toEqual([['002-b', true], ['001-a', false]]);
  });

  it('marks a task with a worktree that holds no seh file, and adds no row for another worktree', async () => {
    task('app', '001-a', 'new');
    for (const name of ['001-a', 'other']) git(path.join(root, 'app'), 'worktree', 'add', '-q', '-b', name, path.join(root, 'app', '.git', 'seh-worktrees', name));
    const snapshot = await list('root');
    expect(keys(snapshot)).toEqual(['001-a']);
    // No `.seh/` here, so a plain prompt would name the worktree (112).
    const tree = path.join(root, 'app', '.git', 'seh-worktrees', '001-a');
    expect(snapshot.tasks[0].worktree).toEqual({ branch: '001-a', dir: tree, checkout: tree });
    expect(snapshot.tasks[0].docs.spec.state).toBe('file');
  });

  it('lists the same task for a view on the directory, a task directory and a project repository', async () => {
    task('app', '001-a', 'new');
    directories.set('task-dir', path.join(root, 'projects', 'app'));
    directories.set('code', path.join(root, 'app'));
    for (const id of ['root', 'task-dir', 'code']) expect([id, keys(await list(id))]).toEqual([id, ['001-a']]);
  });

  it('reads documents only from the task folders of registered projects', async () => {
    task('app', '001-a', 'new');
    task('web', '002-w', 'new');
    write(root, 'docs/features/009-root.feature.md', spec('new'));
    const read = (file: string) => call<FilePreviewDto>(IPC.sehTasksReadDoc, pane('root'), path.join(root, file));
    expect((await read('projects/web/docs/features/002-w.feature.md')).kind).toBe('text');
    await expect(read('docs/features/009-root.feature.md')).rejects.toThrow('Not a task document');
    write(root, 'seh.workspace.json', { projects: { app: 'app' }, artifacts: {} });
    await expect(read('projects/web/docs/features/002-w.feature.md')).rejects.toThrow('Not a task document');
  });

  it('shows the config error of the chosen project only, and of every project for the shared file', async () => {
    task('app', '001-a', 'new');
    task('web', '002-w', 'new');
    write(root, 'projects/app/harness.config.project.json', '{');
    const broken = await list('root');
    expect(broken.seh?.configErrors).toEqual([{ file: path.join('projects', 'app', 'harness.config.project.json'), reason: 'It is not valid JSON.' }]);
    expect(broken.groups).toEqual([]);
    await call(IPC.sehTasksChooseProject, pane('root'), 'web');
    expect((await list('root')).seh?.configErrors).toEqual([]);
    write(root, 'harness.config.json', '{');
    expect((await list('root')).seh?.configErrors.map((e) => e.file)).toEqual(['harness.config.json']);
  });

  it('lists with the default statuses, without errors, when only the shared file is missing', async () => {
    task('app', '001-a', 'todo');
    rmSync(path.join(root, 'harness.config.json'));
    const snapshot = await list('root');
    expect([snapshot.configError, snapshot.tasks[0].status, snapshot.plain?.reason]).toEqual([null, { kind: 'group', group: 0, raw: 'todo' }, 'not-installed']);
  });

  it('says what is wrong with the registry and with a registered directory', async () => {
    write(root, 'seh.workspace.json', { projects: {}, artifacts: {} });
    expect((await list('root')).seh?.registry).toEqual({ kind: 'empty', reason: '', setup: '/x-setit' });
    write(root, 'seh.workspace.json', '{ no');
    expect((await list('root')).seh?.registry).toEqual({ kind: 'invalid', reason: 'It is not valid JSON.', setup: '/x-setit' });
    task('app', '001-a', 'new');
    write(root, 'seh.workspace.json', { projects: { app: 'app', gone: 'nowhere' }, artifacts: {} });
    const snapshot = await list('root');
    expect(snapshot.seh?.projects.map((p) => p.name)).toEqual(['app', 'gone']);
    expect(snapshot.seh?.directoryErrors).toEqual([{ path: 'nowhere/', why: 'missing', detail: '' }]);
    expect(keys(snapshot)).toEqual(['001-a']);
  });

  it('gives each project the count of its step closest to done, only while a Tasks tab is open', async () => {
    repo(path.join(root, 'docs-repo'));
    write(root, 'seh.workspace.json', { projects: { app: 'app', web: 'web', docs: 'docs-repo' }, artifacts: {} });
    write(root, 'projects/docs/harness.config.project.json', { agents: {} });
    task('app', '001-a', 'review');
    task('app', '002-a', 'review', 'archive/features');
    task('app', '003-a', 'built');
    task('web', '004-w', 'wip');
    task('docs', '005-d', 'new');
    task('docs', '006-d', 'fin', 'archive/features');
    await call(IPC.sehTasksWatch, pane('root'));
    expect((await list('root')).seh?.projects.map((p) => p.count)).toEqual([null, null, null]);
    await call(IPC.sehTasksWatchCounts, pane('root'));
    expect((await list('root')).seh?.projects.map((p) => p.count)).toEqual([{ n: 2, status: 'review' }, { n: 1, status: 'wip' }, null]);
    // A project that is not chosen: its change is reported and read again. Written until it arrives (fs.watch).
    sent.length = 0;
    for (let i = 0; i < 40 && sent.length === 0; i += 1) {
      task('web', `10${i}-w`, 'review');
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    expect(sent).toContain('workspace:root');
    expect((await list('root')).seh?.projects[1].count?.status).toBe('review');
  }, 20_000);
});

describe('a view that follows the files', () => {
  // Repeated until reported: the first write after a watch starts can be lost.
  const reported = async (change: (i: number) => void): Promise<void> => {
    await list('root');
    sent.length = 0;
    for (let i = 0; i < 40 && sent.length === 0; i += 1) {
      change(i);
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    expect(sent).toContain('workspace:root');
  };

  it('follows each config file, a new worktree and a project that appears', async () => {
    task('app', '001-a', 'new');
    write(root, 'seh.workspace.json', { projects: { app: 'app', late: 'late' }, artifacts: {} });
    await call(IPC.sehTasksWatch, pane('root'));
    for (const file of ['harness.config.json', 'harness.config.local.json', 'projects/app/harness.config.project.json', 'projects/app/harness.config.project.local.json']) {
      await reported((i) => write(root, file, { agents: { statuses: { todo: `new-${i}` } } }));
    }
    await reported((i) => git(path.join(root, 'app'), 'worktree', 'add', '-q', '-b', `001-a-${i}`, path.join(root, 'app', '.git', 'seh-worktrees', i === 0 ? '001-a' : `x${i}`)));
    await call(IPC.sehTasksChooseProject, pane('root'), 'late');
    expect((await list('root')).seh?.directoryErrors).toHaveLength(1);
    repo(path.join(root, 'late'));
    await reported((i) => task('late', `00${i}-l`, 'new'));
    expect((await list('root')).seh?.directoryErrors).toEqual([]);
  }, 60_000);

  it('reports a change still waiting when the same view is watched again', async () => {
    task('app', '001-a', 'new');
    const changed: string[] = [];
    const watches = new SehWatches((key) => changed.push(key));
    await watches.watch('v', root);
    task('app', '002-b', 'new');
    // At once: before the watcher's own delayed read.
    await watches.watch('v', root);
    // The notice follows the read of the view's folders.
    for (let i = 0; i < 100 && changed.length === 0; i += 1) await new Promise((resolve) => setTimeout(resolve, 20));
    expect(changed).toContain('v');
    watches.unwatch('v');
    watches.unwatch('v');
  });

  it('shows the same tasks after the files move into the repository and back', async () => {
    task('web', '002-w', 'new');
    await call(IPC.sehTasksChooseProject, pane('root'), 'web');
    expect(keys(await list('root'))).toEqual(['002-w']);
    rmSync(path.join(root, 'projects'), { recursive: true });
    write(root, 'web/harness.config.json', { agents: {} });
    write(root, 'web/docs/features/002-w.feature.md', spec('todo'));
    write(root, 'seh.workspace.json', { projects: { app: 'app', web: 'web' } });
    rmSync(path.join(root, '.git'), { recursive: true });
    const moved = await list('root');
    expect([moved.seh?.project, moved.seh?.taskDir, keys(moved)]).toEqual(['web', 'web', ['002-w']]);
  });
});

describe('the project of a view', () => {
  it('is fixed when a session is created and falls back when it leaves the registry', async () => {
    directories.set('a', root);
    choices.viewing(null);
    await choices.created('a', path.join(root, 'web'));
    await choices.created('b', root);
    choices.viewing('a');
    await choices.created('c', root);
    const held = (id: string) => (records.get(`seh.project.session:${id}`) as { name: string } | undefined)?.name;
    expect([held('a'), held('b'), held('c')]).toEqual(['web', 'app', 'web']);
    await call(IPC.sehTasksChooseProject, pane('root'), 'web');
    await choices.created('d', root);
    expect(held('c')).toBe('web');
    write(root, 'seh.workspace.json', { projects: { app: 'app' }, artifacts: {} });
    expect((await list('root')).seh?.project).toBe('app');
  });

  it('starts a pane without a choice from its directory, the last choice, then the first entry', async () => {
    directories.set('in-web', path.join(root, 'web'));
    directories.set('other', root);
    expect((await list('in-web')).seh?.project).toBe('web');
    expect((await list('root')).seh?.project).toBe('app');
    await call(IPC.sehTasksChooseProject, pane('root'), 'web');
    expect((await list('other')).seh?.project).toBe('web');
  });
});
