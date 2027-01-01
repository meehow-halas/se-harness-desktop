// @vitest-environment jsdom
import fs from 'node:fs';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcHandleTarget } from '../../src/main/ipc';
import { registerSehTasksIpc, type SehTasksIpcDeps } from '../../src/main/seh/ipc';
import { SehChoices } from '../../src/main/seh/sehChoice';
import type { TaskRun } from '../../src/renderer/tasks/TaskActions';
import { TasksPanel } from '../../src/renderer/tasks/TasksPanel';
import { useSehTaskContext, useSehTasks } from '../../src/renderer/tasks/useSehTasks';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { IPC, type ShellScopeDto } from '../../src/shared/api';
import type { SehTasksChangedEvent } from '../../src/shared/sehTasks';
import { git, sehDirectory, tempDir, write } from '../main/sehFixtures';
import { memoryStore, TRACKER_STATUSES, trackerService } from '../fixtures/sehTracker';

// The Tasks tab on a seh directory (111), over the real main-process handlers and real files.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: string;
let view: Root | null = null;
let container: HTMLDivElement;
let notify: () => void;
let unwatch: () => Promise<unknown>;
let scopeNo = 0;
// The session view of 112: its kind, what main knows about the session, and the runs asked for.
let kind: 'workspace' | 'session' = 'workspace';
let deps: Partial<SehTasksIpcDeps> = {};
let runs: TaskRun[] = [];
// The lines the view put into the harness input.
const sent: string[] = [];
const scopeNow = (): ShellScopeDto => ({ kind, id: `w${scopeNo}` });

class NoopObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

const spec = (title: string, status: string): string => `---\ntitle: ${title}\nstatus: ${status}\n---\nbody\n`;
// A todo task has a prompt too: without one it is unready (127).
const task = (project: string, key: string, title: string, status: string): void => {
  write(root, `projects/${project}/docs/features/${key}.feature.md`, spec(title, status));
  if (status === 'todo') write(root, `projects/${project}/docs/prompt/${key}.prompt.md`, 'Build it.\n');
};

function stub(): unknown {
  const listeners = new Set<(event: SehTasksChangedEvent) => void>();
  const main = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const ipc: IpcHandleTarget = { handle: (channel, listener) => void main.set(channel, listener) };
  registerSehTasksIpc(ipc, { rootFor: () => root, sessionsOf: () => [], workspacesOf: () => [], send: (e) => listeners.forEach((l) => l(e)), ...deps });
  const call = (channel: string) => async (...args: unknown[]) => main.get(channel)?.(undefined, ...args);
  const scope = scopeNow();
  notify = () => listeners.forEach((l) => l({ scopeKey: `${kind}:w${scopeNo}` }));
  unwatch = () => call(IPC.sehTasksUnwatch)(scope);
  const tasks: Record<string, unknown> = {
    list: call(IPC.sehTasksList),
    context: call(IPC.sehTasksContext),
    readDoc: call(IPC.sehTasksReadDoc),
    watch: call(IPC.sehTasksWatch),
    unwatch: call(IPC.sehTasksUnwatch),
    chooseProject: call(IPC.sehTasksChooseProject),
    watchCounts: call(IPC.sehTasksWatchCounts),
    unwatchCounts: call(IPC.sehTasksUnwatchCounts),
    trackerRefresh: call(IPC.sehTrackerRefresh),
    trackerClose: call(IPC.sehTrackerClose),
    trackerRead: call(IPC.sehTrackerRead),
    trackerAllow: call(IPC.sehTrackerAllow),
    trackerWithdraw: call(IPC.sehTrackerWithdraw),
    trackerShow: call(IPC.sehTrackerShow),
    onChanged: (listener: (event: SehTasksChangedEvent) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return new Proxy({}, { get: (_t, ns: string) => (ns === 'tasks' ? tasks : new Proxy({}, { get: (_u, method: string) => (method.startsWith('on') ? () => () => undefined : async () => undefined) })) });
}

function Host() {
  const scope = scopeNow();
  const tasks = useSehTasks(scope);
  const context = useSehTaskContext(scope, tasks.snapshot, 0);
  return createElement(TasksPanel, { scope, name: 'Backend', mode: kind === 'session' ? 'session' : 'scope', tasks, context, isStarting: () => false, isPlanning: () => false, onPlan: () => undefined, onRun: (_snapshot: unknown, run: TaskRun) => void runs.push(run), onOpenSession: () => undefined, onInsertText: (line: string) => void sent.push(line) });
}

const tick = (): Promise<void> => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));

// The reads run git, so a loaded machine needs longer: wait for what is expected, not for a fixed time.
async function until(expected: () => boolean): Promise<void> {
  for (let i = 0; i < 500 && !expected(); i++) await tick();
  expect(expected()).toBe(true);
}

