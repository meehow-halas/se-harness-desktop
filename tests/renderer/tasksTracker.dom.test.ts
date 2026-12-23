// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcHandleTarget } from '../../src/main/ipc';
import { registerSehTasksIpc } from '../../src/main/seh/ipc';
import type { TrackerRunner } from '../../src/main/seh/trackerRunner';
import { TasksPanel } from '../../src/renderer/tasks/TasksPanel';
import { setTasksViewState } from '../../src/renderer/tasks/viewState';
import { useSehTasks } from '../../src/renderer/tasks/useSehTasks';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { IPC, type ShellScopeDto } from '../../src/shared/api';
import type { SehTaskSessionDto, SehTasksChangedEvent } from '../../src/shared/sehTasks';
import { ALL_OFF, ALL_ON, calls, item, memoryStore, trackerRepo, trackerService } from '../fixtures/sehTracker';
import { spec, tempDir, write } from '../fixtures/sehProject';

// 101 in the real Tasks panel, over the real main-process handlers, service and a stub script.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let dir: string;
let repo: string;
let view = 0;
let scope: ShellScopeDto;
let root: Root | null = null;
let container: HTMLDivElement;
let runner: TrackerRunner;
let inserted: string[];
let linked: SehTaskSessionDto[];
let stored: ReturnType<typeof memoryStore>;

function mount(writes: Record<string, boolean>): void {
  repo = trackerRepo(dir, writes);
  const listeners = new Set<(event: SehTasksChangedEvent) => void>();
  const main = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const ipc: IpcHandleTarget = { handle: (channel, listener) => void main.set(channel, listener) };
  stored = memoryStore();
  const tracker = trackerService(stored.settings, (scopeKeys) => {
    for (const scopeKey of scopeKeys) listeners.forEach((l) => l({ scopeKey }));
  });
  runner = tracker.runner;
  registerSehTasksIpc(ipc, {
    rootFor: () => repo,
    sessionsOf: () => [],
    workspacesOf: () => [],
    send: (event) => listeners.forEach((l) => l(event)),
    tracker: tracker.service,
  });
  const call = (channel: string) => async (...args: unknown[]) => main.get(channel)?.(undefined, ...args);
  const tasks = {
    ...Object.fromEntries(Object.entries(IPC).filter(([name]) => name.startsWith('sehTracker')).map(([name, channel]) => [`tracker${name.slice('sehTracker'.length)}`, call(channel)])),
    list: call(IPC.sehTasksList),
    readDoc: call(IPC.sehTasksReadDoc),
    watch: call(IPC.sehTasksWatch),
    unwatch: call(IPC.sehTasksUnwatch),
    onChanged: (listener: (event: SehTasksChangedEvent) => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  (window as unknown as { seh: unknown }).seh = { tasks, shell: { openExternal: async () => undefined }, settings: { get: async (_key: string, fallback?: unknown) => fallback, set: async () => undefined } };
}

function Pane() {
  const tasks = useSehTasks(scope);
  return createElement(TasksPanel, {
    scope,
    name: 'Shop',
    mode: 'session',
    tasks,
    context: { context: { sessions: linked, workspaces: [] }, failed: false },
    isStarting: () => false,
    onRun: () => undefined,
    onOpenSession: () => undefined,
    onInsert: (paths: string[]) => inserted.push(...paths),
    onInsertText: (text: string) => inserted.push(text),
  });
}

beforeEach(() => {
  dir = tempDir();
  inserted = [];
  linked = [];
  view += 1;
  scope = { kind: 'session', id: `s${view}` };
  vi.stubGlobal('ResizeObserver', class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  });
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined }));
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  runner.dispose();
  container.remove();
  vi.unstubAllGlobals();
  fs.rmSync(dir, { recursive: true, force: true });
});

