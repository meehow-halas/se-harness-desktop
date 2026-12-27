// @vitest-environment jsdom
import fs from 'node:fs';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcHandleTarget } from '../../src/main/ipc';
import { registerSehTasksIpc } from '../../src/main/seh/ipc';
import { TasksPanel } from '../../src/renderer/tasks/TasksPanel';
import { useSehTaskContext, useSehTasks } from '../../src/renderer/tasks/useSehTasks';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { IPC, type ShellScopeDto } from '../../src/shared/api';
import type { SehTasksChangedEvent } from '../../src/shared/sehTasks';
import { sehDirectory, tempDir, write } from '../main/sehFixtures';

// The Tasks tab on a seh directory (111), over the real main-process handlers and real files.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: string;
let view: Root | null = null;
let container: HTMLDivElement;
let notify: () => void;
let unwatch: () => Promise<unknown>;
let scopeNo = 0;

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
  registerSehTasksIpc(ipc, { rootFor: () => root, sessionsOf: () => [], workspacesOf: () => [], send: (e) => listeners.forEach((l) => l(e)) });
  const call = (channel: string) => async (...args: unknown[]) => main.get(channel)?.(undefined, ...args);
  const scope = { kind: 'workspace', id: `w${scopeNo}` };
  notify = () => listeners.forEach((l) => l({ scopeKey: `workspace:w${scopeNo}` }));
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
  const scope: ShellScopeDto = { kind: 'workspace', id: `w${scopeNo}` };
  const tasks = useSehTasks(scope);
  const context = useSehTaskContext(scope, tasks.snapshot, 0);
  return createElement(TasksPanel, { scope, name: 'Backend', mode: 'scope', tasks, context, isStarting: () => false, onRun: () => undefined, onOpenSession: () => undefined });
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

  it('shows a task with an open change with its mark, the changes and no action or explanation', async () => {
    write(root, 'projects/app/docs/feature-log/001-a.log.md', '| date | agent | action | note |\n|---|---|---|---|\n| 2026-12-01 | implementer | implemented | done |\n| 2026-12-02 | architect | spec change | spec change: wider |\n');
    await open(() => container.querySelector('.tasks-row') !== null);
    press(container.querySelector('.tasks-row') as Element);
    await until(() => container.textContent?.includes('Changes to build') === true);
    expect([...container.querySelectorAll('.tasks-row .chip')].map((c) => c.textContent)).toContain('changed');
    expect(container.textContent).toContain('Changes to build');
    expect(container.textContent).toContain('Show log');
    for (const absent of ['Run it', 'Do it', 'Check it', 'Copy install command']) expect(container.textContent).not.toContain(absent);
  });
});
