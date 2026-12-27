import { mkdirSync, renameSync, rmSync, symlinkSync, chmodSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IPC, type FilePreviewDto } from '../../src/shared/api';
import type { SehSnapshotDto } from '../../src/shared/sehTasks';
import { registerSehTasksIpc } from '../../src/main/seh/ipc';
import { repo, sehDirectory, tempDir, write } from './sehFixtures';

const counted: string[] = [];
vi.mock('../../src/main/seh/sehView', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/main/seh/sehView')>();
  return { ...real, readProjectCount: (...args: Parameters<typeof real.readProjectCount>) => (counted.push(args[1]), real.readProjectCount(...args)) };
});

// The parked items of `docs/backlog/` (115), over the real handlers and real files.

type Snapshot = Extract<SehSnapshotDto, { state: 'ok' }>;

let root: string;
let handlers: Map<string, (...args: unknown[]) => unknown>;
let directories: Map<string, string>;
let sent: string[];

const call = <T>(channel: string, ...args: unknown[]): Promise<T> => Promise.resolve(handlers.get(channel)!({}, ...args)) as Promise<T>;
const pane = (id: string) => ({ kind: 'workspace' as const, id });
const list = async (id = 'root'): Promise<Snapshot> => {
  const snapshot = await call<SehSnapshotDto>(IPC.sehTasksList, pane(id));
  if (snapshot.state !== 'ok') throw new Error('no tasks');
  return snapshot;
};
const names = (s: Snapshot): string[] => (s.items ?? []).map((i) => `${i.path}${i.shared ? ' shared' : ''}`);
const item = (file: string, front = ''): void => write(root, file, `${front === '' ? '' : `---\n${front}\n---\n`}text of ${file}\n`);
const read = (file: string): Promise<FilePreviewDto> => call<FilePreviewDto>(IPC.sehTasksReadDoc, pane('root'), file);

// Repeats the change until the view is told: an `fs.watch` can start late.
async function told(change: (turn: number) => void): Promise<void> {
  const before = sent.length;
  for (let turn = 0; turn < 40 && sent.length === before; turn++) {
    change(turn);
    for (let i = 0; i < 20 && sent.length === before; i++) await new Promise((r) => setTimeout(r, 20));
  }
  expect(sent.length).toBeGreaterThan(before);
}

beforeEach(() => {
  root = tempDir();
  handlers = new Map();
  sent = [];
  directories = new Map([['root', root]]);
  registerSehTasksIpc(
    { handle: (channel, listener) => void handlers.set(channel, listener as (...args: unknown[]) => unknown) },
    { rootFor: (scope) => directories.get(scope.id) ?? null, sessionsOf: () => [], workspacesOf: () => [], send: (e) => sent.push(e.scopeKey) },
  );
});
afterEach(async () => {
  for (const id of directories.keys()) await call(IPC.sehTasksUnwatch, pane(id));
  rmSync(root, { recursive: true, force: true });
});

