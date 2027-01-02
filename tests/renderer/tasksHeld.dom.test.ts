// @vitest-environment jsdom
import fs from 'node:fs';
import { act, createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcHandleTarget } from '../../src/main/ipc';
import { registerSehTasksIpc } from '../../src/main/seh/ipc';
import type { TaskRun } from '../../src/renderer/tasks/TaskActions';
import { TasksPanel } from '../../src/renderer/tasks/TasksPanel';
import { forgetHeldTasks, useSehTaskContext, useSehTasks } from '../../src/renderer/tasks/useSehTasks';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { IPC, type ShellScopeDto } from '../../src/shared/api';
import type { SehTaskSessionDto, SehTasksChangedEvent } from '../../src/shared/sehTasks';
import { sehDirectory, tempDir, write } from '../main/sehFixtures';

// The last list of a view shown at once and read again behind it (134), over the real main-process handlers and real
// files; only the moment each answer arrives is held back.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

class NoopObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

interface Held {
  view: string;
  release(): void;
  refuse(): void;
}

let root: string;
let view: Root | null = null;
let container: HTMLDivElement;
let show: (id: string) => void = () => undefined;
let holding = false;
let holdingContext = false;
let pending: Held[] = [];
let sessions: SehTaskSessionDto[] = [];
let runs: TaskRun[] = [];
let unwatchAll: () => Promise<unknown>;
// Each test its own two views: what a view shows is kept by its id while the app runs.
const emptyText = 'No tasks yet. Specs in projects/app/docs/features appear here.';
let no = 0;
const viewId = (name: string): string => `${name}${no}`;

const task = (project: string, key: string, title: string, status = 'todo'): void => {
  write(root, `projects/${project}/docs/features/${key}.feature.md`, `---\ntitle: ${title}\nstatus: ${status}\n---\nbody\n`);
  write(root, `projects/${project}/docs/prompt/${key}.prompt.md`, 'Build it.\n');
};
const remove = (project: string, key: string): void => {
  fs.rmSync(`${root}/projects/${project}/docs/features/${key}.feature.md`);
  fs.rmSync(`${root}/projects/${project}/docs/prompt/${key}.prompt.md`);
};

