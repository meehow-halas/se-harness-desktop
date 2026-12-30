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
import { useSehTaskContext, useSehTasks } from '../../src/renderer/tasks/useSehTasks';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { IPC, type ShellScopeDto } from '../../src/shared/api';
import type { SehTasksChangedEvent } from '../../src/shared/sehTasks';
import { tempDir, write } from '../main/sehFixtures';

// Changing a title from the preview (128), over the real main-process handlers and real files.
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
    readTitle: call(IPC.sehTasksReadTitle),
    writeTitle: call(IPC.sehTasksWriteTitle),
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

const button = (): HTMLButtonElement => container.querySelector('.tasks-doc__head [aria-label="Change title"]') as HTMLButtonElement;
const dialog = (): HTMLElement | null => document.querySelector('[role="dialog"]');
const field = (): HTMLInputElement => dialog()?.querySelector('input') as HTMLInputElement;
const saveButton = (): HTMLButtonElement | undefined => [...(dialog()?.querySelectorAll('button') ?? [])].find((b) => b.type === 'submit');
const fill = (value: string): void =>
  void act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field(), value);
    field().dispatchEvent(new Event('input', { bubbles: true }));
  });
const submit = (): void => void act(() => void dialog()?.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
const click = (el: HTMLElement): void => void act(() => el.click());
const file = (rel: string): string => fs.readFileSync(path.join(root, rel), 'utf8');
const SPEC = 'docs/features/001-a.feature.md';

async function edit(name: string): Promise<void> {
  await open(() => names().includes(name));
  press(row(name));
  await until(() => button() !== null);
  act(() => button().focus());
  click(button());
  await until(() => field() !== null && field() !== undefined);
}

describe('Change title', () => {
  beforeEach(() => {
    write(root, 'harness.config.json', { agents: { statuses: { todo: 'to do' } } });
    write(root, SPEC, '---\ntitle: Login\nstatus: to do\n---\n# Login\n');
  });

  it('writes the file and shows the title in the head, the document and the row without a watcher event', async () => {
    await edit('Login');
    await unwatch();
    expect(document.activeElement).toBe(field());
    expect(field().value).toBe('Login');
    expect(dialog()?.textContent).toContain(`Changes ${path.join(root, SPEC)}. File names stay.`);
    fill('Sign in');
    submit();
    await until(() => dialog() === null && names().includes('Sign in'));
    await until(() => container.querySelector('.tasks-doc__panel')?.textContent?.includes('Sign in') === true);
    expect(container.querySelector('.tasks-doc__title')?.textContent).toBe('001-a Sign in');
    expect(row('Sign in').getAttribute('aria-selected')).toBe('true');
    expect(text()).toContain('Title changed');
    await until(() => document.activeElement === button());
    expect(file(SPEC)).toBe('---\ntitle: Sign in\nstatus: to do\n---\n# Sign in\n');
  });

  it('does the same for a backlog item', async () => {
    write(root, 'docs/backlog/idea.md', '---\ntitle: Idea\n---\n');
    await open(() => names().includes('Backlog'));
    press(row('Backlog'));
    press(row('Idea'));
    await until(() => button() !== null);
    click(button());
    await until(() => field() !== null && field() !== undefined);
    fill('Better');
    submit();
    await until(() => dialog() === null && names().includes('Better'));
    expect(row('Better').getAttribute('aria-selected')).toBe('true');
    expect(file('docs/backlog/idea.md')).toBe('---\ntitle: Better\n---\n');
  });

  it('keeps the typed text after a stale save, then writes it on the second', async () => {
    await edit('Login');
    write(root, SPEC, '---\ntitle: Theirs\nstatus: to do\n---\n');
    fill('Mine');
    submit();
    await until(() => dialog()?.querySelector('[role="alert"]') != null);
    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toContain('changed to "Theirs" outside');
    expect(field().value).toBe('Mine');
    expect(saveButton()?.textContent).toBe('Save');
    expect(file(SPEC)).toContain('title: Theirs');
    submit();
    await until(() => dialog() === null);
    expect(file(SPEC)).toContain('title: Mine');
  });

  it('does not save a blank title, and an unchanged one writes nothing', async () => {
    await edit('Login');
    expect(dialog()?.textContent).not.toContain('Enter a title.');
    fill('  ');
    expect(dialog()?.textContent).toContain('Enter a title.');
    expect(saveButton()?.disabled).toBe(true);
    fill('Login ');
    const before = fs.statSync(path.join(root, SPEC)).mtimeMs;
    submit();
    await until(() => dialog() === null);
    expect(fs.statSync(path.join(root, SPEC)).mtimeMs).toBe(before);
    expect(text()).not.toContain('Title changed');
  });

  it('shows why a file cannot be edited, with no field and no Save', async () => {
    write(root, SPEC, '---\ntitle: |\n  Login\nstatus: to do\n---\n');
    await open(() => names().length > 0);
    press(all('.tasks-row')[0]);
    await until(() => button() !== null);
    click(button());
    await until(() => dialog()?.querySelector('[role="alert"]') != null);
    expect(dialog()?.textContent).toContain('The title spans more than one line.');
    expect(field()).toBeNull();
    expect(saveButton()).toBeUndefined();
  });

  it('is focusable, does nothing and says why for a task without a spec file', async () => {
    write(root, 'docs/prompt/002-b.prompt.md', 'do it\n');
    await open(() => names().length > 0);
    press(row('002-b'));
    await until(() => button() !== null);
    expect(button().disabled).toBe(false);
    expect(button().getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(button().getAttribute('aria-describedby') ?? '')?.textContent).toBe('There is no spec file');
    click(button());
    await tick();
    expect(dialog()).toBeNull();
    expect(row('002-b')).toBeDefined();
  });

  it('keeps the typed text after a failed write, and cannot be closed or sent twice while saving', async () => {
    await edit('Login');
    let rejectWrite = (_reason: Error): void => undefined;
    const writeTitle = vi.fn(() => new Promise((_resolve, reject) => (rejectWrite = reject)));
    (window as unknown as { seh: { tasks: Record<string, unknown> } }).seh.tasks.writeTitle = writeTitle;
    fill('Mine');
    submit();
    submit();
    expect(writeTitle).toHaveBeenCalledTimes(1);
    expect(saveButton()?.textContent).toBe('Saving…');
    key('Escape');
    expect(dialog()).not.toBeNull();
    expect([...(dialog()?.querySelectorAll('button') ?? [])].every((b) => b.disabled)).toBe(true);
    await act(async () => rejectWrite(new Error('disk full')));
    expect(dialog()?.querySelector('[role="alert"]')?.textContent).toBe('Could not change the title. disk full');
    expect(field().value).toBe('Mine');
    expect(saveButton()?.textContent).toBe('Try again');
    expect(file(SPEC)).toContain('title: Login');
  });

  it('stays when its task goes away, and then puts focus in the search field', async () => {
    write(root, 'docs/features/002-b.feature.md', '---\ntitle: Other\nstatus: to do\n---\n');
    await edit('Login');
    fs.rmSync(path.join(root, SPEC));
    await reload(() => !names().includes('Login'));
    expect(field().value).toBe('Login');
    fill('Mine');
    submit();
    await until(() => dialog()?.querySelector('[role="alert"]') != null);
    expect(dialog()?.textContent).toContain('The file is no longer listed.');
    expect(fs.existsSync(path.join(root, SPEC))).toBe(false);
    expect(file('docs/features/002-b.feature.md')).toContain('title: Other');
    click([...(dialog()?.querySelectorAll('button') ?? [])].find((b) => b.textContent === 'Cancel') as HTMLElement);
    await until(() => document.activeElement === container.querySelector('.list-toolbar input'));
  });

  it('brings the selected row into view when sorting by Name moves it', async () => {
    stored.set('tasks.sort', { by: 'name', dir: 'asc' });
    write(root, 'docs/features/002-b.feature.md', '---\ntitle: Middle\nstatus: to do\n---\n');
    await edit('Login');
    const seen: string[] = [];
    Element.prototype.scrollIntoView = function (this: Element) {
      seen.push(this.querySelector('.files-row__name')?.textContent ?? '');
    };
    fill('Zebra');
    submit();
    await until(() => dialog() === null && seen.includes('Zebra'));
    expect(names()).toEqual(['To do', 'Middle', 'Zebra']);
  });

  it('cannot edit a spec kept in the tracker, also with a local stub', async () => {
    write(root, 'harness.config.json', { agents: { statuses: { todo: 'to do' }, tracker: { kind: 'jira', url: 'https://jira.invalid', user: 'a@example.invalid', write: { spec: true } } } });
    write(root, 'docs/features/AB-1.feature.md', '---\ntitle: Stub\nstatus: to do\n---\n');
    await open(() => names().length > 0);
    press(all('.tasks-row').find((r) => r.textContent?.includes('Stub')) as HTMLElement);
    await until(() => button() !== null);
    expect(button().getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(button().getAttribute('aria-describedby') ?? '')?.textContent).toMatch(/^The title is kept in Jira/);
    click(button());
    await tick();
    expect(dialog()).toBeNull();
  });
});
