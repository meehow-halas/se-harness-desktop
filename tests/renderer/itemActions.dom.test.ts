// @vitest-environment jsdom
import fs from 'node:fs';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcHandleTarget } from '../../src/main/ipc';
import { registerSehTasksIpc } from '../../src/main/seh/ipc';
import { promptPathTexts } from '../../src/main/sessions/insertedPaths';
import { TasksPanel } from '../../src/renderer/tasks/TasksPanel';
import { useSehTaskContext, useSehTasks } from '../../src/renderer/tasks/useSehTasks';
import { useTaskRunner } from '../../src/renderer/tasks/useTaskRunner';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { IPC, type SessionDto, type SessionStartDto, type ShellScopeDto, type WorkspaceDto } from '../../src/shared/api';
import type { SehItemSessionDto, SehSnapshotDto, SehTasksChangedEvent } from '../../src/shared/sehTasks';
import { sehDirectory, tempDir, write } from '../main/sehFixtures';

// "Plan it" of a parked item (116): the real panel and runner over the real main-process handlers and real files.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: string;
// Where the session of a session view was started.
let directory: string;
let view: Root | null = null;
let container: HTMLDivElement;
let unwatch: () => Promise<unknown>;
let scopeNo = 0;
let mode: 'session' | 'workspace';
let ended: boolean;
let builtIn: 'claude-code' | 'omp';
let inserted: [string, string, boolean][];
let accepts: boolean;
let copied: string[];
let started: SessionStartDto[];
let start: () => Promise<SessionDto | null>;
let workspaces: { id: string; name: string; directory: string }[];
let itemSessions: (folders: string[]) => SehItemSessionDto[];
let opened: string[];
let announced: string[];

const scopeNow = (): ShellScopeDto => ({ kind: mode, id: `p${scopeNo}` });

class NoopObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