async function open(expected: () => boolean): Promise<void> {
  view = createRoot(container);
  act(() => view?.render(createElement(ToastProvider, null, createElement(Host))));
  await until(expected);
}

const rows = (): string[] => [...container.querySelectorAll('.tasks-row .files-row__name')].map((e) => e.textContent ?? '');
const trigger = (): HTMLButtonElement | null => container.querySelector('.tasks-project .select__trigger');
const text = (): string => document.body.textContent ?? '';
const press = (el: Element): void =>
  void act(() => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

const option = (name: string): Element | undefined => [...document.querySelectorAll('[role="option"]')].find((o) => o.getAttribute('aria-label')?.startsWith(name) || o.textContent === name);

async function choose(name: string, expected: () => boolean): Promise<void> {
  press(trigger() as Element);
  await until(() => option(name) !== undefined);
  press(option(name) as Element);
  await until(expected);
}

beforeEach(() => {
  scopeNo += 1;
  kind = 'workspace';
  deps = {};
  runs = [];
  root = tempDir();
  sehDirectory(root, true);
  write(root, 'harness.config.json', { agents: {} });
  write(root, 'projects/app/harness.config.project.json', { agents: {} });
  write(root, 'projects/web/harness.config.project.json', { agents: {} });
  task('app', '001-a', 'App task', 'in review');
  task('web', '002-w', 'Web task', 'todo');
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
  container.remove();
  vi.unstubAllGlobals();
  fs.rmSync(root, { recursive: true, force: true });
});

describe('the seh project selector', () => {
  it('names each project with its count, switches the list and says so once', async () => {
    await open(() => trigger()?.textContent?.includes('app, 1 in review') === true);
    expect(rows()).toEqual(['App task']);
    expect(container.textContent).toContain('seh project');
    act(() => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      trigger()?.focus();
    });
    await until(() => document.querySelector('[role="tooltip"]')?.textContent === 'app · 1 in review');
    await choose('web', () => container.textContent?.includes('Showing tasks of web') === true);
    expect(rows()).toEqual(['Web task']);
    expect(container.textContent).toContain('Showing tasks of web');
    expect(trigger()?.textContent).toContain('web');
  });

  it('falls back with a toast when the chosen project leaves, and the focus stays off the body', async () => {
    await open(() => trigger() !== null);
    await choose('web', () => rows()[0] === 'Web task');
    act(() => trigger()?.focus());
    write(root, 'seh.workspace.json', { projects: { app: 'app' }, artifacts: {} });
    act(() => notify());
    await until(() => text().includes('web is no longer') && rows()[0] === 'App task');
    expect(rows()).toEqual(['App task']);
    expect(trigger()).toBeNull();
    expect(text()).toContain('web is no longer a seh project here. Showing app.');
    expect(document.activeElement).not.toBe(document.body);
  });

  it('keeps the select while the chosen project is empty, and shows one banner for its problems', async () => {
    fs.rmSync(`${root}/projects/web`, { recursive: true });
    write(root, 'projects/web/harness.config.project.json', '{');
    write(root, 'seh.workspace.json', { projects: { app: 'app', web: 'web', gone: 'nowhere' }, artifacts: {} });
    await open(() => trigger() !== null);
    await choose('web', () => container.textContent?.includes('No tasks yet') === true);
    expect(trigger()).not.toBeNull();
    expect(rows()).toEqual([]);
    expect(container.textContent).toContain('No tasks yet. Specs in projects/web/docs/features appear here.');
    const banners = container.querySelectorAll('.tasks-problems');
    expect(banners).toHaveLength(1);
    expect([...banners[0].querySelectorAll('p')].map((p) => p.textContent)).toEqual(["Can't read projects/web/harness.config.project.json. It is not valid JSON.", 'nowhere/: Directory not found. Create it or correct the path in seh.workspace.json.']);
    expect(banners[0].querySelectorAll('button')).toHaveLength(1);
  });

  it('moves focus off the body when the select goes away with its list open', async () => {
    await open(() => trigger() !== null);
    act(() => trigger()?.focus());
    press(trigger() as Element);
    await until(() => option('web') !== undefined);
    await until(() => document.activeElement?.closest('.list-popover') !== null && document.activeElement !== document.body);
    write(root, 'seh.workspace.json', { projects: { app: 'app' }, artifacts: {} });
    act(() => notify());
    await until(() => trigger() === null);
    await until(() => document.activeElement !== document.body);
    expect(document.activeElement?.closest('.tasks-panel')).not.toBeNull();
  });

  it('shows one empty state, not the saved search and no document prompt, for a project without tasks', async () => {
    await open(() => trigger() !== null);
    await choose('web', () => rows()[0] === 'Web task');
    const search = container.querySelector('.list-toolbar input') as HTMLInputElement;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(search, 'nothing');
      search.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await choose('app', () => rows().length === 1);
    fs.rmSync(`${root}/projects/web/docs`, { recursive: true });
    await choose('web', () => text().includes('No tasks yet'));
    expect(text()).not.toContain('No tasks match');
    expect(text()).not.toContain('Select a task to see its documents');
  });

  it('wraps every option of the project list, with a count or without', async () => {
    await open(() => trigger() !== null);
    press(trigger() as Element);
    await until(() => option('web') !== undefined);
    expect([...document.querySelectorAll('[role="option"]')].map((o) => o.classList.contains('list-item--wrap'))).toEqual([true, true]);
  });

  it('keeps the focus off the body when a Retry pressed while focused goes away', async () => {
    write(root, 'projects/app/harness.config.project.json', '{');
    await open(() => container.querySelector('.tasks-problems button') !== null);
    const retry = container.querySelector('.tasks-problems button') as HTMLButtonElement;
    act(() => retry.focus());
    act(() => {
      retry.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    });
    write(root, 'projects/app/harness.config.project.json', { agents: {} });
    act(() => notify());
    await until(() => container.querySelector('.tasks-problems') === null);
    await until(() => document.activeElement !== document.body);
  });

  it('says what is wrong with an empty and an invalid registry', async () => {
    write(root, 'seh.workspace.json', { projects: {}, artifacts: {} });
    await open(() => container.textContent?.includes('No projects') === true);
    expect(container.textContent).toContain('No projects in seh.workspace.json. Run the seh setup skill in a harness in the seh directory to add one.');
    expect(container.querySelector('button')?.textContent).toBe('Refresh');
    write(root, 'seh.workspace.json', '{ no');
    act(() => notify());
    await until(() => container.textContent?.includes("Can't read") === true);
    expect(container.textContent).toContain("Can't read seh.workspace.json. It is not valid JSON.");
    expect(container.querySelector('button')?.textContent).toBe('Retry');
  });

  it('shows a task with an open change with its mark, the changes and the actions that build it', async () => {
    write(root, 'projects/app/docs/feature-log/001-a.log.md', '| date | agent | action | note |\n|---|---|---|---|\n| 2026-12-01 | implementer | implemented | done |\n| 2026-12-02 | architect | spec change | spec change: wider |\n');
    await open(() => container.querySelector('.tasks-row') !== null);
    press(container.querySelector('.tasks-row') as Element);
    await until(() => container.textContent?.includes('Changes to build') === true);
    expect([...container.querySelectorAll('.tasks-row .chip')].map((c) => c.textContent)).toContain('changed');
    expect(container.textContent).toContain('Changes to build');
    expect(container.textContent).toContain('Show log');
    expect([...container.querySelectorAll('.tasks-actions .split-button__main')].map((b) => b.textContent)).toEqual(['Run it', 'Do it']);
  });
});

