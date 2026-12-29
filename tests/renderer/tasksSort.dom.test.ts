// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcHandleTarget } from '../../src/main/ipc';
import { registerSehTasksIpc } from '../../src/main/seh/ipc';
import { forgetSortChoice } from '../../src/renderer/tasks/sortChoice';
import { TasksPanel } from '../../src/renderer/tasks/TasksPanel';
import { useSehTaskContext, useSehTasks } from '../../src/renderer/tasks/useSehTasks';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { IPC, type ShellScopeDto } from '../../src/shared/api';
import type { SehTasksChangedEvent } from '../../src/shared/sehTasks';
import { tempDir, write } from '../main/sehFixtures';

// Sorting the Tasks tab (125), over the real main-process handlers and real files.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

class NoopObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

let root: string;
let other: string;
let view: Root | null = null;
let container: HTMLDivElement;
let notify: () => void;
let stored: Map<string, unknown>;
let saveFails: boolean;
let scrolled: string[];
let scopeNo = 0;
const scopeNow = (): ShellScopeDto => ({ kind: 'workspace', id: `s${scopeNo}` });
let directory: () => string;

function stub(): unknown {
  const listeners = new Set<(event: SehTasksChangedEvent) => void>();
  const main = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const ipc: IpcHandleTarget = { handle: (channel, listener) => void main.set(channel, listener) };
  registerSehTasksIpc(ipc, { rootFor: () => directory(), sessionsOf: () => [], workspacesOf: () => [], send: (e) => listeners.forEach((l) => l(e)) });
  const call = (channel: string) => async (...args: unknown[]) => main.get(channel)?.(undefined, ...args);
  notify = () => listeners.forEach((l) => l({ scopeKey: `workspace:s${scopeNo}` }));
  const tasks: Record<string, unknown> = {
    list: call(IPC.sehTasksList),
    context: call(IPC.sehTasksContext),
    readDoc: call(IPC.sehTasksReadDoc),
    watch: call(IPC.sehTasksWatch),
    unwatch: call(IPC.sehTasksUnwatch),
    onChanged: (listener: (event: SehTasksChangedEvent) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const uiState = {
    get: async (key: string) => stored.get(key),
    set: async (key: string, value: unknown) => {
      if (saveFails) throw new Error('disk full');
      stored.set(key, value);
    },
  };
  return new Proxy({}, { get: (_t, ns: string) => (ns === 'tasks' ? tasks : ns === 'uiState' ? uiState : new Proxy({}, { get: (_u, method: string) => (method.startsWith('on') ? () => () => undefined : async () => undefined) })) });
}

function Host() {
  const scope = scopeNow();
  const tasks = useSehTasks(scope);
  const context = useSehTaskContext(scope, tasks.snapshot, 0);
  return createElement(TasksPanel, { scope, name: 'Backend', mode: 'scope', tasks, context, isStarting: () => false, isPlanning: () => false, onPlan: () => undefined, onRun: () => undefined, onOpenSession: () => undefined });
}

const tick = (): Promise<void> => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
async function until(expected: () => boolean): Promise<void> {
  for (let i = 0; i < 200 && !expected(); i++) await tick();
  expect(expected()).toBe(true);
}

const all = (selector: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(selector)];
const names = (): string[] => all('[role="treeitem"][aria-level="2"] .files-row__name').map((e) => e.textContent ?? '');
const row = (name: string): HTMLElement => all('[role="treeitem"]').find((e) => e.querySelector('.files-row__name')?.textContent === name) as HTMLElement;
const sortButton = (): HTMLButtonElement => container.querySelector('button[aria-label^="Sort:"]') as HTMLButtonElement;
const radios = (): HTMLElement[] => all('[role="menuitemradio"]');
const checked = (): string[] => radios().filter((r) => r.getAttribute('aria-checked') === 'true').map((r) => r.textContent ?? '');
const said = (): string[] => all('[role="status"]').map((e) => e.textContent ?? '').filter((t) => t.startsWith('Sorted'));
const click = (el: Element): void => void act(() => void (el as HTMLElement).click());
const keyDown = async (name: string): Promise<void> => {
  await act(async () => {
    const target = document.activeElement as Element;
    target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
    target.dispatchEvent(new KeyboardEvent('keyup', { key: name, bubbles: true, cancelable: true }));
  });
  await tick();
};

async function open(): Promise<void> {
  view = createRoot(container);
  act(() => view?.render(createElement(ToastProvider, null, createElement(Host))));
  await until(() => names().length > 0);
}
function close(): void {
  act(() => view?.unmount());
  view = null;
  container.textContent = '';
}
async function openMenu(): Promise<void> {
  act(() => sortButton().focus());
  click(sortButton());
  await until(() => radios().length > 0);
  await tick();
}
async function choose(label: string): Promise<void> {
  await openMenu();
  click(radios().find((r) => r.textContent === label) as Element);
  await tick();
}

const log = (...rows: [string, string][]): string => ['| date | agent | action | note |', '|---|---|---|---|', ...rows.map(([date, note]) => `| ${date} | reviewer | x | ${note} |`)].join('\n');

function project(prefix: string): string {
  const dir = tempDir();
  write(dir, 'harness.config.json', { agents: { statuses: { todo: 'todo', 'in progress': 'wip', implemented: 'built', 'in review': 'review', done: 'done' } } });
  const task = (key: string, title: string, rows: [string, string][]): void => {
    write(dir, `docs/features/${key}.feature.md`, `---\ntitle: ${prefix}${title}\nstatus: todo\n---\n`);
    write(dir, `docs/feature-log/${key}.log.md`, log(...rows));
  };
  task('001-a', 'alpha', [['2026-01-01', 'x'], ['2026-03-01', 'x']]);
  task('002-b', 'bravo', [['2026-02-01', 'x'], ['2026-02-02', 'x']]);
  task('003-c', 'charlie', [['2026-01-15', 'x']]);
  return dir;
}

beforeEach(() => {
  forgetSortChoice();
  scopeNo += 1;
  root = project('');
  other = project('other ');
  directory = () => root;
  stored = new Map();
  saveFails = false;
  scrolled = [];
  vi.stubGlobal('ResizeObserver', NoopObserver);
  vi.stubGlobal('CSS', { escape: (value: string) => value.replace(/["\\]/g, '\\$&') });
  Element.prototype.scrollIntoView = function (this: Element) {
    scrolled.push(this.querySelector('.files-row__name')?.textContent ?? '');
  };
  vi.stubGlobal('seh', stub());
  (window as unknown as { seh: unknown }).seh = (globalThis as unknown as { seh: unknown }).seh;
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  close();
  container.remove();
  document.body.textContent = '';
  vi.unstubAllGlobals();
});

describe('the sort control', () => {
  it('follows Refresh, names the choice and checks one item in each group', async () => {
    await open();
    expect(sortButton().previousElementSibling?.getAttribute('aria-label')).toBe('Refresh tasks');
    expect(sortButton().getAttribute('aria-label')).toBe('Sort: Finished, newest first');
    await keyDown('Tab');
    act(() => sortButton().focus());
    await until(() => document.querySelector('[role="tooltip"]')?.textContent === 'Sort: Finished, newest first');
    await openMenu();
    expect(radios().map((r) => r.textContent)).toEqual(['Finished', 'Created', 'Modified', 'Name', 'Newest first', 'Oldest first']);
    expect(checked()).toEqual(['Finished', 'Newest first']);
  });

  it('applies a choice, starts each criterion in its direction, announces it and keeps focus, selection and search', async () => {
    await open();
    // No task is done: Finished keeps the order by number.
    expect(names()).toEqual(['charlie', 'bravo', 'alpha']);
    click(row('bravo'));
    scrolled = [];
    await choose('Modified');
    expect(names()).toEqual(['alpha', 'bravo', 'charlie']);
    expect(said()).toEqual(['Sorted by Modified, newest first']);
    expect(document.activeElement).toBe(sortButton());
    expect(radios()).toHaveLength(0);
    expect(row('bravo').getAttribute('aria-selected')).toBe('true');
    expect(scrolled).toContain('bravo');
    await choose('Oldest first');
    expect(names()).toEqual(['charlie', 'bravo', 'alpha']);
    await choose('Name');
    expect(names()).toEqual(['alpha', 'bravo', 'charlie']);
    expect(sortButton().getAttribute('aria-label')).toBe('Sort: Name, A to Z');
    await openMenu();
    expect(checked()).toEqual(['Name', 'A to Z']);
  });

  it('keeps the search, the closed groups and the open document, and sorts the results', async () => {
    write(root, 'docs/features/004-d.feature.md', '---\ntitle: delta\nstatus: wip\n---\n');
    await open();
    click(row('bravo'));
    const group = (): HTMLElement => all('[role="treeitem"][aria-level="1"]').find((e) => e.textContent?.startsWith('Wip')) as HTMLElement;
    click(group());
    expect(group().getAttribute('aria-expanded')).toBe('false');
    await choose('Name');
    expect(group().getAttribute('aria-expanded')).toBe('false');
    expect(row('bravo').getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('.tasks-doc__title')?.textContent).toContain('bravo');
    const search = container.querySelector('.list-toolbar input') as HTMLInputElement;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(search, 'a');
      search.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await choose('Z to A');
    expect(search.value).toBe('a');
    expect(names().filter((n) => n !== 'delta')).toEqual(['charlie', 'bravo', 'alpha']);
  });

  it('works with the keyboard alone', async () => {
    await open();
    await openMenu();
    await keyDown('ArrowDown');
    expect(document.activeElement?.textContent).toBe('Created');
    await keyDown('Enter');
    expect(sortButton().getAttribute('aria-label')).toBe('Sort: Created, newest first');
    expect(document.activeElement).toBe(sortButton());
    await openMenu();
    await keyDown('Escape');
    await until(() => radios().length === 0);
    expect(document.activeElement).toBe(sortButton());
    expect(sortButton().getAttribute('aria-label')).toBe('Sort: Created, newest first');
  });
});

describe('the saved choice', () => {
  it('applies to another project and after a restart, from the first rows', async () => {
    await open();
    await choose('Name');
    close();
    directory = () => other;
    scopeNo += 1;
    await open();
    expect(names()).toEqual(['other alpha', 'other bravo', 'other charlie']);
    close();
    forgetSortChoice();
    const first: string[][] = [];
    const watcher = new MutationObserver(() => {
      if (names().length > 0 && first.length === 0) first.push(names());
    });
    watcher.observe(container, { childList: true, subtree: true });
    await open();
    watcher.disconnect();
    expect(first).toEqual([['other alpha', 'other bravo', 'other charlie']]);
  });

  it('is Finished, newest first, when the saved value is not valid', async () => {
    stored.set('tasks.sort', { by: 'size', dir: 'up' });
    await open();
    expect(sortButton().getAttribute('aria-label')).toBe('Sort: Finished, newest first');
  });

  it('holds until the app closes when it cannot be saved', async () => {
    saveFails = true;
    await open();
    await choose('Name');
    close();
    await open();
    expect(names()).toEqual(['alpha', 'bravo', 'charlie']);
  });
});

describe('a change of a log on disk', () => {
  it('moves the task silently and keeps focus on the focused row', async () => {
    stored.set('tasks.sort', { by: 'modified', dir: 'desc' });
    await open();
    expect(names()).toEqual(['alpha', 'bravo', 'charlie']);
    act(() => row('charlie').focus());
    write(root, 'docs/feature-log/003-c.log.md', log(['2026-01-15', 'x'], ['2026-04-01', 'x']));
    act(() => notify());
    await until(() => names()[0] === 'charlie');
    expect(document.activeElement).toBe(row('charlie'));
    expect(said()).toEqual([]);
  });
});