function stub(): unknown {
  const listeners = new Set<(event: SehTasksChangedEvent) => void>();
  const main = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const ipc: IpcHandleTarget = { handle: (channel, listener) => void main.set(channel, listener) };
  registerSehTasksIpc(ipc, {
    rootFor: () => directory,
    sessionsOf: () => [],
    itemSessionsOf: (...folders) => itemSessions(folders),
    workspacesOf: () => workspaces,
    send: (e) => listeners.forEach((l) => l(e)),
  });
  const call = (channel: string) => async (...args: unknown[]) => main.get(channel)?.(undefined, ...args);
  unwatch = () => call(IPC.sehTasksUnwatch)(scopeNow());
  const tasks: Record<string, unknown> = {
    list: call(IPC.sehTasksList),
    context: call(IPC.sehTasksContext),
    readDoc: call(IPC.sehTasksReadDoc),
    watch: call(IPC.sehTasksWatch),
    unwatch: call(IPC.sehTasksUnwatch),
    chooseProject: call(IPC.sehTasksChooseProject),
    onChanged: (listener: (event: SehTasksChangedEvent) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const sessions = {
    promptPaths: (_id: string, paths: string[]) => promptPathTexts(directory, paths),
    insertCommand: async (id: string, text: string, wait: boolean) => {
      inserted.push([id, text, wait]);
      return accepts;
    },
  };
  const spaces: Record<string, unknown> = { tasks, sessions, clipboard: { writeText: async (text: string) => void copied.push(text) } };
  return new Proxy({}, { get: (_t, ns: string) => new Proxy((spaces[ns] ?? {}) as Record<string, unknown>, { get: (of, method: string) => of[method] ?? (method.startsWith('on') ? () => () => undefined : async () => undefined) }) });
}

function Host() {
  const scope = scopeNow();
  const tasks = useSehTasks(scope);
  const context = useSehTaskContext(scope, tasks.snapshot, 0);
  const runner = useTaskRunner({
    openSessionId: mode === 'session' ? scope.id : null,
    openSessionProfileId: 'h1',
    knownWorkspaces: () => workspaces.map((w) => ({ ...w, projectId: 'p1', harnessProfileId: 'h1', directoryMissing: false }) as WorkspaceDto),
    listProjectId: 'p1',
    profiles: [{ id: 'h1', name: 'Harness', builtIn, resolvedPath: '/bin/h', enabled: true } as never],
    profileName: () => 'Harness',
    startAndShow: (_ws, input) => {
      started.push(input);
      return start();
    },
    showStartFailure: () => undefined,
    showHarness: () => undefined,
    announce: (text) => void announced.push(text),
  });
  return createElement(TasksPanel, {
    scope,
    name: 'Backend',
    mode: mode === 'session' ? 'session' : 'scope',
    tasks,
    context,
    ended,
    isStarting: runner.isStarting,
    isPlanning: runner.isPlanning,
    onRun: () => undefined,
    onPlan: (snapshot: Extract<SehSnapshotDto, { state: 'ok' }>, run) => void runner.runItem(snapshot, run),
    onOpenSession: (session) => void opened.push(session.id),
  });
}

const tick = (): Promise<void> => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
async function until(expected: () => boolean): Promise<void> {
  for (let i = 0; i < 500 && !expected(); i++) await tick();
  expect(expected()).toBe(true);
}
const all = (selector: string): HTMLElement[] => [...document.body.querySelectorAll<HTMLElement>(selector)];
const row = (name: string): HTMLElement => all('[role="treeitem"]').find((e) => e.querySelector('.files-row__name')?.textContent === name) as HTMLElement;
const press = (el: Element): void => void act(() => void el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
const button = (label: string): HTMLElement => all('button').find((b) => (b.getAttribute('aria-label') ?? b.textContent) === label) as HTMLElement;
const menuItem = (label: string): HTMLElement => all('[role="menuitem"]').find((e) => e.textContent?.startsWith(label)) as HTMLElement;
const lines = (): string[] => all('.tasks-actions p').map((p) => p.textContent ?? '');
const toasts = (): string[] => all('.toast__text').map((n) => n.textContent ?? '');
const disabled = (el: HTMLElement): boolean => el.getAttribute('aria-disabled') === 'true';

async function show(title = 'Idea'): Promise<void> {
  if (view === null) {
    view = createRoot(container);
    act(() => view?.render(createElement(ToastProvider, null, createElement(Host))));
  }
  await until(() => row('Backlog') !== undefined);
  if (row(title) === undefined) press(row('Backlog'));
  await until(() => row(title) !== undefined);
  press(row(title));
  await until(() => button('Plan it') !== undefined && !lines().includes('Reading the workspaces…'));
}
async function plan(option?: string): Promise<string> {
  const before = inserted.length;
  if (option === undefined) press(button('Plan it'));
  else {
    press(button('More Plan it options'));
    press(menuItem(option));
  }
  await until(() => inserted.length > before);
  await tick();
  return inserted[inserted.length - 1][1];
}

const item = (file: string, title: string): void => write(root, file, `---\ntitle: ${title}\n---\nbody\n`);

beforeEach(() => {
  scopeNo += 1;
  mode = 'session';
  ended = false;
  builtIn = 'claude-code';
  inserted = [];
  accepts = true;
  copied = [];
  started = [];
  start = async () => ({ id: 'new1', harnessProfileId: 'h1' }) as SessionDto;
  workspaces = [];
  itemSessions = () => [];
  opened = [];
  announced = [];
  root = tempDir();
  directory = root;
  vi.stubGlobal('IntersectionObserver', NoopObserver);
  vi.stubGlobal('ResizeObserver', NoopObserver);
  (window as unknown as { seh: unknown }).seh = stub();
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(async () => {
  if (view) act(() => view?.unmount());
  view = null;
  await unwatch();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
  fs.rmSync(root, { recursive: true, force: true });
});

describe('an ordinary project with seh', () => {
  beforeEach(() => {
    write(root, 'harness.config.json', { seh: { generatedPrefix: 'x-' }, agents: { statuses: { todo: 'new' } } });
    write(root, '.seh/VERSION', '1');
    item('docs/backlog/idea.md', 'Idea');
  });

  it('inserts one planit line with the item, its history line and archive, and the mode line', async () => {
    await show();
    const text = await plan();
    expect(text.startsWith('/x-planit Plan a new task from the backlog item `docs/backlog/idea.md`. ')).toBe(true);
    expect(text).not.toContain('\n');
    expect(text.split('docs/backlog/idea.md')).toHaveLength(2);
    expect(text).toContain('`- YYYY-MM-DD: moved to plan <key>`');
    expect(text).toContain('`docs/archive/backlog/`');
    expect(text).toContain('after all its specs are saved');
    expect(text).toContain('in any language');
    expect(text).toContain('-2, -3 to a taken name');
    expect(text.endsWith('End with each spec key and whether the move is committed.')).toBe(true);
    expect(text).not.toMatch(/["']|commit of the spec/);
    expect(inserted).toEqual([['p' + scopeNo, text, false]]);
    expect(announced).toContain('Command inserted. Press Enter to run it.');
    expect((await plan('Plan it with critical questions')).split('\n')[1]).toBe('Mode: critical');
    expect((await plan('Plan it autonomously')).split('\n')[1]).toBe('Mode: autonomous');
  });

  it('copies the whole text of a refused insertion', async () => {
    accepts = false;
    await show();
    const text = await plan();
    expect(toasts()).toEqual(['The plan request for "Idea" was not inserted, the harness does not accept pasted text yet.']);
    press(button('Copy request'));
    await until(() => copied.length === 1);
    expect(copied).toEqual([text]);
    expect(toasts()).toContain('Request copied');
  });

  it('says that a new session did not become ready, with the request to copy', async () => {
    mode = 'workspace';
    workspaces = [{ id: 'w1', name: 'Backend', directory: root }];
    accepts = false;
    await show();
    await plan();
    expect(toasts()).toEqual(['The harness did not become ready. The plan request for "Idea" was not inserted.']);
    expect(button('Copy request')).toBeDefined();
  });

  it.each([
    ['claude-code', true],
    ['omp', false],
  ] as const)('says that a long text may not start the skill only in Claude Code (%s)', async (kind, said) => {
    builtIn = kind;
    // A long prefix: a file name alone cannot push the line past the limit.
    write(root, 'harness.config.json', { seh: { generatedPrefix: `${'x'.repeat(100)}-` }, agents: {} });
    const long = `${'a'.repeat(240)}.md`;
    item(`docs/backlog/${long}`, 'Long one');
    await show('Long one');
    const text = await plan();
    expect(text.length).toBeGreaterThan(790);
    expect(toasts()).toEqual(said ? [`The request is long. Claude Code may not start /${'x'.repeat(100)}-planit from it.`] : []);
    await show();
    await plan();
    expect(toasts()).toEqual(said ? [`The request is long. Claude Code may not start /${'x'.repeat(100)}-planit from it.`] : []);
  });

  it('keeps a disabled "Plan it" focusable with its reason: ended session, unreadable item, unreadable config', async () => {
    ended = true;
    await show();
    const described = (): string | null | undefined => document.getElementById(button('Plan it').getAttribute('aria-describedby') ?? '')?.textContent;
    expect([disabled(button('Plan it')), described()]).toEqual([true, 'Session has ended']);
    act(() => button('Plan it').focus());
    expect(document.activeElement).toBe(button('Plan it'));
    press(button('Plan it'));
    await tick();
    expect(inserted).toEqual([]);
    ended = false;
    fs.chmodSync(`${root}/docs/backlog/idea.md`, 0o000);
    await until(() => described() === "Can't read this item");
    fs.chmodSync(`${root}/docs/backlog/idea.md`, 0o644);
    write(root, 'harness.config.json', '{');
    await until(() => described() === "harness.config.json can't be read");
  });

  it('starts one session for the item and disables only it meanwhile', async () => {
    mode = 'workspace';
    workspaces = [{ id: 'w1', name: 'Backend', directory: root }];
    item('docs/backlog/other.md', 'Other');
    let ready: (session: SessionDto) => void = () => undefined;
    start = () => new Promise((resolve) => (ready = resolve));
    await show();
    press(button('Plan it'));
    await until(() => lines().includes('Starting a session…'));
    press(button('Plan it'));
    press(row('Other'));
    await until(() => !disabled(button('Plan it')));
    expect(started).toHaveLength(1);
    expect(started[0].item).toEqual({ path: `${root}/docs/backlog/idea.md` });
    expect(started[0].task).toBeUndefined();
    await act(async () => ready({ id: 'new1', harnessProfileId: 'h1' } as SessionDto));
    await until(() => inserted.length === 1);
    expect([inserted[0][0], inserted[0][2]]).toEqual(['new1', true]);
  });

  it('counts the open sessions of the item on its row and in its actions', async () => {
    itemSessions = (folders) => folders.map((folder) => ({ id: 's9', name: 'Plan Idea', workspaceId: 'w1', workspaceName: 'Backend', projectId: 'p1', item: `${folder}/idea.md` }));
    await show();
    await until(() => button('Sessions: 1') !== undefined);
    expect([...row('Idea').querySelectorAll('.chip')].map((c) => c.textContent)).toEqual(['Sessions: 1']);
    press(button('Sessions: 1'));
    expect(opened).toEqual(['s9']);
  });
});

describe('a project without seh', () => {
  beforeEach(() => item('docs/backlog/idea.md', 'Idea'));

  it('inserts a prompt with no command, approval only in the interactive mode', async () => {
    await show();
    const text = await plan();
    expect(text.split('\n')[0]).toBe('Write a spec from the backlog item `docs/backlog/idea.md`.');
    expect(text).not.toMatch(/^\/|planit/);
    expect(text).toContain('in docs/features as <number>-<slug>.feature.md');
    expect(text).toContain('docs/archive/features');
    expect(text).toContain('status (todo)');
    expect(text).toContain('Implement nothing. Do not commit or push.');
    expect(text).toContain('get my approval');
    expect(announced).toContain('Prompt inserted. Press Enter to send it.');
    for (const option of ['Plan it with critical questions', 'Plan it autonomously']) expect(await plan(option)).not.toContain('approval');
    expect(toasts()).toEqual([]);
  });
});

describe('a seh directory with artifacts', () => {
  beforeEach(() => {
    sehDirectory(root, true);
    write(root, '.seh/VERSION', '1');
    write(root, 'harness.config.json', { seh: { generatedPrefix: 'x-', generatedFrom: '1' }, agents: {} });
    write(root, 'projects/app/harness.config.project.json', {});
    write(root, 'projects/web/harness.config.project.json', {});
    item('docs/backlog/idea.md', 'Idea');
    item('projects/app/docs/backlog/own.md', 'Own');
    item('app/docs/backlog/code.md', 'Code');
  });

  it('names the chosen project, and says not to commit an item outside the task directory', async () => {
    await show();
    const shared = await plan();
    expect(shared).toContain('`docs/backlog/idea.md` for project `app`. ');
    expect(shared).toContain('Do not pass the old or new item path to the commit of the spec.');
    expect(lines()).toContain('Shared item. The plan is made for app.');
    await show('Code');
    expect(await plan()).toContain('Do not pass the old or new item path');
    await show('Own');
    const own = await plan();
    expect(own).toContain('`projects/app/docs/backlog/own.md` for project `app`');
    expect(own).not.toContain('commit of the spec');
    expect(lines().join()).not.toContain('Shared item');
  });

  it('offers a new session when the session was not started in the seh directory', async () => {
    directory = `${root}/app`;
    workspaces = [{ id: 'w1', name: 'Seh', directory: root }];
    await show('Code');
    await until(() => disabled(button('Plan it')));
    expect(lines().join()).toContain('seh works only in a session started in');
    press(button('Run in new session'));
    press(menuItem('Plan it'));
    await until(() => inserted.length === 1);
    expect(inserted.map(([id, , wait]) => [id, wait])).toEqual([['new1', true]]);
    expect([started[0].directory, started[0].item?.project]).toEqual([root, 'app']);
  });

  it('gives a plain prompt the project, its repository and task directory when seh is gone', async () => {
    fs.rmSync(`${root}/.seh`, { recursive: true, force: true });
    await show();
    const text = await plan();
    expect(text).toContain('The repository of project app is app and its task directory is projects/app.');
    expect(text).toContain('in projects/app/docs/features as');
    expect(text).toContain('projects/app/docs/archive/features');
  });

  it('is disabled without seh when the project has no directory, also for a shared item', async () => {
    fs.rmSync(`${root}/.seh`, { recursive: true, force: true });
    fs.rmSync(`${root}/app`, { recursive: true, force: true });
    await show();
    expect(disabled(button('Plan it'))).toBe(true);
    expect(lines().join()).toContain('app: Directory not found');
  });
});