describe('task actions of a seh directory (112)', () => {
  const button = (label: string): HTMLButtonElement | undefined =>
    [...document.querySelectorAll<HTMLButtonElement>('button, [role="menuitem"]')].find((b) => b.textContent?.trim().startsWith(label));

  const select = async (): Promise<void> => {
    // Main is stubbed again: the test has set what it answers by now.
    (window as unknown as { seh: unknown }).seh = stub();
    await open(() => rows().length > 0);
    press(container.querySelector('.tasks-row') as Element);
  };

  it('offers a new session when this one was started elsewhere, in the chosen workspace', async () => {
    kind = 'session';
    deps = {
      rootFor: () => `${root}/app`,
      workspaceOf: () => 'w1',
      workspacesOf: () => [{ id: 'w1', name: 'Backend', directory: root, projectId: 'p1' }],
    };
    // seh installed: its commands need a session started in the seh directory.
    fs.mkdirSync(`${root}/.seh`);
    write(root, 'harness.config.json', { agents: { statuses: { todo: 'todo', done: 'done' } } });
    task('app', '001-a', 'App task', 'todo');
    await select();
    await until(() => button('Run in new session') !== undefined && text().includes('seh works only in a session started in'));
    expect(button('Run it')?.getAttribute('aria-disabled')).toBe('true');
    press(button('Run in new session') as Element);
    await until(() => document.querySelector('[role="menuitem"]') !== null);
    press(document.querySelector('[role="menuitem"]') as Element);
    expect(runs.map((r) => [r.task.key, r.skill, r.workspaceId, r.projectId])).toEqual([['001-a', 'runit', 'w1', 'p1']]);
  });

  it('offers Resume in a new session, described by its line, and closes that menu when a task gets into progress (130)', async () => {
    kind = 'session';
    let workspaces = [{ id: 'w1', name: 'Backend', directory: root, projectId: 'p1' }];
    deps = { rootFor: () => `${root}/app`, workspaceOf: () => 'w1', workspacesOf: () => workspaces };
    fs.mkdirSync(`${root}/.seh`);
    write(root, 'harness.config.json', { agents: { statuses: { todo: 'todo', 'in progress': 'doing', done: 'done' } } });
    task('app', '001-a', 'App task', 'todo');
    await select();
    await until(() => button('Run in new session') !== undefined);
    press(button('Run in new session') as Element);
    await until(() => document.querySelector('[role="menuitem"]') !== null);
    task('app', '001-a', 'App task', 'doing');
    act(() => notify());
    await until(() => document.querySelector('[role="menuitem"]') === null && document.activeElement === button('Resume'));
    const line = 'This task is in progress. Resume it only if nobody is working on it.';
    expect(described(button('Run in new session'))).toBe(line);
    press(button('Run in new session') as Element);
    await until(() => document.querySelector('[role="menuitem"]') !== null);
    const items = [...document.querySelectorAll('[role="menuitem"]')];
    expect(items.map((i) => i.textContent)).toEqual(['Resume', 'Resume with critical questions', 'Resume autonomously']);
    press(items[2]);
    expect(runs.map((r) => [r.task.key, r.skill, r.mode])).toEqual([['001-a', 'runit', 'autonomous']]);
  });

  it('says which project the session works on, and shows it', async () => {
    kind = 'session';
    deps = { rootFor: () => root, namedBy: () => ({ sehDir: root, project: 'web', key: '002-w' }) };
    (window as unknown as { seh: unknown }).seh = stub();
    await open(() => text().includes('This session works on web/002-w.'));
    expect(rows()).toEqual(['App task']);
    press(button('Show web') as Element);
    await until(() => rows().includes('Web task') && !text().includes('This session works on'));
    expect(container.querySelector('.tasks-list [aria-selected="true"]')?.getAttribute('data-row')).toBe('task:002-w');
  });

  it('disables every action of a project whose directory is gone', async () => {
    fs.rmSync(`${root}/app`, { recursive: true, force: true });
    task('app', '001-a', 'App task', 'todo');
    await select();
    await until(() => button('Run it') !== undefined);
    expect([button('Run it')?.getAttribute('aria-disabled'), button('Do it')?.getAttribute('aria-disabled')]).toEqual(['true', 'true']);
  });

  const installed = (): void => {
    fs.mkdirSync(`${root}/.seh`);
    write(root, 'harness.config.json', { agents: { baseBranch: 'main', statuses: { todo: 'todo', done: 'done' } } });
  };
  const described = (of: HTMLElement | undefined): string =>
    (of?.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
  const inSession = (workspaces: { id: string; name: string; directory: string }[]): void => {
    kind = 'session';
    installed();
    deps = { rootFor: () => `${root}/app`, workspaceOf: () => 'w1', workspacesOf: () => workspaces.map((w) => ({ ...w, projectId: 'p1' })) };
    task('app', '001-a', 'App task', 'todo');
  };
  const shown = async (label: string): Promise<void> => {
    await select();
    await until(() => button(label) !== undefined);
  };

  it('ties the directory problem to the buttons as their description', async () => {
    installed();
    fs.rmSync(`${root}/web`, { recursive: true, force: true });
    task('app', '001-a', 'App task', 'todo');
    await shown('Run it');
    expect(described(button('Run it'))).toContain("seh can't run in any project until web/ is fixed. See the message above the task list.");
  });

  it('says that no workspace belongs to the seh directory', async () => {
    inSession([{ id: 'w1', name: 'Out', directory: '/' }]);
    await shown('Run in new session');
    expect(button('Run in new session')?.getAttribute('aria-disabled')).toBe('true');
    expect(text()).toContain('No workspace belongs to this seh directory');
  });

  it('moves focus to the first action when "Run in new session" goes away, without changing the selected task', async () => {
    inSession([{ id: 'w1', name: 'Backend', directory: root }]);
    await shown('Run in new session');
    act(() => button('Run in new session')?.focus());
    // A dependency that is not done: it disables both actions, so there is nothing left to offer.
    task('app', '002-b', 'Other', 'todo');
    write(root, 'projects/web/docs/features/006-p.feature.md', '---\ntitle: Prompted\nstatus: todo\ntracker: AB-6\n---\n');
    write(root, 'projects/app/docs/features/001-a.feature.md', '---\ntitle: App task\nstatus: todo\ndepends: [002-b]\n---\n');
    act(() => notify());
    await until(() => button('Run in new session') === undefined);
    await until(() => (document.activeElement?.textContent ?? '').startsWith('Run it'));
    expect(container.querySelector('.tasks-list [aria-selected="true"]')?.getAttribute('data-row')).toBe('task:001-a');
  });

  it('moves focus to the selected row when the install command goes away', async () => {
    task('app', '001-a', 'App task', 'todo');
    await select();
    await until(() => button('Copy install command') !== undefined);
    act(() => button('Copy install command')?.focus());
    installed();
    act(() => notify());
    await until(() => button('Copy install command') === undefined);
    await until(() => document.activeElement?.closest('.tasks-list') !== null && document.activeElement !== document.body);
    expect(document.activeElement?.getAttribute('data-row')).toBe('task:001-a');
  });

  it('names a dependency of another project, and says that its merge was not checked', async () => {
    installed();
    const web = `${root}/web`;
    write(root, 'projects/web/harness.config.project.json', { agents: { baseBranch: 'main' } });
    write(root, 'projects/app/docs/features/002-d.feature.md', '---\ntitle: Waits\nstatus: todo\ndepends: [web/001-x, web/002-w]\n---\n');
    write(root, 'projects/app/docs/prompt/002-d.prompt.md', 'Build it.\n');
    task('web', '001-x', 'Done there', 'done');
    git(web, 'checkout', '-q', '-b', '001-x');
    git(web, 'commit', '-q', '--allow-empty', '-m', 'work');
    git(web, 'checkout', '-q', 'main');
    deps = { workspacesOf: () => [{ id: 'w1', name: 'Backend', directory: root }] };
    await select();
    await until(() => text().includes('Needs web/002-w to be done') && text().includes('Merge not checked: web/001-x'));
    expect(text()).toContain('Needs web/002-w to be done');
    expect(text()).not.toContain('Merge not checked: web/001-x, web/002-w');
  });

  it('moves focus to the selected row when a config error hides the install command', async () => {
    task('app', '001-a', 'App task', 'todo');
    await select();
    await until(() => button('Copy install command') !== undefined);
    act(() => button('Copy install command')?.focus());
    write(root, 'harness.config.local.json', '{');
    act(() => notify());
    await until(() => button('Copy install command') === undefined);
    await until(() => document.activeElement?.closest('.tasks-list') !== null && document.activeElement !== document.body);
  });

  it('moves focus to the project select when the notice about another project goes by itself', async () => {
    kind = 'session';
    let named = { sehDir: root, project: 'web', key: '002-w' };
    deps = { rootFor: () => root, namedBy: () => named };
    await select();
    await until(() => button('Show web') !== undefined);
    act(() => button('Show web')?.focus());
    named = { sehDir: root, project: 'app', key: '001-a' };
    task('app', '003-c', 'New', 'todo');
    act(() => notify());
    await until(() => button('Show web') === undefined);
    await until(() => document.activeElement === trigger());
  });
});

describe('tracker reading in a seh directory (114)', () => {
  let tracked: ReturnType<typeof trackerService>;
  let choices: SehChoices;
  const jira = (url: string) => ({ kind: 'jira', url, user: 'tester', write: { spec: true, prompt: true, log: true, status: true }, statuses: TRACKER_STATUSES });
  // What is wired in main: the view is told when something was read.
  beforeEach(() => {
    const names = ['app', 'web'];
    for (const name of names) write(root, `projects/${name}/harness.config.project.json`, { agents: { tracker: jira('https://one.example.invalid') } });
    write(root, '.seh/VERSION', '4.0.0\n');
    write(root, 'harness.config.json', { agents: { statuses: { todo: 'todo', 'in progress': 'in progress', implemented: 'implemented', 'in review': 'in review', done: 'done' } } });
    write(root, '.seh/scripts/jira', '#!/bin/sh\nprintf "OK\\nsummary: %s %s\\nstatus: Backlog\\nBEGIN spec\\nText\\nEND spec\\nBEGIN prompt\\nDo\\nEND prompt\\nBEGIN log\\n\\nEND log\\n" "$2" "$4"\n');
    fs.chmodSync(`${root}/.seh/scripts/jira`, 0o755);
    write(root, 'projects/web/docs/features/005-t.feature.md', '---\ntitle: Remote\ntracker: AB-5\n---\n');
    write(root, 'projects/web/docs/features/006-p.feature.md', '---\ntitle: Prompted\nstatus: todo\ntracker: AB-6\n---\n');
    write(root, 'projects/app/docs/features/001-a.feature.md', '---\ntitle: App task\nstatus: todo\ndepends: [web/005-t]\n---\n');
    write(root, 'projects/app/docs/prompt/001-a.prompt.md', 'Build it.\n');
    const chosen = new Map<string, unknown>();
    choices = new SehChoices({ get: (k, fallback) => chosen.get(k) ?? fallback, set: (k, v) => void chosen.set(k, v) });
    tracked = trackerService(memoryStore().settings, () => notify(), (scopeKey, sehDir, names, own) => choices.resolve(scopeKey, sehDir, names, own));
    deps = { tracker: tracked.service, choices };
    (window as unknown as { seh: unknown }).seh = stub();
  });
  afterEach(() => tracked.runner.dispose());

  const banner = (): HTMLElement | null => container.querySelector('.tasks-consent');
  const button = (name: string): HTMLElement | undefined => [...document.querySelectorAll<HTMLElement>('button, [role="menuitem"]')].find((b) => b.textContent === name);

  it('asks one question with the server, the names and the command, and stops for all of them', async () => {
    await open(() => banner() !== null);
    expect([...(banner() as HTMLElement).querySelectorAll('p, .tasks-covered')].map((p) => p.textContent)).toEqual([
      'Allow reading tasks from Jira?',
      'Server: one.example.invalid',
      'Projects (2): app, web',
      `The app will run .seh/scripts/jira --project app get in ${root}. Nothing is written.`,
    ]);
    const allow = button('Allow reading') as HTMLElement;
    const described = (allow.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent);
    expect(described).toEqual(['Allow reading tasks from Jira?', 'Server: one.example.invalid', 'Projects (2): app, web']);
    // The dependency of another project says why it is not checked.
    await until(() => rows().length > 0);
    press(container.querySelector('.tasks-row') as Element);
    await until(() => text().includes("Couldn't check web/005-t: reading from Jira is not allowed. Choose web to allow it."));
    press(allow);
    await until(() => banner() === null && !text().includes("Couldn't check"));
    press(container.querySelector('[aria-label="Tracker reading"]') as Element);
    await until(() => button('Stop reading from Jira') !== undefined);
    const stop = button('Stop reading from Jira') as HTMLElement;
    expect(document.getElementById(stop.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Read for projects (2): app, web');
    press(stop);
    await until(() => banner() !== null && text().includes('Reading from Jira is off for 2 projects'));
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Refresh tasks');
  });

  it('names no project with one registered, and the command still names it', async () => {
    write(root, 'seh.workspace.json', { projects: { app: 'app' }, artifacts: {} });
    await open(() => banner() !== null);
    expect(banner()?.querySelector('.tasks-covered')).toBeNull();
    expect(banner()?.textContent).toContain('.seh/scripts/jira --project app get');
  });

  it('refuses the tracker-kept prompt of another project in a session that works elsewhere, and takes it back', async () => {
    kind = 'session';
    let harness = `${root}/app`;
    deps = { tracker: tracked.service, choices, harnessDirectoryOf: () => harness };
    (window as unknown as { seh: unknown }).seh = stub();
    await open(() => trigger() !== null);
    await choose('web', () => rows().includes('Prompted'));
    press(container.querySelector('[data-row="task:006-p"]') as Element);
    const reason = 'The prompt of web can be read only from the seh directory or from web.';
    await until(() => text().includes(reason));
    expect(button('Insert prompt')?.getAttribute('aria-disabled')).toBe('true');
    // Enter on the row inserts nothing, and the row menu item says why.
    const row = container.querySelector('[data-row="task:006-p"]') as HTMLElement;
    const inserted = (): boolean => sent.includes('Read the implementation prompt of web/006-p (.seh/scripts/jira --project web get 006-p)');
    act(() => void row.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })));
    act(() => void row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })));
    await until(() => [...document.querySelectorAll('[role="menuitem"]')].some((i) => i.textContent?.includes('Insert prompt')));
    const entry = [...document.querySelectorAll('[role="menuitem"]')].find((i) => i.textContent?.includes('Insert prompt')) as HTMLElement;
    expect(entry.getAttribute('aria-disabled')).toBe('true');
    expect(entry.querySelector('span')?.title).toBe(reason);
    expect(inserted()).toBe(false);
    act(() => void document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    harness = `${root}/web`;
    act(() => notify());
    await until(() => !text().includes(reason));
    expect(button('Insert prompt')?.getAttribute('aria-disabled')).toBeNull();
    press(button('Insert prompt') as Element);
    await until(inserted);
  });
});

