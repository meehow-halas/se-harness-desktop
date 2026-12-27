import { existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import { SehChoices } from '../../src/main/seh/sehChoice';
import { registerSehTasksIpc, type SehTasksIpcDeps } from '../../src/main/seh/ipc';
import { readSehPrompts, readSehViewSnapshot } from '../../src/main/seh/sehView';
import { SehWatches } from '../../src/main/seh/sehWatch';
import { STRINGS } from '../../src/renderer/projects/strings';
import { promptFiles } from '../../src/renderer/tasks/plainPrompt';
import { taskActions } from '../../src/renderer/tasks/taskRules';
import { sehTaskOfPrompt, SessionTasks, SessionTaskStore, type AmbiguousKey, type SehPromptProject } from '../../src/main/seh/sessionTasks';
import { SessionStore } from '../../src/main/sessions/sessionStore';
import { IPC } from '../../src/shared/api';
import type { SehTaskContextDto, SehTaskDto } from '../../src/shared/sehTasks';
import { sehDirectory, tempDir, write } from './sehFixtures';

// Sessions of the tasks of a seh directory (112).

const project = (name: string, patch: Partial<SehPromptProject> = {}, keys: string[] = ['001-login']): SehPromptProject => ({
  name,
  prefix: 'x-',
  plain: null,
  root: `/seh/projects/${name}`,
  dir: `/seh/${name}`,
  tasks: keys.map((key) => ({ key, title: null, tracker: null }) as SehTaskDto),
  ...patch,
});

describe('the task a prompt is about', () => {
  const two = { sehDir: '/seh', projects: [project('app'), project('web', { prefix: 'y-' }, ['001-login', '002-cart'])] };
  const about = async (prompt: string, seh = two): Promise<unknown[]> => {
    const { found, ambiguous } = await sehTaskOfPrompt(seh, prompt, null);
    return [found === null ? null : `${found.seh?.project}/${found.task.key}`, ambiguous];
  };
  const both: AmbiguousKey = { key: '001-login', projects: ['app', 'web'] };

  it('takes `<project>/<key>` in the form of that project, and a bare key that one project holds', async () => {
    expect(await about('/y-runit web/001-login')).toEqual(['web/001-login', []]);
    expect(await about('/x-runit web/001-login')).toEqual([null, []]);
    expect(await about('/y-doit 002-cart')).toEqual(['web/002-cart', []]);
  });

  it('says every bare key that several projects hold, only for a task command or prompt', async () => {
    expect(await about('/x-runit 001-login')).toEqual([null, [both]]);
    expect(await about('/y-doit 002-cart 001-login')).toEqual(['web/002-cart', [both]]);
    expect(await about('/commit 001-login')).toEqual([null, []]);
    expect(await about('please look at 001-login')).toEqual([null, []]);
  });

  it('takes a plain line only for a project without seh', async () => {
    expect(await about('Implement task web/001-login.')).toEqual([null, []]);
    const plain = { sehDir: '/seh', projects: [project('app'), project('web', { plain: 'not-set-up' })] };
    expect(await about('Implement task web/001-login.', plain)).toEqual(['web/001-login', []]);
    expect(await about('/x-runit web/001-login', plain)).toEqual([null, []]);
  });
});

describe('the message about an ambiguous key', () => {
  it('names every key with its projects, and the form to use', () => {
    expect(STRINGS.tasks.ambiguousKey('S', [{ key: '001', projects: ['a', 'b', 'c'] }])).toBe('001 is in a, b and c. Session "S" was not linked to it. Write <project>/<key>.');
    expect(STRINGS.tasks.ambiguousKey('S', [{ key: '001', projects: ['a', 'b'] }, { key: '002', projects: ['a', 'b'] }])).toBe(
      '001 is in a and b. 002 is in a and b. Session "S" was not linked to them. Write <project>/<key>.',
    );
  });
});

describe('in a seh directory on disk', () => {
  let root: string;
  let db: Db;
  let store: SessionStore;
  let tasks: SessionTasks;
  let choices: SehChoices;
  let cwd: string;
  let said: [string, AmbiguousKey[]][];

  const addSession = (id: string): void =>
    store.insert({ id, workspaceId: 'w1', harnessProfileId: 'h1', name: `Claude ${id}`, nameSource: 'default', model: null, initialPrompt: null, tmuxName: `seh-${id}`, createdAt: '2026-12-23T00:00:00.000Z', directory: null, agentSessionId: null });
  const nameOf = (id: string): string | undefined => store.get(id)?.name;

  beforeEach(() => {
    root = tempDir();
    sehDirectory(root, true);
    mkdirSync(path.join(root, '.seh'));
    write(root, 'harness.config.json', { seh: { generatedPrefix: 'x-' }, agents: { statuses: { todo: 'new', done: 'finished' } } });
    for (const name of ['app', 'web']) {
      write(root, `projects/${name}/harness.config.project.json`, { agents: { baseBranch: 'main' } });
      write(root, `projects/${name}/docs/features/001-login.feature.md`, '---\ntitle: Login\nstatus: new\n---\n');
    }
    write(root, 'projects/web/docs/features/002-cart.feature.md', '---\ntitle: Cart\nstatus: new\n---\n');
    write(root, 'projects/web/docs/prompt/002-cart.prompt.md', 'prompt');
    db = openDatabase(path.join(root, '.seh', 'app.db'));
    runMigrations(db);
    db.exec(`INSERT INTO harness_profiles (id, name, command) VALUES ('h1', 'Claude', 'claude')`);
    db.exec(`INSERT INTO projects (id, name, harness_profile_id, directory, created_at) VALUES ('p1', 'Shop', 'h1', '/x', 'now')`);
    db.exec(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, x, y, width, height, created_at) VALUES ('w1', 'p1', 'Backend', 'h1', 0, 0, 100, 100, 'now')`);
    store = new SessionStore(db);
    cwd = root;
    said = [];
    const records = new Map<string, unknown>();
    choices = new SehChoices({ get: (key, fallback) => records.get(key) ?? fallback, set: (key, value) => void records.set(key, value) });
    tasks = new SessionTasks({
      links: new SessionTaskStore(db),
      names: store,
      autoName: () => false,
      directoryOf: () => cwd,
      changed: () => undefined,
      seh: readSehPrompts,
      ambiguous: (id, keys) => void said.push([id, keys]),
      startsWith: (id, sehDir, name) => choices.startsWith(id, sehDir, name),
      shownBy: (id, sehDir) => choices.shownBy(id, sehDir),
    });
    addSession('s1');
  });

  afterEach(() => {
    db.close();
    rmSync(root, { recursive: true, force: true });
  });

  it('names the session with the project, links the task and remembers it', async () => {
    await tasks.onPrompt('s1', '/x-runit web/002-cart');
    expect(nameOf('s1')).toBe('Run web/002 Cart');
    expect(tasks.sessionsOf(path.join(root, 'projects/web')).map((s) => s.taskKey)).toEqual(['002-cart']);
    expect(tasks.sessionsOf(path.join(root, 'projects/app'))).toEqual([]);
    expect(tasks.namedBy('s1')).toEqual({ sehDir: root, project: 'web', key: '002-cart' });
  });

  it('counts a reference to a prompt file for the project that holds it', async () => {
    await tasks.onPrompt('s1', `@${root}/projects/web/docs/prompt/002-cart.prompt.md`, root);
    expect(tasks.namedBy('s1')?.project).toBe('web');
  });

  it('says an ambiguous key once for one prompt, and links nothing', async () => {
    await tasks.onPrompt('s1', '/x-runit 001-login');
    await tasks.onPrompt('s1', '/x-runit 001-login');
    expect(said).toEqual([['s1', [{ key: '001-login', projects: ['app', 'web'] }]]]);
    expect([nameOf('s1'), tasks.namedBy('s1')]).toEqual(['Claude s1', null]);
  });

  it('starts a session of an action, and a child of an agent, with the project of its task', async () => {
    addSession('s2');
    addSession('s3');
    await tasks.opened('s1', 'doit', '001-login', 'web');
    expect([nameOf('s1'), choices.shownBy('s1', root)]).toEqual(['Do web/001 Login', 'web']);
    await tasks.startedBy('s2', 's1', '/x-runit app/001-login');
    await tasks.startedBy('s3', 's1', 'tidy up');
    expect([choices.shownBy('s2', root), choices.shownBy('s3', root)]).toEqual(['app', 'web']);
  });

  async function context(sessionId: string, deps: Partial<SehTasksIpcDeps> = {}): Promise<SehTaskContextDto> {
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
    registerSehTasksIpc(
      { handle: (channel, listener) => void handlers.set(channel, listener) },
      {
        rootFor: () => cwd,
        sessionsOf: (...roots) => tasks.sessionsOf(...roots),
        workspaceOf: () => 'w2',
        namedBy: (id) => tasks.namedBy(id),
        workspacesOf: () => [
          { id: 'w1', name: 'Out', directory: '/', projectId: 'p1' },
          { id: 'w3', name: 'Other', directory: root, projectId: 'p1' },
          { id: 'w2', name: 'Own', directory: path.join(root, 'web'), projectId: 'p1' },
        ],
        send: () => undefined,
        choices,
        ...deps,
      },
    );
    return (await handlers.get(IPC.sehTasksContext)?.({}, { kind: 'session', id: sessionId })) as SehTaskContextDto;
  }

  // Without seh a prompt names the directory to work in: that is where the checkout warning looks.
  it('reports the project directory as the checkout of a project without seh, though sessions start above it', async () => {
    await tasks.opened('s1', 'doit', '001-login', 'web');
    rmSync(path.join(root, '.seh'), { recursive: true, force: true });
    const got = await context('s1');
    expect([got.own, got.sessions.map((s) => s.checkout)]).toEqual([path.join(root, 'web'), [path.join(root, 'web')]]);
  });

  it('gives paths to existing files of the project and its repository for a plain prompt', async () => {
    write(root, 'projects/web/docs/feature-log/002-cart.log.md', 'log');
    const snapshot = await readSehViewSnapshot(root, root, { project: () => 'web' });
    const task = snapshot.tasks.find((t) => t.key === '002-cart') as SehTaskDto;
    const files = promptFiles(snapshot.root, task, true);
    expect([files.spec, files.prompt, files.log].map((file) => file !== null && existsSync(file) && file.startsWith(path.join(root, 'projects/web')))).toEqual([true, true, true]);
    expect(snapshot.seh?.projectDir).toBe(path.join(root, 'web'));
  });

  // Written until it arrives (fs.watch).
  it('reports the shared config file appearing, after which the line about seh goes', async () => {
    rmSync(path.join(root, 'harness.config.json'));
    const read = () => readSehViewSnapshot(root, root, { project: () => 'web' });
    expect((await read()).plain?.reason).toBe('not-set-up');
    const changed: string[] = [];
    const watches = new SehWatches((key) => void changed.push(key));
    await watches.watch('v', root);
    for (let i = 0; i < 40 && changed.length === 0; i += 1) {
      write(root, 'harness.config.json', { seh: { generatedPrefix: 'x-' }, agents: { statuses: { todo: `new-${i}` } } });
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    watches.unwatch('v');
    expect(changed).toContain('v');
    expect((await read()).plain).toBeUndefined();
  }, 20_000);

  it('offers "Check it" for an archived task in review, with `artifacts`', async () => {
    write(root, 'harness.config.json', { seh: { generatedPrefix: 'x-' }, agents: { statuses: { todo: 'new', 'in review': 'review', done: 'finished' } } });
    write(root, 'projects/web/docs/archive/features/003-old.feature.md', '---\ntitle: Old\nstatus: review\n---\n');
    const snapshot = await readSehViewSnapshot(root, root, { project: () => 'web' });
    const old = snapshot.tasks.find((t) => t.key === '003-old') as SehTaskDto;
    expect(taskActions(old, false, { ended: false, noWorkspace: null, starting: false }).actions.map((a) => a.skill)).toEqual(['checkit']);
  });

  // The files of a project move between its repository and the seh directory (`moveit`); the links stay where made.
  it('counts a link made in the project directory, for that project only', async () => {
    addSession('s2');
    new SessionTaskStore(db).link('s2', path.join(root, 'web'), '001-login', '2026-12-23T00:00:00.000Z');
    choices.startsWith('s1', root, 'web');
    expect((await context('s1')).sessions.map((s) => [s.id, s.taskKey])).toEqual([['s2', '001-login']]);
    choices.startsWith('s1', root, 'app');
    expect((await context('s1')).sessions).toEqual([]);
  });

  it('offers no new session while the session was started in the seh directory', async () => {
    await tasks.opened('s1', 'doit', '001-login', 'web');
    const got = await context('s1');
    expect([got.seh?.elsewhere, got.workspaces, got.seh?.named]).toEqual([false, [], { project: 'web', key: '001-login' }]);
    expect(got.sessions.map((s) => s.id)).toEqual(['s1']);
  });

  it('offers the workspace of a session started elsewhere, else every workspace of the seh directory', async () => {
    cwd = path.join(root, 'web');
    const own = await context('s1');
    expect([own.seh?.elsewhere, own.workspaces.map((w) => [w.id, w.projectId])]).toEqual([true, [['w2', 'p1']]]);
    expect((await context('s1', { workspaceOf: () => 'w1' })).workspaces.map((w) => w.id)).toEqual(['w3', 'w2']);
  });
});