describe('the items of an ordinary project', () => {
  it('lists the files directly in docs/backlog, newest first, undated last', async () => {
    repo(root);
    write(root, 'harness.config.json', { agents: {} });
    item('docs/backlog/b-old.md', 'date: 2026-01-02\ntitle: Old one\ntype: fix\ntags: [ui, later]');
    item('docs/backlog/new.md', 'date: 2026-03-01');
    item('docs/backlog/a-old.md', 'date: 2026-01-02');
    item('docs/backlog/plain.md');
    item('docs/backlog/bad-date.md', 'date: 2026-02-30');
    item('docs/backlog/README.md');
    item('docs/backlog/notes.txt');
    item('docs/backlog/sub/deep.md');
    item('docs/archive/backlog/gone.md');
    const items = (await list()).items ?? [];
    expect(items.map((i) => i.fileName)).toEqual(['new.md', 'a-old.md', 'b-old.md', 'bad-date.md', 'plain.md']);
    expect(items[2]).toEqual({ fileName: 'b-old.md', path: 'docs/backlog/b-old.md', absolutePath: path.join(root, 'docs/backlog/b-old.md'), title: 'Old one', type: 'fix', date: '2026-01-02', tags: ['ui', 'later'], shared: false, realPath: path.join(root, 'docs/backlog/b-old.md') });
    expect([items[3].date, items[4].title, items[4].date]).toEqual([null, 'plain', null]);
  });

  it('has no items key without a listed file', async () => {
    write(root, 'harness.config.json', { agents: {} });
    item('docs/backlog/README.md');
    expect('items' in (await list())).toBe(false);
  });

  it('takes the root from an item only without a config and a spec', async () => {
    repo(root);
    item('docs/backlog/idea.md');
    directories.set('below', path.join(root, 'tools'));
    mkdirSync(path.join(root, 'tools'));
    const only = await list('below');
    expect([only.root, only.items?.[0].path, only.plain?.reason, only.tasks]).toEqual([root, path.join(root, 'docs/backlog/idea.md'), 'absent', []]);
    expect(await call(IPC.sehTasksHas, pane('below'))).toBe(true);
    // A config above keeps the root, whatever lies below it.
    write(root, 'harness.config.json', { agents: {} });
    item('tools/docs/backlog/near.md');
    const configured = await list('below');
    expect([configured.root, configured.items?.map((i) => i.fileName)]).toEqual([root, ['idea.md']]);
  });

  it('names a backlog folder that cannot be read and keeps the tasks', async () => {
    write(root, 'docs/features/001-a.feature.md', '---\nstatus: todo\n---\n');
    mkdirSync(path.join(root, 'docs/backlog'), { recursive: true });
    chmodSync(path.join(root, 'docs/backlog'), 0o000);
    const snapshot = await list();
    chmodSync(path.join(root, 'docs/backlog'), 0o755);
    expect([snapshot.folderErrors.map((e) => e.path), snapshot.tasks.map((t) => t.key)]).toEqual([[path.join(root, 'docs/backlog')], ['001-a']]);
  });

  it('reads an item and refuses other files', async () => {
    write(root, 'harness.config.json', { agents: {} });
    item('docs/backlog/idea.md');
    item('docs/backlog/README.md');
    item('docs/backlog/sub/deep.md');
    item('docs/other.md');
    const preview = await read(path.join(root, 'docs/backlog/idea.md'));
    expect(preview.kind === 'text' && preview.text).toBe('text of docs/backlog/idea.md\n');
    for (const file of ['docs/backlog/README.md', 'docs/backlog/sub/deep.md', 'docs/other.md']) await expect(read(path.join(root, file))).rejects.toThrow('Not a task document');
  });

  it('follows the files, also the first backlog folder, and the root it makes', async () => {
    write(root, 'harness.config.json', { agents: {} });
    await call(IPC.sehTasksWatch, pane('root'));
    await told((turn) => item('docs/backlog/idea.md', `title: ${turn}`));
    await told((turn) => (turn === 0 ? renameSync(path.join(root, 'docs/backlog/idea.md'), path.join(root, 'docs/backlog/moved.md')) : item(`docs/backlog/x${turn}.md`)));
    rmSync(path.join(root, 'harness.config.json'));
    await new Promise((r) => setTimeout(r, 400));
    await told(() => rmSync(path.join(root, 'docs/backlog'), { recursive: true, force: true }));
    expect((await call<SehSnapshotDto>(IPC.sehTasksList, pane('root'))).state).toBe('none');
    await told((turn) => item('docs/backlog/again.md', `title: ${turn}`));
    expect((await list()).items?.map((i) => i.fileName)).toEqual(['again.md']);
  }, 30_000);
});

describe('the items of a seh directory', () => {
  const setUp = (artifacts: boolean): void => {
    sehDirectory(root, artifacts);
    write(root, 'harness.config.json', { agents: {} });
    for (const project of ['app', 'web']) write(root, artifacts ? `projects/${project}/harness.config.project.json` : `${project}/harness.config.json`, { agents: {} });
  };

  it('lists the shared ones with every project and the others with theirs, with artifacts', async () => {
    setUp(true);
    item('docs/backlog/all.md', 'date: 2026-05-01');
    item('app/docs/backlog/code.md', 'date: 2026-04-01');
    item('projects/app/docs/backlog/task.md', 'date: 2026-03-01');
    expect(names(await list())).toEqual(['docs/backlog/all.md shared', 'app/docs/backlog/code.md', 'projects/app/docs/backlog/task.md']);
    await call(IPC.sehTasksChooseProject, pane('root'), 'web');
    expect(names(await list())).toEqual(['docs/backlog/all.md shared']);
    for (const file of ['docs/backlog/all.md', 'app/docs/backlog/code.md', 'projects/app/docs/backlog/task.md']) expect((await read(path.join(root, file))).kind).toBe('text');
    item('app/docs/other.md');
    await expect(read(path.join(root, 'app/docs/other.md'))).rejects.toThrow('Not a task document');
  });

  it('lists nothing twice without artifacts, and a linked folder once as shared', async () => {
    setUp(false);
    item('app/docs/backlog/code.md');
    expect(names(await list())).toEqual(['app/docs/backlog/code.md']);
    mkdirSync(path.join(root, 'docs'), { recursive: true });
    symlinkSync(path.join(root, 'app/docs/backlog'), path.join(root, 'docs/backlog'));
    expect(names(await list())).toEqual(['docs/backlog/code.md shared']);
  });

  it('follows each folder without reading the counts again', async () => {
    setUp(true);
    write(root, 'projects/web/docs/features/002-w.feature.md', '---\nstatus: in review\n---\n');
    await call(IPC.sehTasksWatch, pane('root'));
    await call(IPC.sehTasksWatchCounts, pane('root'));
    expect((await list()).seh?.projects[1].count).toEqual({ n: 1, status: 'in review' });
    await new Promise((r) => setTimeout(r, 400));
    await list();
    counted.length = 0;
    for (const folder of ['docs/backlog', 'app/docs/backlog', 'projects/app/docs/backlog']) {
      await told((turn) => item(`${folder}/n.md`, `title: ${turn}`));
      expect((await list()).seh?.projects[1].count).toEqual({ n: 1, status: 'in review' });
      expect(counted).toEqual([]);
    }
    await call(IPC.sehTasksUnwatchCounts, pane('root'));
  }, 30_000);
});
