// @vitest-environment jsdom
import fs from 'node:fs';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcHandleTarget } from '../../src/main/ipc';
import { registerSehTasksIpc, type SehTasksIpcDeps } from '../../src/main/seh/ipc';
import type { TaskRun } from '../../src/renderer/tasks/TaskActions';
import { TasksPanel } from '../../src/renderer/tasks/TasksPanel';
import { useSehTaskContext, useSehTasks } from '../../src/renderer/tasks/useSehTasks';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { IPC, type ShellScopeDto } from '../../src/shared/api';
import type { SehTasksChangedEvent } from '../../src/shared/sehTasks';
import { git, sehDirectory, tempDir, write } from '../main/sehFixtures';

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
const scopeNow = (): ShellScopeDto => ({ kind, id: `w${scopeNo}` });

class NoopObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

const spec = (title: string, status: string): string => `---\ntitle: ${title}\nstatus: ${status}\n---\nbody\n`;
const task = (project: string, key: string, title: string, status: string): void => write(root, `projects/${project}/docs/features/${key}.feature.md`, spec(title, status));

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
  return createElement(TasksPanel, { scope, name: 'Backend', mode: kind === 'session' ? 'session' : 'scope', tasks, context, isStarting: () => false, onRun: (_snapshot: unknown, run: TaskRun) => void runs.push(run), onOpenSession: () => undefined });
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
    expect(rows()).toEqual(['001-a App task']);
    expect(container.textContent).toContain('seh project');
    act(() => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      trigger()?.focus();
    });
    await until(() => document.querySelector('[role="tooltip"]')?.textContent === 'app · 1 in review');
    await choose('web', () => container.textContent?.includes('Showing tasks of web') === true);
    expect(rows()).toEqual(['002-w Web task']);
    expect(container.textContent).toContain('Showing tasks of web');
    expect(trigger()?.textContent).toContain('web');
  });

  it('falls back with a toast when the chosen project leaves, and the focus stays off the body', async () => {
    await open(() => trigger() !== null);
    await choose('web', () => rows()[0] === '002-w Web task');
    act(() => trigger()?.focus());
    write(root, 'seh.workspace.json', { projects: { app: 'app' }, artifacts: {} });
    act(() => notify());
    await until(() => text().includes('web is no longer') && rows()[0] === '001-a App task');
    expect(rows()).toEqual(['001-a App task']);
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
    expect([...banners[0].querySelectorAll('p')].map((p) => p.textContent)).toEqual(["Can't read projects/web/harness.config.project.json. It is not valid JSON.", 'nowhere: Directory not found']);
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
    await choose('web', () => rows()[0] === '002-w Web task');
    const search = container.querySelector('.tasks-toolbar input') as HTMLInputElement;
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

  it('says which project the session works on, and shows it', async () => {
    kind = 'session';
    deps = { rootFor: () => root, namedBy: () => ({ sehDir: root, project: 'web', key: '002-w' }) };
    (window as unknown as { seh: unknown }).seh = stub();
    await open(() => text().includes('This session works on web/002-w.'));
    expect(rows()).toEqual(['001-a App task']);
    press(button('Show web') as Element);
    await until(() => rows().includes('002-w Web task') && !text().includes('This session works on'));
    expect(container.querySelector('.tasks-list [aria-selected="true"]')?.textContent).toContain('002-w');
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
    expect(described(button('Run it'))).toContain('web: Directory not found');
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
    write(root, 'projects/app/docs/features/001-a.feature.md', '---\ntitle: App task\nstatus: todo\ndepends: [002-b]\n---\n');
    act(() => notify());
    await until(() => button('Run in new session') === undefined);
    await until(() => (document.activeElement?.textContent ?? '').startsWith('Run it'));
    expect(container.querySelector('.tasks-list [aria-selected="true"]')?.textContent).toContain('001-a');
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
    expect(document.activeElement?.textContent).toContain('001-a');
  });

  it('names a dependency of another project, and says that its merge was not checked', async () => {
    installed();
    const web = `${root}/web`;
    write(root, 'projects/web/harness.config.project.json', { agents: { baseBranch: 'main' } });
    write(root, 'projects/app/docs/features/002-d.feature.md', '---\ntitle: Waits\nstatus: todo\ndepends: [web/001-x, web/002-w]\n---\n');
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