async function settle(): Promise<void> {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
}
async function until(check: () => void): Promise<void> {
  const deadline = Date.now() + 8000;
  for (;;) {
    await settle();
    try {
      check();
      return;
    } catch (err) {
      if (Date.now() > deadline) throw err;
    }
  }
}
async function open(writes: Record<string, boolean>, before?: () => void): Promise<void> {
  mount(writes);
  before?.();
  root = createRoot(container);
  await act(async () => root?.render(createElement(ToastProvider, null, createElement(Pane))));
  await until(() => expect(rows().length).toBeGreaterThan(0));
}
const rows = (): string[] => [...container.querySelectorAll('[role="treeitem"]')].map((r) => r.textContent ?? '');
const row = (text: string): HTMLElement | undefined => [...container.querySelectorAll<HTMLElement>('[role="treeitem"]')].find((r) => r.textContent?.includes(text));
const button = (text: string): HTMLButtonElement | undefined => [...document.querySelectorAll('button')].find((b) => b.textContent === text || b.getAttribute('aria-label') === text);
const text = (): string => container.textContent ?? '';
async function click(el: Element | null | undefined): Promise<void> {
  if (!el) throw new Error('nothing to click');
  await act(async () => (el as HTMLElement).click());
  await settle();
}
async function press(target: Element | null | undefined, key: string): Promise<void> {
  if (!target) throw new Error('nothing to press');
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key }));
  });
  await settle();
}
const search = (): HTMLInputElement => container.querySelector('input') as HTMLInputElement;
async function type(value: string): Promise<void> {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(search(), value);
    search().dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle();
}

