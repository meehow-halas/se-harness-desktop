// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcHandleTarget } from '../../src/main/ipc';
import { registerSehTasksIpc } from '../../src/main/seh/ipc';
import { useReviewNotes } from '../../src/renderer/notes/useReviewNotes';
import { TasksPanel } from '../../src/renderer/tasks/TasksPanel';
import { taskRows } from '../../src/renderer/tasks/tasksModel';
import { useSehTaskContext, useSehTasks } from '../../src/renderer/tasks/useSehTasks';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { IPC, type ShellScopeDto } from '../../src/shared/api';
import { noteInProject, reviewNotesKey, type ReviewNote } from '../../src/shared/reviewNotes';
import type { SehSnapshotDto, SehTasksChangedEvent } from '../../src/shared/sehTasks';
import { sehDirectory, tempDir, write } from '../main/sehFixtures';

// The parked items in the Tasks tab (115), over the real main-process handlers and real files.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: string;
let view: Root | null = null;
let container: HTMLDivElement;
let notify: () => void;
let unwatch: () => Promise<unknown>;
let scopeNo = 100;
let mode: 'session' | 'workspace' = 'workspace';
let inserted: string[] = [];
let stored: Map<string, unknown>;
const rangeRect = Range.prototype.getBoundingClientRect;
const scopeNow = (): ShellScopeDto => ({ kind: mode, id: `b${scopeNo}` });

class NoopObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

function stub(): unknown {
  const listeners = new Set<(event: SehTasksChangedEvent) => void>();
  const main = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const ipc: IpcHandleTarget = { handle: (channel, listener) => void main.set(channel, listener) };
  registerSehTasksIpc(ipc, { rootFor: () => root, sessionsOf: () => [], workspacesOf: () => [], send: (e) => listeners.forEach((l) => l(e)) });
  const call = (channel: string) => async (...args: unknown[]) => main.get(channel)?.(undefined, ...args);
  const scope = scopeNow();
  notify = () => listeners.forEach((l) => l({ scopeKey: `${scope.kind}:${scope.id}` }));
  unwatch = () => call(IPC.sehTasksUnwatch)(scope);
  const tasks: Record<string, unknown> = {
    list: call(IPC.sehTasksList),
    context: call(IPC.sehTasksContext),
    readDoc: call(IPC.sehTasksReadDoc),
    watch: call(IPC.sehTasksWatch),
    trackerRefresh: call(IPC.sehTrackerRefresh),
    trackerClose: call(IPC.sehTrackerClose),
    trackerRead: call(IPC.sehTrackerRead),
    unwatch: call(IPC.sehTasksUnwatch),
    chooseProject: call(IPC.sehTasksChooseProject),
    watchCounts: call(IPC.sehTasksWatchCounts),
    unwatchCounts: call(IPC.sehTasksUnwatchCounts),
    onChanged: (listener: (event: SehTasksChangedEvent) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  const uiState = { get: async (key: string) => stored.get(key), set: async (key: string, value: unknown) => void stored.set(key, value) };
  return new Proxy({}, { get: (_t, ns: string) => (ns === 'tasks' ? tasks : ns === 'uiState' ? uiState : new Proxy({}, { get: (_u, method: string) => (method.startsWith('on') ? () => () => undefined : async () => undefined) })) });
}

function Host() {
  const scope = scopeNow();
  const tasks = useSehTasks(scope);
  const context = useSehTaskContext(scope, tasks.snapshot, 0);
  const seh = tasks.snapshot?.state === 'ok' ? tasks.snapshot.seh : undefined;
  const notes = useReviewNotes(mode === 'session' ? scope.id : null, () => undefined, seh?.project ? { project: seh.project, worktree: null, dirs: { [seh.project]: seh.projectDir } } : null);
  return createElement(TasksPanel, { scope, name: 'Backend', mode: mode === 'session' ? 'session' : 'scope', tasks, context, isStarting: () => false, isPlanning: () => false, onPlan: () => undefined, onRun: () => undefined, onOpenSession: () => undefined, onInsert: (paths: string[]) => void inserted.push(...paths), onInsertText: (line: string) => void inserted.push(line), notes: mode === 'session' ? notes.sessionWide : undefined });
}

const tick = (): Promise<void> => act(async () => new Promise((resolve) => setTimeout(resolve, 20)));
async function until(expected: () => boolean): Promise<void> {
  for (let i = 0; i < 500 && !expected(); i++) await tick();
  expect(expected()).toBe(true);
}
async function open(expected: () => boolean): Promise<void> {
  view = createRoot(container);
  act(() => view?.render(createElement(ToastProvider, null, createElement(Host))));
  await until(expected);
}
async function reload(expected: () => boolean): Promise<void> {
  act(() => notify());
  await until(expected);
}

const all = (selector: string): HTMLElement[] => [...container.querySelectorAll<HTMLElement>(selector)];
const names = (): string[] => all('[role="treeitem"] .files-row__name').map((e) => e.textContent ?? '');
const row = (name: string): HTMLElement => all('[role="treeitem"]').find((e) => e.querySelector('.files-row__name')?.textContent === name) as HTMLElement;
const text = (): string => container.textContent ?? '';
const press = (el: Element, type = 'click'): void => void act(() => void el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true })));
const key = (name: string, extra: KeyboardEventInit = {}): void => void act(() => void document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...extra })));