describe('front matter links (121)', () => {
  const linked = (project: string, key: string, title: string, status: string, front: string): void =>
    write(root, `projects/${project}/docs/features/${key}.feature.md`, `---\ntitle: ${title}\nstatus: ${status}\n${front}\n---\nbody\n`);
  const link = (entry: string): HTMLAnchorElement | null => container.querySelector(`a.md-entry[data-entry="${entry}"]`);
  const back = (): HTMLButtonElement | null => container.querySelector('.tasks-back button');
  const selected = (): string | null => container.querySelector('.tasks-list [aria-selected="true"]')?.getAttribute('data-row') ?? null;
  const focusedRow = (): string | null => document.activeElement?.getAttribute('data-row') ?? null;
  const pick = (key: string): void => press(container.querySelector(`[data-row="task:${key}"]`) as Element);
  const search = async (value: string): Promise<void> => {
    const input = container.querySelector('input') as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  // Follows the link and waits for the task's row to have the focus.
  async function follow(entry: string, key: string): Promise<void> {
    await until(() => link(entry) !== null);
    press(link(entry) as Element);
    await until(() => focusedRow() === `task:${key}`);
  }
  async function goBack(key: string): Promise<void> {
    press(back() as Element);
    await until(() => focusedRow() === `task:${key}`);
  }

  async function start(): Promise<void> {
    linked('app', '001-a', 'App task', 'in review', 'depends: [002-b, gone, 001-a, app/001-a, nowhere/002-w]\nrelates: [web/002-w, web/999-x]');
    linked('app', '002-b', 'Done one', 'done', 'depends:\n  - "003-c"');
    linked('app', '003-c', 'Third', 'todo', 'relates: [001-a]');
    await open(() => trigger() !== null && rows().length > 0);
    pick('001-a');
    await until(() => link('002-b') !== null);
  }

  it('links only listed tasks, named, and shows the target on its spec with its row focused', async () => {
    await start();
    expect([...container.querySelectorAll('a.md-entry')].map((a) => a.getAttribute('aria-label'))).toEqual(['Show 002-b: Done one', 'Show web/002-w', 'Show web/999-x']);
    expect(back()).toBeNull();
    // Its group is collapsed and the search hides it.
    expect(rows()).not.toContain('Done one');
    await search('app task');
    await follow('002-b', '002-b');
    expect(selected()).toBe('task:002-b');
    expect((container.querySelector('input') as HTMLInputElement).value).toBe('');
    expect(back()?.getAttribute('aria-label')).toBe('Back to 001-a');
  });

  it('keeps a search that matches the target', async () => {
    await start();
    await search('app');
    await search('0');
    await follow('002-b', '002-b');
    expect((container.querySelector('input') as HTMLInputElement).value).toBe('0');
  });

  it('goes back one step at a time, and another selection clears the steps', async () => {
    await start();
    await follow('002-b', '002-b');
    await follow('003-c', '003-c');
    expect(back()?.textContent).toBe('002-b');
    await goBack('002-b');
    expect(back()?.textContent).toBe('001-a');
    await goBack('001-a');
    expect(back()).toBeNull();
    await follow('002-b', '002-b');
    pick('003-c');
    await until(() => back() === null);
    pick('002-b');
    await tick();
    expect(back()).toBeNull();
  });

  it('skips a step whose task is no longer listed', async () => {
    await start();
    await follow('002-b', '002-b');
    await follow('003-c', '003-c');
    fs.rmSync(`${root}/projects/app/docs/features/002-b.feature.md`);
    act(() => notify());
    await until(() => back()?.textContent === '001-a');
    await goBack('001-a');
    expect(back()).toBeNull();
  });

  it('switches the project for `<project>/<key>` and back', async () => {
    await start();
    press(link('web/002-w') as Element);
    expect(document.activeElement).toBe(trigger());
    await until(() => focusedRow() === 'task:002-w');
    expect(trigger()?.textContent).toContain('web');
    expect(container.textContent).toContain('Showing tasks of web');
    expect(back()?.textContent).toBe('app/001-a');
    await goBack('001-a');
    expect(trigger()?.textContent).toContain('app');
  });

  it('says a missing task of another project is removed, under the back line, also with nothing to list', async () => {
    fs.rmSync(`${root}/projects/web/docs/features/002-w.feature.md`);
    await start();
    press(link('web/999-x') as Element);
    await until(() => text().includes('This task was removed.') && back() !== null);
    expect(document.activeElement).not.toBe(document.body);
    expect(back()?.textContent).toBe('app/001-a');
    // Left and opened again: the message stays under the back line.
    act(() => view?.unmount());
    await open(() => back() !== null);
    expect(text()).toContain('This task was removed.');
    await goBack('001-a');
  });

  it('says a task gone on the way back is removed, without a back line', async () => {
    await start();
    press(link('web/002-w') as Element);
    await until(() => focusedRow() === 'task:002-w');
    fs.rmSync(`${root}/projects/app/docs/features/001-a.feature.md`);
    press(back() as Element);
    await until(() => trigger()?.textContent?.includes('app') === true && text().includes('This task was removed.'));
    expect(back()).toBeNull();
    expect(document.activeElement).not.toBe(document.body);
  });

  it('leaves no back line after a refused switch', async () => {
    await start();
    (window as unknown as { seh: { tasks: { chooseProject(): Promise<void> } } }).seh.tasks.chooseProject = async () => Promise.reject(new Error('refused'));
    press(link('web/002-w') as Element);
    await until(() => link('002-b') !== null && back() === null);
    expect(trigger()?.textContent).toContain('app');
    pick('003-c');
    await tick();
    expect(back()).toBeNull();
  });

  it('clears the steps when the user changes the project', async () => {
    await start();
    await follow('002-b', '002-b');
    await choose('web', () => rows().includes('Web task'));
    expect(back()).toBeNull();
    await choose('app', () => rows().includes('App task'));
    expect(back()).toBeNull();
  });
});

// 123.
describe('a project without git', () => {
  const described = (label: string): string => {
    const of = [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent?.trim().startsWith(label));
    return (of?.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
  };
  const reasons = (): string[] => [...container.querySelectorAll('.tasks-actions__reason')].map((e) => e.textContent ?? '');
  const line = "No git repository: the agent edits web/ directly, and Changes can't show what it did.";

  async function openWeb(expected: () => boolean, over: Partial<SehTasksIpcDeps> = {}, baseBranch = ''): Promise<void> {
    fs.rmSync(`${root}/web/.git`, { recursive: true });
    fs.mkdirSync(`${root}/.seh`);
    write(root, 'harness.config.json', { seh: { generatedPrefix: 'x-' }, agents: { statuses: { todo: 'todo', 'in progress': 'doing', done: 'done' } } });
    write(root, 'projects/web/harness.config.project.json', { agents: { baseBranch } });
    deps = { rootFor: () => `${root}/web`, workspacesOf: () => [{ id: 'w1', name: 'W', directory: root, projectId: 'p1' }], ...over };
    (window as unknown as { seh: unknown }).seh = stub();
    await open(() => rows().length > 0);
    press(container.querySelector('.tasks-row') as Element);
    await until(expected);
  }

  it('marks it in the closed select without the count, and says before a task that the directory is edited', async () => {
    task('web', '002-w', 'Web task', 'doing');
    await openWeb(() => described('Resume').includes(line));
    expect(trigger()?.textContent).toContain('web, no git repository');
    expect(trigger()?.querySelector('.select__detail--kept')?.textContent).toBe('\u00a0· no git repository');
    expect(described('Resume')).toContain('Resume it only if nobody is working on it.');
    expect(container.querySelector('.tasks-problems')).toBeNull();
    press(trigger() as Element);
    await until(() => option('web')?.getAttribute('aria-label') === 'web, 1 doing, no git repository');
  });

  it('warns when another session works on a task there, also with seh', async () => {
    const session = (id: string) => ({ taskKey: '002-w', id, name: id, workspaceId: 'w1', workspaceName: 'W', projectId: 'p1' });
    await openWeb(() => container.querySelector('.tasks-actions__warning') !== null, { sessionsOf: () => [session('a'), session('b')] });
    expect(container.querySelector('.tasks-actions__warning')?.textContent).toBe('"a" (task 002-w) and 1 more session also work in web/. They can overwrite each other\'s files.');
  });

  it('turns the actions off while its base branch is set, without the edit line', async () => {
    const reason = 'web has no git repository, but its agents.baseBranch is set. Run /x-setit in a harness in the seh directory to clear it.';
    await openWeb(() => reasons().includes(reason), {}, 'dev');
    expect(described('Run it')).toContain(reason);
    expect(reasons()).not.toContain(line);
  });

  it('says once that git is missing and turns the actions off for that', async () => {
    const reason = "git is not installed, so seh can't run. Install git.";
    const before = process.env.PATH;
    process.env.PATH = '';
    try {
      await openWeb(() => reasons().includes(reason));
      expect([...(container.querySelector('.tasks-problems')?.querySelectorAll('p') ?? [])].map((p) => p.textContent)).toEqual([reason]);
      expect(described('Run it')).toContain(reason);
    } finally {
      process.env.PATH = before;
    }
  });

  it('updates by itself after git init', async () => {
    await openWeb(() => reasons().includes(line));
    git(`${root}/web`, 'init', '-q');
    await until(() => !reasons().includes(line) && !(trigger()?.textContent ?? '').includes('no git repository'));
  });
});