describe('tracker content in the Tasks tab (101)', () => {
  it('asks in one banner, then reads statuses and documents with the read time, and withdraws', async () => {
    await open(ALL_ON);
    expect(text()).toContain('Allow reading tasks from Jira?');
    expect(text()).toContain(`.seh/scripts/jira get in ${repo}`);
    expect(row('005-remote')?.textContent).toContain('status not read');
    await click(row('005-remote'));
    expect(text()).toContain('The spec is kept in Jira. Reading from Jira is not allowed.');
    expect([...container.querySelectorAll('button')].filter((b) => b.textContent === 'Allow reading')).toHaveLength(1);
    expect(text()).toContain("Couldn't check GG-9");
    expect(button('Run it')?.getAttribute('aria-disabled')).not.toBe('true');
    expect(calls(repo)).toEqual([]);

    await click(button('Allow reading'));
    await until(() => expect(text()).toContain('Tracker spec of five'));
    expect(text()).toContain('Read from Jira at');
    expect(text()).not.toContain("Couldn't check");
    await until(() => expect(row('Gotowe kodowo')).toBeDefined());
    // The tracker status gives the actions of its group.
    expect(button('Check it')).toBeDefined();
    expect(button('Run it')).toBeUndefined();

    await click(button('Insert prompt'));
    expect(inserted).toEqual(['Read the implementation prompt of 005-remote (.seh/scripts/jira get 005-remote)']);

    await click(button('Tracker reading'));
    await click([...document.querySelectorAll('[role="menuitem"]')].find((m) => m.textContent === 'Stop reading from Jira'));
    await until(() => expect(text()).not.toContain('Tracker spec of five'));
    expect(document.body.textContent).toContain('Reading from Jira is off');
    expect(document.activeElement).toBe(button('Refresh tasks'));
  });

  it('with every action off shows no banner until "Show Jira item", and replaces local files with the tracker version', async () => {
    await open(ALL_OFF);
    await click(row('001-local'));
    await until(() => expect(text()).toContain('Local one'));
    expect(text()).not.toContain('Allow reading');
    await click(button('Show Jira item'));
    expect(text()).toContain('Allow reading tasks from Jira?');
    expect(document.activeElement).toBe(button('Allow reading'));
    await click(button('Not now'));
    expect(text()).not.toContain('Allow reading');
    expect(document.activeElement).toBe(button('Show Jira item'));
    expect(calls(repo)).toEqual([]);

    await click(button('Show Jira item'));
    await click(button('Allow reading'));
    await until(() => expect(text()).toContain('Tracker spec of one'));
    // GG-9 is a `depends` key no local spec holds; no bound task is read by itself.
    expect(calls(repo).filter((c) => !c.startsWith('get|GG-9'))).toEqual(['get|GG-1|--user-request|Show Jira item']);
    expect(text()).toContain('Jira version, read ');
    expect(text()).not.toContain('Body of Local one');
    await click(button('Back to local files'));
    await until(() => expect(text()).toContain('Body of Local one'));
    expect(document.activeElement).toBe(button('Show Jira item'));
  });

  it('colours the source view of tracker content and keeps its text and its HTML as text (103)', async () => {
    const body = '---\nid: seven\n---\n\n# Seven <img src=x onerror="boom()">\n\n<script>boom()</script> done';
    await open(ALL_ON, () => item(repo, 'GG-5', { summary: 'Five', status: 'Backlog', spec: body }));
    await click(row('005-remote'));
    await click(button('Allow reading'));
    await until(() => expect(button('Source')).toBeDefined());
    await click(button('Source'));
    const pre = container.querySelector('.files-preview__text');
    expect(pre?.textContent).toBe(body);
    expect(pre?.querySelector('.hljs-section')?.textContent).toContain('# Seven');
    expect(pre?.querySelector('.hljs-attr')?.textContent).toBe('id:');
    expect(pre?.querySelector('img, script')).toBeNull();
  });

  it('keeps local content out of a failed tracker view and says why', async () => {
    await open(ALL_OFF, () => write(repo, 'stub/GG-1.fail', 'BLOCKED: Jira request failed — check the Jira URL and retry\n'));
    await click(row('001-local'));
    await click(button('Show Jira item'));
    await click(button('Allow reading'));
    await until(() => expect(text()).toContain("Can't reach Jira"));
    expect(text()).toContain('BLOCKED: Jira request failed');
    expect(text()).not.toContain('Body of Local one');
    expect(button('Retry')).toBeDefined();
    expect(button('Back to local files')).toBeDefined();
  });

  it('opens a task by key from the search field, then removes it with Undo', async () => {
    await open(ALL_ON, () => item(repo, 'GG-7', { summary: 'Seventh', status: 'Backlog', spec: 'Seven spec' }));
    await click(button('Allow reading'));
    await until(() => expect(button('Allow reading')).toBeUndefined());
    await type('GG-1');
    expect(rows().join()).not.toContain('Open GG-1');
    expect(rows().join()).toContain('001-local');
    await type('nothing');
    expect(rows()).toEqual([]);
    await type('GG-99');
    await press(search(), 'Enter');
    await until(() => expect(text()).toContain('GG-99 was not found in Jira'));
    expect(search().value).toBe('GG-99');
    expect(rows()).toEqual(['Open GG-99 from Jira']);

    await type('GG-7');
    expect(rows()).toEqual(['Open GG-7 from Jira']);
    await press(search(), 'ArrowDown');
    expect(document.activeElement).toBe(row('Open GG-7'));
    await act(async () => {
      for (let i = 0; i < 2; i += 1) document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' }));
    });
    await until(() => expect(document.activeElement?.textContent).toContain('GG-7 Seventh'));
    expect(calls(repo).filter((c) => c.startsWith('get|GG-7|--user-request'))).toHaveLength(1);
    expect(search().value).toBe('');
    expect(document.activeElement?.textContent).toContain('by key');
    await until(() => expect(text()).toContain('Seven spec'));

    await click(button('Remove from list'));
    await until(() => expect(row('GG-7')).toBeUndefined());
    expect(text()).toContain('Select a task to see its documents');
    expect(document.activeElement?.getAttribute('role')).toBe('treeitem');
    const before = calls(repo).length;
    await click(button('Undo'));
    await until(() => expect(text()).toContain('Seven spec'));
    expect(calls(repo)).toHaveLength(before);
  });

  it('shows one line for keys that background reads did not find', async () => {
    await open(ALL_ON, () => {
      fs.rmSync(path.join(repo, 'stub/GG-1.out'));
      write(repo, 'docs/features/006-gone.feature.md', spec('Gone', 'Nowe', 'tracker: GG-6\n'));
    });
    setTasksViewState(`session:s${view}`, {});
    await click(button('Allow reading'));
    await until(() => expect(text()).toMatch(/Not found in Jira: GG-(6, GG-1|1, GG-6)/));
  });

  it('moves through every row without a banner while every action is off', async () => {
    await open(ALL_OFF);
    act(() => container.querySelector<HTMLElement>('[role="treeitem"][tabindex="0"]')?.focus());
    for (let i = 0; i < 5; i += 1) await press(document.activeElement, 'ArrowDown');
    expect(document.activeElement?.closest('[role="tree"]')).not.toBeNull();
    expect(text()).not.toContain('Allow reading');
  });

  it('fills a by-key task in place, offers "Show item" only where local files or nothing are shown, and changes no file', async () => {
    await open(ALL_OFF, () => item(repo, 'GG-7', { summary: 'Seventh', status: 'Backlog', spec: 'Seven spec' }));
    await type('GG-7');
    await click(row('Open GG-7'));
    await click(button('Allow reading'));
    await until(() => expect(text()).toContain('Seven spec'));
    expect(calls(repo)).toContain('get|GG-7|--user-request|Open GG-7 from Jira');
    expect(button('Back to local files')).toBeUndefined();
    expect(button('Show Jira item')).toBeDefined();
    // A tracker document is not a file: no review note and no insert-path control.
    expect([...container.querySelectorAll('.tasks-tracker__doc button')].map((b) => b.textContent)).toEqual(['Source', 'Formatted']);
    await click(button('Source'));
    expect(container.querySelector('.tasks-tracker__doc pre')?.textContent).toBe('Seven spec');
    expect(fs.readFileSync(path.join(repo, 'docs/features/001-local.feature.md'), 'utf8')).toContain('Body of Local one');
    expect(fs.readdirSync(path.join(repo, 'docs/features')).sort()).toEqual(['001-local.feature.md', '005-remote.feature.md']);
  });

  it('has no "Show item" for a task whose documents all come from the tracker, and blocks on a read, unfinished dependency', async () => {
    await open(ALL_ON, () => {
      item(repo, 'GG-9', { status: 'Doing' });
      item(repo, 'GG-5', { status: 'Backlog', spec: 'S', prompt: 'P', log: 'L' });
    });
    await click(row('005-remote'));
    await click(button('Allow reading'));
    await until(() => expect(text()).toContain('Needs GG-9 to be done'));
    expect(button('Run it')?.getAttribute('aria-disabled')).toBe('true');
    expect(button('Show Jira item')).toBeUndefined();
  });

  it('says a document could not be read, with "Retry" that reads it and focuses the view switch', async () => {
    await open(ALL_ON, () => write(repo, 'stub/GG-5.fail', 'BLOCKED: Jira request failed — retry\n'));
    await click(button('Allow reading'));
    await until(() => expect(document.activeElement).toBe(search()));
    await click(row('005-remote'));
    await until(() => expect(container.querySelector('.tasks-doc [role="alert"]')?.textContent).toContain("Can't reach Jira"));
    expect(text()).not.toContain('No spec file');
    expect(button('Run it')?.getAttribute('aria-disabled')).not.toBe('true');
    fs.rmSync(path.join(repo, 'stub/GG-5.fail'));
    const retry = container.querySelector<HTMLButtonElement>('.tasks-doc [role="alert"] button');
    // A real press focuses the button; `click()` alone does not.
    act(() => retry?.focus());
    await click(retry);
    await until(() => expect(text()).toContain('Tracker spec of five'));
    expect(document.activeElement?.getAttribute('role')).toBe('tab');
  });

  it('keeps one entry with its sessions once a task opened by key has local files', async () => {
    linked = [{ taskKey: 'GG-7', id: 'a', name: 'n', workspaceId: 'w', workspaceName: 'W', projectId: 'p' }];
    await open(ALL_ON, () => write(repo, 'docs/features/009-seven.feature.md', spec('Seven', 'Nowe', 'tracker: GG-7\n')));
    await type('GG-7');
    expect(rows().filter((r) => r.includes('Seven'))).toHaveLength(1);
    expect(row('009-seven')?.textContent).toContain('Sessions: 1');
  });

  it('shows "Not read from Jira yet" for a by-key task selected with reading allowed', async () => {
    await open(ALL_OFF, () => {
      item(repo, 'GG-7', { summary: 'Seventh', status: 'Backlog', spec: 'Seven spec' });
      stored.settings.addKey(repo, 'GG-7');
    });
    await click(row('001-local'));
    await click(button('Show Jira item'));
    await click(button('Allow reading'));
    await until(() => expect(text()).toContain('Tracker spec of one'));
    await click(row('GG-7'));
    await until(() => expect(row('GG-7 Seventh')).toBeDefined());
    expect(text()).toContain('Not read from Jira yet');
    expect(text()).not.toContain('No spec file');
    await click(button('Show Jira item'));
    await until(() => expect(text()).toContain('Seven spec'));
  });
});