function type(value: string): void {
  const input = container.querySelector<HTMLInputElement>('.list-toolbar input') as HTMLInputElement;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const item = (file: string, front = ''): void => write(root, file, `${front === '' ? '' : `---\n${front}\n---\n`}body of ${file}\n`);
const spec = (file: string, status: string): void => write(root, file, `---\ntitle: Login\nstatus: ${status}\n---\n`);

beforeEach(() => {
  scopeNo += 1;
  mode = 'workspace';
  inserted = [];
  stored = new Map();
  root = tempDir();
  vi.stubGlobal('IntersectionObserver', NoopObserver);
  vi.stubGlobal('ResizeObserver', NoopObserver);
  (window as unknown as { seh: unknown }).seh = stub();
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(async () => {
  if (view) act(() => view?.unmount());
  view = null;
  Range.prototype.getBoundingClientRect = rangeRect;
  delete (Element.prototype as Partial<Element>).scrollIntoView;
  await unwatch();
  container.remove();
  vi.unstubAllGlobals();
  fs.rmSync(root, { recursive: true, force: true });
});

describe('Backlog in an ordinary project', () => {
  beforeEach(() => write(root, 'harness.config.json', { agents: { statuses: { todo: 'to do', 'in progress': 'wip now' } } }));

  it('stands first, closed beside tasks, with capitalised headings', async () => {
    spec('docs/features/001-a.feature.md', 'to do');
    spec('docs/features/002-b.feature.md', 'wip now');
    item('docs/backlog/idea.md', 'title: Idea');
    await open(() => names().length > 0);
    expect(names()).toEqual(['Backlog', 'To do', 'Login', 'Wip now', 'Login']);
    expect(row('Backlog').getAttribute('aria-expanded')).toBe('false');
    act(() => row('Backlog').focus());
    key('Enter');
    expect(row('Idea')).toBeDefined();
    key(' ');
    expect(row('Idea')).toBeUndefined();
    key('ArrowRight');
    key('ArrowRight');
    expect(document.activeElement).toBe(row('Idea'));
    key('ArrowLeft');
    expect(document.activeElement).toBe(row('Backlog'));
  });

  it('starts open without tasks, stays open when the first one appears, and says what it lists', async () => {
    item('docs/backlog/idea.md', 'title: Idea\ntype: fix\ndate: 2026-02-03\ntags: [zeta]');
    item('docs/backlog/undated.md');
    await open(() => names().length === 3);
    expect(text()).toContain('Select a backlog item to read it');
    expect(text()).not.toContain('No tasks yet');
    expect(row('Idea').title).toBe('docs/backlog/idea.md');
    expect(row('undated').title).toBe('docs/backlog/undated.md');
    expect([...row('Idea').querySelectorAll('.chip')].map((c) => c.textContent)).toEqual(['fix']);
    spec('docs/features/001-a.feature.md', 'to do');
    await reload(() => names().includes('Login'));
    expect(row('Backlog').getAttribute('aria-expanded')).toBe('true');
    for (const query of ['ide', 'idea.md', 'zet']) {
      type(query);
      expect(names()).toEqual(['Backlog', 'Idea']);
    }
    type('login');
    expect(names()).toEqual(['To do', 'Login']);
    type('nothing');
    expect(text()).toContain('No tasks or backlog items match');
  });

  it('shows a selected item without tabs, with "Plan it" alone, and Enter does nothing more', async () => {
    mode = 'session';
    spec('docs/features/001-a.feature.md', 'to do');
    item('docs/backlog/idea.md', 'title: Idea\ndate: 2026-02-03');
    await open(() => names().length > 0);
    press(row('Backlog'));
    act(() => row('Idea').focus());
    key('Enter');
    await until(() => text().includes('body of docs/backlog/idea.md'));
    expect(container.querySelector('.tasks-doc__item-path')?.textContent).toBe('docs/backlog/idea.md');
    expect(container.querySelector('.tasks-doc__item-date')?.textContent).toBe('2026-02-03');
    expect(container.querySelector('.tasks-doc [role="tab"]')).toBeNull();
    expect(all('.tasks-actions button').map((b) => b.textContent || b.getAttribute('aria-label'))).toEqual(['Plan it', 'More Plan it options']);
    // The menu of a backlog row inserts its path and has nothing else (127).
    key('F10', { shiftKey: true });
    expect([...document.querySelectorAll('[role="menu"] [role="menuitem"]')].map((i) => i.getAttribute('aria-keyshortcuts'))).toEqual(['P']);
    expect(document.querySelector('[role="menu"]')?.textContent).toContain('idea.md');
    expect(inserted).toEqual([]);
    expect(document.querySelector('.toast')).toBeNull();
  });

  it('says a selected item was moved or removed and keeps the focus on the list', async () => {
    spec('docs/features/001-a.feature.md', 'to do');
    item('docs/backlog/idea.md', 'title: Idea');
    item('docs/backlog/other.md', 'title: Other');
    await open(() => names().length > 0);
    press(row('Backlog'));
    act(() => row('Idea').focus());
    press(row('Idea'));
    fs.rmSync(path.join(root, 'docs/backlog/idea.md'));
    await reload(() => text().includes('This item was moved or removed.'));
    expect(all('[aria-selected="true"]')).toEqual([]);
    expect(document.activeElement).not.toBe(document.body);
    expect(all('[role="status"]').some((e) => e.textContent === 'This item was moved or removed.')).toBe(true);
  });

  it('keeps the message when the last item goes and there are no tasks', async () => {
    item('docs/backlog/idea.md', 'title: Idea');
    await open(() => names().length > 0);
    press(row('Idea'));
    fs.rmSync(path.join(root, 'docs/backlog/idea.md'));
    await reload(() => text().includes('This item was moved or removed.'));
  });

  it('says why an item cannot be read, and names an unreadable backlog folder', async () => {
    spec('docs/features/001-a.feature.md', 'to do');
    item('docs/backlog/idea.md', 'title: Idea');
    const file = path.join(root, 'docs/backlog/idea.md');
    fs.chmodSync(file, 0o000);
    await open(() => names().length > 0);
    press(row('Backlog'));
    press(row('idea'));
    await until(() => text().includes("Can't read this item."));
    fs.chmodSync(path.join(root, 'docs/backlog'), 0o000);
    await reload(() => text().includes(path.join(root, 'docs/backlog')));
    fs.chmodSync(path.join(root, 'docs/backlog'), 0o755);
    fs.chmodSync(file, 0o644);
    expect(names()).toEqual(['Backlog', 'idea', 'To do', 'Login']);
  });
});

describe('Backlog in a seh directory', () => {
  const trigger = (): HTMLButtonElement => container.querySelector('.tasks-project .select__trigger') as HTMLButtonElement;
  async function choose(name: string, expected: () => boolean): Promise<void> {
    press(trigger());
    const option = (): Element | undefined => [...document.querySelectorAll('[role="option"]')].find((o) => o.textContent === name || o.getAttribute('aria-label')?.startsWith(name));
    await until(() => option() !== undefined);
    press(option() as Element);
    await until(expected);
  }

  beforeEach(() => {
    sehDirectory(root, true);
    write(root, 'harness.config.json', { agents: {} });
    for (const project of ['app', 'web']) write(root, `projects/${project}/harness.config.project.json`, { agents: {} });
    item('docs/backlog/all.md', 'title: All\ntype: idea');
    item('app/docs/backlog/code.md', 'title: Code');
    spec('projects/web/docs/features/002-w.feature.md', 'todo');
  });

  it('keeps a selected shared item when another project is chosen, and only that', async () => {
    await open(() => names().includes('All'));
    expect([...row('All').querySelectorAll('.chip')].map((c) => c.textContent)).toEqual(['idea', 'shared']);
    await choose('web', () => names().includes('Todo'));
    press(row('Login'));
    await choose('app', () => names().includes('Code'));
    press(row('All'));
    const revealed: (string | null | undefined)[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      revealed.push(this.querySelector('.files-row__name')?.textContent);
    };
    await choose('web', () => text().includes('body of docs/backlog/all.md'));
    expect(revealed).toContain('All');
    expect(row('Backlog').getAttribute('aria-expanded')).toBe('true');
    expect(row('All').getAttribute('aria-selected')).toBe('true');
    expect(row('Login').getAttribute('aria-selected')).toBe('false');
    await choose('app', () => names().includes('Code'));
    press(row('Code'));
    await choose('web', () => names().includes('Todo'));
    expect(text()).not.toContain('body of app/docs/backlog/code.md');
    expect(text()).not.toContain('This item was moved or removed.');
  });

  it('gives a note on a shared item no project, and opens a note by selecting its item', async () => {
    mode = 'session';
    await open(() => names().includes('All'));
    press(row('All'));
    await until(() => text().includes('body of docs/backlog/all.md'));
    act(() => window.getSelection()?.selectAllChildren(container.querySelector('.files-preview') as HTMLElement));
    Range.prototype.getBoundingClientRect = () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', code: 'KeyL', bubbles: true, cancelable: true, ctrlKey: true, shiftKey: true })));
    act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'l', code: 'KeyL', bubbles: true, cancelable: true, metaKey: true })));
    await until(() => container.querySelector('.review-composer__text') !== null);
    const field = container.querySelector('.review-composer textarea') as HTMLTextAreaElement;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(field, 'look');
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => void field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })));
    const saved = (): ReviewNote[] => (stored.get(reviewNotesKey(scopeNow().id)) ?? []) as ReviewNote[];
    await until(() => saved().length === 1);
    expect([saved()[0].project, noteInProject(saved()[0], 'web')]).toEqual([undefined, true]);
    press(row('Code'));
    await until(() => text().includes('body of app/docs/backlog/code.md'));
    if (container.querySelector('.review-bar__ref-button') === null) press(container.querySelector('.review-bar__line button') as Element);
    await until(() => container.querySelector('.review-bar__ref-button') !== null);
    press(container.querySelector('.review-bar__ref-button') as Element);
    await until(() => row('All').getAttribute('aria-selected') === 'true');
  });
});

describe('the rows', () => {
  it('keeps "Open <KEY>" above Backlog', () => {
    const snapshot = { state: 'ok', groups: ['todo'], tasks: [], tracker: { keyPattern: '^X-1$' }, items: [{ fileName: 'X-1.md', title: 'X-1', tags: [], absolutePath: '/x', path: 'x', type: '', date: null, shared: false }] } as unknown as Extract<SehSnapshotDto, { state: 'ok' }>;
    expect(taskRows(snapshot, 'X-1', {}, {}).map((r) => r.type)).toEqual(['open', 'group', 'item']);
  });
});