function stub(): unknown {
  const listeners = new Set<(event: SehTasksChangedEvent) => void>();
  const main = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const ipc: IpcHandleTarget = { handle: (channel, listener) => void main.set(channel, listener) };
  registerSehTasksIpc(ipc, { rootFor: () => root, sessionsOf: () => sessions, workspacesOf: () => [], send: (e) => listeners.forEach((l) => l(e)) });
  const call = (channel: string) => async (...args: unknown[]) => main.get(channel)?.(undefined, ...args);
  unwatchAll = () => Promise.all(['a', 'b'].map((name) => call(IPC.sehTasksUnwatch)({ kind: 'session', id: viewId(name) })));
  // The answer is taken when asked and handed over when the test says so.
  const gated = (channel: string, on: () => boolean) => (scope: ShellScopeDto) => {
    const answer = call(channel)(scope);
    if (!on()) return answer;
    return new Promise((resolve, reject) => {
      void answer.then((value) => pending.push({ view: scope.id, release: () => resolve(value), refuse: () => reject(new Error('no list today')) }));
    });
  };
  const tasks: Record<string, unknown> = {
    list: gated(IPC.sehTasksList, () => holding),
    context: gated(IPC.sehTasksContext, () => holdingContext),
    readDoc: call(IPC.sehTasksReadDoc),
    watch: call(IPC.sehTasksWatch),
    unwatch: call(IPC.sehTasksUnwatch),
    chooseProject: call(IPC.sehTasksChooseProject),
    watchCounts: call(IPC.sehTasksWatchCounts),
    unwatchCounts: call(IPC.sehTasksUnwatchCounts),
    trackerRefresh: call(IPC.sehTrackerRefresh),
    trackerClose: call(IPC.sehTrackerClose),
    trackerRead: call(IPC.sehTrackerRead),
    onChanged: (listener: (event: SehTasksChangedEvent) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return new Proxy({}, { get: (_t, ns: string) => (ns === 'tasks' ? tasks : new Proxy({}, { get: (_u, method: string) => (method.startsWith('on') ? () => () => undefined : async () => undefined) })) });
}

function Host() {
  const [id, setId] = useState(viewId('a'));
  show = setId;
  const scope: ShellScopeDto = { kind: 'session', id };
  const tasks = useSehTasks(scope);
  const context = useSehTaskContext(scope, tasks.snapshot, 0);
  return createElement(TasksPanel, { scope, name: 'Backend', mode: 'session', tasks, context, isStarting: () => false, isPlanning: () => false, onPlan: () => undefined, onRun: (_snapshot: unknown, run: TaskRun) => void runs.push(run), onOpenSession: () => undefined });
}

const tick = (): Promise<void> => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
async function until(expected: () => boolean): Promise<void> {
  for (let i = 0; i < 500 && !expected(); i++) await tick();
  expect(expected()).toBe(true);
}

const all = (selector: string): HTMLElement[] => [...container.querySelectorAll<HTMLElement>(selector)];
const rows = (): string[] => all('.tasks-row .files-row__name').map((e) => e.textContent ?? '');
const row = (name: string): HTMLElement => all('.tasks-row').find((e) => e.querySelector('.files-row__name')?.textContent === name) as HTMLElement;
const text = (): string => document.body.textContent ?? '';
const button = (name: string): HTMLButtonElement => all('button').find((b) => b.textContent === name || b.getAttribute('aria-label') === name) as HTMLButtonElement;
const refreshButton = (): HTMLButtonElement => button('Refresh tasks');
const search = (): HTMLInputElement => container.querySelector('.list-toolbar input') as HTMLInputElement;
const list = (): HTMLElement => container.querySelector('.tasks-list') as HTMLElement;
const loading = (): boolean => text().includes('Loading tasks');
const click = (el: Element): void => void act(() => void (el as HTMLElement).click());
// Switching is one render: nothing is awaited.
const switchTo = (name: string): void => act(() => show(viewId(name)));
const answersFor = (name: string): Held[] => pending.filter((p) => p.view === viewId(name));
async function answer(id: string, how: 'release' | 'refuse' = 'release'): Promise<void> {
  await until(() => answersFor(id).length > 0);
  const taken = answersFor(id);
  pending = pending.filter((p) => p.view !== viewId(id));
  await act(async () => taken.forEach((p) => p[how]()));
  await tick();
}

async function open(): Promise<void> {
  view = createRoot(container);
  act(() => view?.render(createElement(ToastProvider, null, createElement(Host))));
  await until(() => rows().length > 0);
}

// View `a` shows project `app`, view `b` project `web`; both were read and `a` is on screen.
async function both(): Promise<void> {
  await open();
  switchTo('b');
  await until(() => container.querySelector('.tasks-project .select__trigger') !== null);
  click(container.querySelector('.tasks-project .select__trigger') as Element);
  const option = (): HTMLElement | undefined => [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => (o.getAttribute('aria-label') ?? o.textContent ?? '').startsWith('web'));
  await until(() => option() !== undefined);
  click(option() as Element);
  await until(() => rows().includes('Web task'));
  switchTo('a');
  await until(() => rows().includes('First'));
}

beforeEach(() => {
  no += 1;
  forgetHeldTasks();
  holding = false;
  holdingContext = false;
  pending = [];
  sessions = [];
  runs = [];
  root = tempDir();
  sehDirectory(root, true);
  write(root, 'harness.config.json', { agents: {} });
  write(root, 'projects/app/harness.config.project.json', { agents: {} });
  write(root, 'projects/web/harness.config.project.json', { agents: {} });
  task('app', '001-a', 'First');
  task('app', '002-b', 'Second');
  task('web', '003-w', 'Web task');
  vi.stubGlobal('IntersectionObserver', NoopObserver);
  vi.stubGlobal('ResizeObserver', NoopObserver);
  vi.stubGlobal('CSS', { escape: (value: string) => value.replace(/["\\]/g, '\\$&') });
  (window as unknown as { seh: unknown }).seh = stub();
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(async () => {
  if (view) act(() => view?.unmount());
  view = null;
  await unwatchAll();
  container.remove();
  document.body.textContent = '';
  vi.unstubAllGlobals();
  fs.rmSync(root, { recursive: true, force: true });
});

describe('the held task list (134)', () => {
  it('shows a view read before in the first render, with no loading and no sign of the new read', async () => {
    await both();
    switchTo('b');
    holding = true;
    switchTo('a');
    expect(rows()).toEqual(['Second', 'First']);
    expect(loading()).toBe(false);
    expect(refreshButton().disabled).toBe(false);
    expect(refreshButton().getAttribute('aria-busy')).not.toBe('true');
  });

  it('keeps no list of the project a view left before the chosen one was read', async () => {
    await both();
    holding = true;
    click(container.querySelector('.tasks-project .select__trigger') as Element);
    const option = (): HTMLElement | undefined => [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => (o.getAttribute('aria-label') ?? o.textContent ?? '').startsWith('web'));
    await until(() => option() !== undefined);
    click(option() as Element);
    await until(() => answersFor('a').length > 0);
    switchTo('b');
    switchTo('a');
    expect(rows()).not.toContain('First');
    expect(loading()).toBe(true);
  });

  it('shows the loading message on the first visit of a view, then its list', async () => {
    await open();
    holding = true;
    switchTo('b');
    expect(loading()).toBe(true);
    expect(rows()).toEqual([]);
    await answer('b');
    expect(rows()).toEqual(['Second', 'First']);
  });

  it('brings in what was added, removed and changed while the view was away', async () => {
    await both();
    switchTo('b');
    task('app', '004-n', 'Added');
    remove('app', '002-b');
    task('app', '001-a', 'First', 'done');
    holding = true;
    switchTo('a');
    expect(rows()).toEqual(['Second', 'First']);
    await answer('a');
    await until(() => rows().includes('Added'));
    expect(rows()).not.toContain('Second');
    expect(text()).toContain('Done');
  });

  it('shows only its own tasks and project while answers arrive late and out of order', async () => {
    await both();
    holding = true;
    const asked: Held[] = [];
    // A -> B -> A -> B, each left with its read still out.
    for (const [name, own] of [['b', ['Web task']], ['a', ['Second', 'First']], ['b', ['Web task']]] as const) {
      switchTo(name);
      expect(rows()).toEqual([...own]);
      await until(() => answersFor(name).length > 0);
      asked.push(...answersFor(name));
      pending = [];
    }
    const project = (): string => container.querySelector('.tasks-project .select__trigger')?.textContent ?? '';
    // The newest first, then the two that were overtaken.
    for (const held of asked.reverse()) {
      await act(async () => held.release());
      await tick();
      expect(rows()).toEqual(['Web task']);
      expect(project()).toContain('web');
    }
    switchTo('a');
    expect(rows()).toEqual(['Second', 'First']);
    expect(project()).toContain('app');
  });

  it('keeps selection, search, scroll and focus when the new list arrives, and announces nothing', async () => {
    await both();
    click(row('First'));
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(search(), 'First');
      search().dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => {
      list().scrollTop = 7;
      list().dispatchEvent(new Event('scroll', { bubbles: true }));
    });
    switchTo('b');
    holding = true;
    switchTo('a');
    act(() => row('First').focus());
    const said = (): string => all('[role="status"]').map((e) => e.textContent).join('|');
    const before = said();
    await answer('a');
    expect(row('First').getAttribute('aria-selected')).toBe('true');
    expect(search().value).toBe('First');
    expect(list().scrollTop).toBe(7);
    expect(document.activeElement).toBe(row('First'));
    expect(said()).toBe(before);
  });

  it('says a selected task is gone, without leaving focus on the body', async () => {
    await both();
    click(row('Second'));
    switchTo('b');
    remove('app', '002-b');
    holding = true;
    switchTo('a');
    act(() => row('Second').focus());
    await answer('a');
    await until(() => text().includes('This task was removed'));
    expect(document.activeElement).not.toBe(document.body);
  });

  it('keeps the rows when the background read fails, and drops the banner after Retry', async () => {
    await both();
    switchTo('b');
    holding = true;
    switchTo('a');
    await answer('a', 'refuse');
    expect(rows()).toEqual(['Second', 'First']);
    expect(text()).toContain('no list today');
    // Away and back: the old error is not said over the held list while the new read is pending.
    switchTo('b');
    switchTo('a');
    expect(rows()).toEqual(['Second', 'First']);
    expect(text()).not.toContain('no list today');
    await answer('a', 'refuse');
    holding = false;
    act(() => button('Retry').focus());
    click(button('Retry'));
    await until(() => !text().includes('no list today'));
    expect(rows()).toEqual(['Second', 'First']);
    expect(document.activeElement).not.toBe(document.body);
  });

  it('runs a task of the held list while the read is pending', async () => {
    await both();
    switchTo('b');
    holding = true;
    holdingContext = true;
    switchTo('a');
    click(row('First'));
    await until(() => button('Run it') !== undefined);
    click(button('Run it'));
    expect(runs.map((r) => r.task.key)).toEqual(['001-a']);
  });

  it('shows no session count of the project left on a row with the same key', async () => {
    task('web', '001-a', 'Web twin');
    sessions = [{ taskKey: '001-a', id: 'x', name: 'n', workspaceId: 'w', workspaceName: 'W', projectId: 'p' }];
    await both();
    await until(() => row('First').textContent?.includes('Sessions: 1') === true);
    holdingContext = true;
    click(container.querySelector('.tasks-project .select__trigger') as Element);
    const option = (): HTMLElement | undefined => [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => (o.getAttribute('aria-label') ?? o.textContent ?? '').startsWith('web'));
    await until(() => option() !== undefined);
    click(option() as Element);
    await until(() => rows().includes('Web twin'));
    // Before the context of the chosen project is read.
    expect(row('Web twin').textContent).not.toContain('Sessions');
    switchTo('b');
    switchTo('a');
    expect(row('Web twin').textContent).not.toContain('Sessions');
  });

  it('shows the empty state of a held empty list, not the loading message', async () => {
    remove('app', '001-a');
    remove('app', '002-b');
    view = createRoot(container);
    act(() => view?.render(createElement(ToastProvider, null, createElement(Host))));
    await until(() => text().includes(emptyText));
    switchTo('b');
    holding = true;
    switchTo('a');
    expect(loading()).toBe(false);
    expect(text()).toContain(emptyText);
  });

  it('shows the session counts and enabled actions as last seen in the first render', async () => {
    sessions = [{ taskKey: '001-a', id: 'x', name: 'n', workspaceId: 'w', workspaceName: 'W', projectId: 'p' }];
    await both();
    click(row('First'));
    await until(() => text().includes('Sessions: 1'));
    switchTo('b');
    holding = true;
    holdingContext = true;
    switchTo('a');
    expect(row('First').textContent).toContain('Sessions: 1');
    expect(row('Second').textContent).not.toContain('Sessions');
    expect(text()).toContain('Sessions: 1');
    expect(button('Run it').disabled).toBe(false);
  });
});
