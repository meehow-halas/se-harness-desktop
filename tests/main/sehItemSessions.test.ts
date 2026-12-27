import { chmodSync, existsSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import { registerSehTasksIpc } from '../../src/main/seh/ipc';
import { SessionTasks, SessionTaskStore } from '../../src/main/seh/sessionTasks';
import { readSehPrompts } from '../../src/main/seh/sehView';
import { SessionStore } from '../../src/main/sessions/sessionStore';
import { IPC } from '../../src/shared/api';
import { ITEM_COMMAND_LIMIT, itemCommandText, itemPlainText, submittedItem } from '../../src/shared/itemPrompt';
import type { SehSnapshotDto, SehTaskContextDto } from '../../src/shared/sehTasks';
import { repo, sehDirectory, tempDir, write } from './sehFixtures';

// The sessions that plan a parked item (116), over real files and the real store.

let root: string;
let db: Db;
let store: SessionStore;
let tasks: SessionTasks;
let cwd: string;
let started: [string, string][];
let handlers: Map<string, (...args: unknown[]) => unknown>;

const addSession = (id: string): void =>
  store.insert({ id, workspaceId: 'w1', harnessProfileId: 'h1', name: `Claude ${id}`, nameSource: 'default', model: null, initialPrompt: null, tmuxName: `seh-${id}`, createdAt: '2026-12-23T00:00:00.000Z', directory: null, agentSessionId: null });

const nameOf = (id: string): string | undefined => store.get(id)?.name;
const tasksOn = (): SessionTasks =>
  new SessionTasks({
    links: new SessionTaskStore(db),
    names: store,
    autoName: (id, prompt) => store.setAutoName(id, prompt.slice(0, 20)),
    directoryOf: () => cwd,
    changed: () => undefined,
    seh: readSehPrompts,
    startsWith: (id, _dir, name) => void started.push([id, name]),
  });

const pane = { kind: 'workspace' as const, id: 'w1' };
const call = <T>(channel: string): Promise<T> => Promise.resolve(handlers.get(channel)!({}, pane)) as Promise<T>;

beforeEach(() => {
  root = tempDir();
  cwd = root;
  started = [];
  db = openDatabase(path.join(tempDir(), 'app.db'));
  runMigrations(db);
  db.exec(`INSERT INTO harness_profiles (id, name, command) VALUES ('h1', 'Claude', 'claude')`);
  db.exec(`INSERT INTO projects (id, name, harness_profile_id, directory, created_at) VALUES ('p1', 'Shop', 'h1', '/x', 'now')`);
  db.exec(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, x, y, width, height, created_at) VALUES ('w1', 'p1', 'Backend', 'h1', 0, 0, 100, 100, 'now')`);
  store = new SessionStore(db);
  tasks = tasksOn();
  handlers = new Map();
  registerSehTasksIpc(
    { handle: (channel, listener) => void handlers.set(channel, listener as (...args: unknown[]) => unknown) },
    {
      rootFor: () => cwd,
      sessionsOf: (...roots) => tasks.sessionsOf(...roots),
      itemSessionsOf: (...folders) => tasks.itemSessionsOf(...folders),
      workspacesOf: () => [],
      send: () => undefined,
    },
  );
});
afterEach(() => {
  db.close();
  rmSync(root, { recursive: true, force: true });
});

const items = async (): Promise<NonNullable<Extract<SehSnapshotDto, { state: 'ok' }>['items']>> => {
  const snapshot = await call<SehSnapshotDto>(IPC.sehTasksList);
  if (snapshot.state !== 'ok') throw new Error('no tasks');
  return snapshot.items ?? [];
};
// Which item each session is counted on, as the view matches them.
const counted = async (): Promise<string[]> => {
  const listed = await items();
  const context = await call<SehTaskContextDto>(IPC.sehTasksContext);
  return (context.itemSessions ?? []).map((s) => `${s.id} ${path.relative(root, listed.find((i) => i.realPath === s.item)?.absolutePath ?? '?')}`).sort();
};

const command = (file: string, project: string | null = null): string => itemCommandText({ prefix: 'x-', path: file, project, noCommit: false, mode: 'autonomous' });

describe('the longest seh text', () => {
  it('fits the limit of Claude Code and still names its item and project', () => {
    const file = `/tmp/${'a b/'.repeat(40)}docs/backlog/`.padEnd(197, 'z') + '.md';
    const project = 'p'.repeat(30);
    expect(file).toHaveLength(200);
    const text = itemCommandText({ prefix: '_', path: file, project, noCommit: true, mode: 'autonomous' });
    expect(text.length).toBeLessThanOrEqual(ITEM_COMMAND_LIMIT);
    expect(submittedItem(text.split('\n')[0])).toEqual({ prefix: '_', path: file, project });
  });
});

describe('an item of an ordinary project', () => {
  beforeEach(() => {
    repo(root);
    write(root, 'harness.config.json', { seh: { generatedPrefix: 'x-' }, agents: {} });
    write(root, 'docs/backlog/idea.md', '---\ntitle: A better search\n---\ntext\n');
    write(root, 'docs/backlog/two words.md', 'text\n');
    write(root, 'docs/features/idea.feature.md', '---\nstatus: todo\n---\n');
    addSession('s1');
    addSession('s2');
  });

  it('names and links the session a submitted text is for, also with a space in the file name, and after a restart', async () => {
    await tasks.onPrompt('s1', command('docs/backlog/idea.md'), root);
    await tasks.onPrompt('s2', itemPlainText({ path: path.join(root, 'docs/backlog/two words.md'), seh: null, features: 'docs/features', archived: 'docs/archive/features', status: 'todo', mode: 'critical' }), null);
    expect([nameOf('s1'), nameOf('s2')]).toEqual(['Plan A better search', 'Plan two words']);
    expect(await counted()).toEqual(['s1 docs/backlog/idea.md', 's2 docs/backlog/two words.md']);
    // No task of the same name takes them, and no notice about a task.
    expect((await call<SehTaskContextDto>(IPC.sehTasksContext)).sessions).toEqual([]);
    expect(tasks.namedBy('s1')).toBeNull();
    tasks = tasksOn();
    expect(await counted()).toHaveLength(2);
  });

  it('keeps a name the user gave, and counts the session opened from the item', async () => {
    store.rename('s1', 'Mine');
    await tasks.openedItem('s1', path.join(root, 'docs/backlog/idea.md'), null);
    await tasks.openedItem('s2', path.join(root, 'docs/backlog/idea.md'), null);
    expect([nameOf('s1'), nameOf('s2')]).toEqual(['Mine', 'Plan A better search']);
    expect(await counted()).toEqual(['s1 docs/backlog/idea.md', 's2 docs/backlog/idea.md']);
  });

  it('links nothing for a file that is no item of the project', async () => {
    write(root, 'docs/backlog/sub/deep.md', 'x');
    write(root, 'other/note.md', 'x');
    symlinkSync(path.join(root, 'other/note.md'), path.join(root, 'docs/backlog/link.md'));
    for (const file of ['docs/backlog/sub/deep.md', 'other/note.md', 'docs/backlog/gone.md', 'docs/backlog/link.md']) await tasks.onPrompt('s1', command(file), root);
    expect(await counted()).toEqual([]);
    expect(nameOf('s1')).not.toMatch(/^Plan /);
  });

  it('writes nothing in the backlog folders', async () => {
    const before = readdirSync(path.join(root, 'docs/backlog')).map((f) => [f, readFileSync(path.join(root, 'docs/backlog', f), 'utf8')]);
    await tasks.openedItem('s1', path.join(root, 'docs/backlog/idea.md'), null);
    await tasks.onPrompt('s2', command('docs/backlog/idea.md'), root);
    await counted();
    expect(readdirSync(path.join(root, 'docs/backlog')).map((f) => [f, readFileSync(path.join(root, 'docs/backlog', f), 'utf8')])).toEqual(before);
    expect(existsSync(path.join(root, 'docs/archive'))).toBe(false);
  });

  it('says that an item cannot be read, and drops the row once the file is moved', async () => {
    chmodSync(path.join(root, 'docs/backlog/idea.md'), 0o000);
    expect((await items()).map((i) => [i.fileName, i.unreadable ?? false])).toContainEqual(['idea.md', true]);
    chmodSync(path.join(root, 'docs/backlog/idea.md'), 0o644);
    renameSync(path.join(root, 'docs/backlog/idea.md'), path.join(root, 'idea.md'));
    expect((await items()).map((i) => i.fileName)).toEqual(['two words.md']);
  });
});

describe('an item of a seh directory', () => {
  beforeEach(() => {
    sehDirectory(root, true);
    write(root, 'harness.config.json', { seh: { generatedPrefix: 'x-' }, agents: {} });
    write(root, 'projects/app/harness.config.project.json', {});
    write(root, 'projects/web/harness.config.project.json', {});
    write(root, '.seh/VERSION', '1');
    write(root, 'docs/backlog/idea.md', '---\ntitle: Shared idea\n---\n');
    write(root, 'projects/app/docs/backlog/idea.md', '---\ntitle: App idea\n---\n');
    write(root, 'app/docs/backlog/code.md', 'x');
    addSession('s1');
    addSession('s2');
  });

  it('marks the items outside the task directory', async () => {
    const found = (await items()).map((i) => [path.relative(root, i.absolutePath), i.shared, i.outsideTaskDir ?? false]).sort();
    expect(found).toEqual([
      ['app/docs/backlog/code.md', false, true],
      ['docs/backlog/idea.md', true, true],
      ['projects/app/docs/backlog/idea.md', false, false],
    ]);
  });

  it('takes the project from the text, and tells a shared item from a project item of the same file name', async () => {
    await tasks.onPrompt('s1', command('docs/backlog/idea.md', 'app'), root);
    await tasks.onPrompt('s2', command('projects/app/docs/backlog/idea.md', 'app'), root);
    expect([nameOf('s1'), nameOf('s2')]).toEqual(['Plan app/Shared idea', 'Plan app/App idea']);
    expect(await counted()).toEqual(['s1 docs/backlog/idea.md', 's2 projects/app/docs/backlog/idea.md']);
  });

  it('starts a session of an item with its project, and links no item of another project', async () => {
    await tasks.openedItem('s1', path.join(root, 'docs/backlog/idea.md'), 'web');
    await tasks.openedItem('s2', path.join(root, 'projects/app/docs/backlog/idea.md'), 'web');
    expect(started).toEqual([['s1', 'web']]);
    expect([nameOf('s1'), nameOf('s2')]).toEqual(['Plan web/Shared idea', 'Claude s2']);
  });
});
