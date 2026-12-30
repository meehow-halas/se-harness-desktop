// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcHandleTarget } from '../../src/main/ipc';
import { registerSehTasksIpc } from '../../src/main/seh/ipc';
import type { TrackerRunner } from '../../src/main/seh/trackerRunner';
import { MIRRORED_SEH_VERSION } from '../../src/main/seh/sehVersion';
import { TasksPanel } from '../../src/renderer/tasks/TasksPanel';
import { setTasksViewState } from '../../src/renderer/tasks/viewState';
import { useSehTasks } from '../../src/renderer/tasks/useSehTasks';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { IPC, type ShellScopeDto } from '../../src/shared/api';
import type { SehTaskSessionDto, SehTasksChangedEvent } from '../../src/shared/sehTasks';
import { ALL_OFF, ALL_ON, calls, item, memoryStore, trackerConfig, trackerRepo, trackerService } from '../fixtures/sehTracker';
import { FIND_EVENT } from '../../src/renderer/find/FindBar';
import { config, spec, STATUSES, tempDir, write } from '../fixtures/sehProject';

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
let opened: string[];
let mode: 'session' | 'scope';
// Every read has its own time, as with the real clock.
let reads = 0;

function mount(writes: Record<string, boolean>): void {
  repo = trackerRepo(dir, writes);
  const listeners = new Set<(event: SehTasksChangedEvent) => void>();
  const main = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const ipc: IpcHandleTarget = { handle: (channel, listener) => void main.set(channel, listener) };
  stored = memoryStore();
  const tracker = trackerService(stored.settings, (scopeKeys) => {
    for (const scopeKey of scopeKeys) listeners.forEach((l) => l({ scopeKey }));
  }, undefined, () => new Date(Date.UTC(2026, 11, 23, 10, 0, (reads += 1))).toISOString());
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
  (window as unknown as { seh: unknown }).seh = { tasks, shell: { openExternal: async (url: string) => void opened.push(url) }, settings: { get: async (_key: string, fallback?: unknown) => fallback, set: async () => undefined } };
}

function Pane() {
  const tasks = useSehTasks(scope);
  return createElement(TasksPanel, {
    scope,
    name: 'Shop',
    mode,
    tasks,
    context: { context: { sessions: linked, workspaces: [] }, failed: false },
    isStarting: () => false,
    isPlanning: () => false,
    onPlan: () => undefined,
    onRun: () => undefined,
    onOpenSession: () => undefined,
    onInsert: (paths: string[]) => inserted.push(...paths),
    onInsertText: (text: string) => inserted.push(text),
  });
}

beforeEach(() => {
  dir = tempDir();
  inserted = [];
  opened = [];
  mode = 'session';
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
// By task key, or by text the row shows.
const row = (text: string): HTMLElement | undefined => [...container.querySelectorAll<HTMLElement>('[role="treeitem"]')].find((r) => r.dataset.row === `task:${text}` || r.textContent?.includes(text));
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
// The tracker button of the action row (122): the split button, or the one icon button of the only action.
const trackerButton = (): HTMLElement | null => container.querySelector('.tasks-actions__row > .tasks-tracker-button');
const chevron = (): HTMLButtonElement | undefined => button('More Jira actions');
const canUpdate = (): boolean => chevron() !== undefined || button('Update from Jira') !== undefined;
const menuItems = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')];
async function updateItem(): Promise<void> {
  if (chevron() === undefined) return click(button('Update from Jira'));
  await click(chevron());
  await click(menuItems().find((m) => m.textContent === 'Update from Jira'));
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

  it('with every action off shows no banner until "Update from Jira", and replaces local files with the tracker version', async () => {
    await open(ALL_OFF);
    await click(row('001-local'));
    await until(() => expect(text()).toContain('Local one'));
    expect(text()).not.toContain('Allow reading');
    await updateItem();
    expect(text()).toContain('Allow reading tasks from Jira?');
    expect(document.activeElement).toBe(button('Allow reading'));
    await click(button('Not now'));
    expect(text()).not.toContain('Allow reading');
    expect(document.activeElement).toBe(chevron());
    expect(calls(repo)).toEqual([]);

    await updateItem();
    await click(button('Allow reading'));
    await until(() => expect(text()).toContain('Tracker spec of one'));
    // GG-9 is a `depends` key no local spec holds; no bound task is read by itself.
    expect(calls(repo).filter((c) => !c.startsWith('get|GG-9'))).toEqual(['get|GG-1|--user-request|Update from Jira']);
    expect(text()).toContain('Jira version, read ');
    expect(text()).not.toContain('Body of Local one');
    await click(button('Back to local files'));
    await until(() => expect(text()).toContain('Body of Local one'));
    expect(document.activeElement).toBe(chevron());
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
    await updateItem();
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
    expect(row('001-local')).toBeDefined();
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

  it('fills a by-key task in place, offers "Update from Jira" only where local files or nothing are shown, and changes no file', async () => {
    await open(ALL_OFF, () => item(repo, 'GG-7', { summary: 'Seventh', status: 'Backlog', spec: 'Seven spec' }));
    await type('GG-7');
    await click(row('Open GG-7'));
    await click(button('Allow reading'));
    await until(() => expect(text()).toContain('Seven spec'));
    expect(calls(repo)).toContain('get|GG-7|--user-request|Open GG-7 from Jira');
    expect(button('Back to local files')).toBeUndefined();
    expect(canUpdate()).toBe(true);
    // A tracker document is not a file: no review note and no insert-path control.
    expect([...container.querySelectorAll('.tasks-tracker__doc button')].map((b) => b.textContent)).toEqual(['Source', 'Formatted']);
    await click(button('Source'));
    expect(container.querySelector('.tasks-tracker__doc pre')?.textContent).toBe('Seven spec');
    expect(fs.readFileSync(path.join(repo, 'docs/features/001-local.feature.md'), 'utf8')).toContain('Body of Local one');
    expect(fs.readdirSync(path.join(repo, 'docs/features')).sort()).toEqual(['001-local.feature.md', '005-remote.feature.md']);
  });

  it('closes the document find when "Update from Jira" replaces the local text (120)', async () => {
    await open(ALL_OFF, () => item(repo, 'GG-5', { summary: 'Fifth', status: 'Backlog', spec: 'Five spec' }));
    await click(row('005-remote'));
    await until(() => expect(container.querySelector('[data-find-text]')).not.toBeNull());
    const content = container.querySelector('.files-split__preview .files-preview__content') as HTMLElement;
    await act(async () => void content.dispatchEvent(new CustomEvent(FIND_EVENT, { bubbles: true })));
    expect(container.querySelector('.find-bar')).not.toBeNull();
    await updateItem();
    if (button('Allow reading')) await click(button('Allow reading'));
    await until(() => expect(button('Back to local files')).toBeDefined());
    expect(container.querySelector('.find-bar')).toBeNull();
  });

  it('has no "Update from Jira" for a task whose documents all come from the tracker, and blocks on a read, unfinished dependency', async () => {
    await open(ALL_ON, () => {
      item(repo, 'GG-9', { status: 'Doing' });
      item(repo, 'GG-5', { status: 'Backlog', spec: 'S', prompt: 'P', log: 'L' });
    });
    await click(row('005-remote'));
    await click(button('Allow reading'));
    await until(() => expect(text()).toContain('Needs GG-9 to be done'));
    expect(button('Run it')?.getAttribute('aria-disabled')).toBe('true');
    expect(canUpdate()).toBe(false);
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
    await updateItem();
    await click(button('Allow reading'));
    await until(() => expect(text()).toContain('Tracker spec of one'));
    await click(row('GG-7'));
    await until(() => expect(row('GG-7 Seventh')).toBeDefined());
    expect(text()).toContain('Not read from Jira yet');
    expect(text()).not.toContain('No spec file');
    await updateItem();
    await until(() => expect(text()).toContain('Seven spec'));
  });
});

describe('the tracker button of the action row (122)', () => {
  const lastInRow = (): Element | null | undefined => container.querySelector('.tasks-actions__row')?.lastElementChild;
  const icons = (): (string | null)[] => [...(trackerButton()?.querySelectorAll('.icon') ?? [])].map((i) => i.getAttribute('data-icon'));
  const toasts = (): string[] => [...document.querySelectorAll('.toast__text')].map((t) => t.textContent ?? '').filter((t) => t.endsWith('item read'));
  const reading = (): string => [...container.querySelectorAll('.tasks-doc > [role="status"]')].map((s) => s.textContent).join('');
  const fail = 'BLOCKED: Jira request failed — retry\n';

  it('is one split button ending the row: the main part opens the item without consent or a tracker call, the menu updates', async () => {
    await open(ALL_OFF);
    await click(row('001-local'));
    expect(lastInRow()).toBe(trackerButton());
    expect(trackerButton()?.classList.contains('split-button')).toBe(true);
    expect(button('Open GG-1')?.className).not.toContain('primary');
    expect(icons()).toEqual(['external-link', 'chevron-down']);
    expect(container.querySelector('.tasks-doc__head')?.textContent).not.toContain('Open GG-1');

    await click(button('Open GG-1'));
    expect(opened).toEqual(['https://x.atlassian.net/browse/GG-1']);
    expect(text()).not.toContain('Allow reading');
    expect(row('001-local')?.getAttribute('aria-selected')).toBe('true');
    expect(calls(repo)).toEqual([]);

    await click(chevron());
    expect(menuItems().map((m) => m.textContent)).toEqual(['Update from Jira']);
    await press(document.activeElement, 'Escape');
    // Another task: the button acts on it.
    await click(row('005-remote'));
    await click(button('Open GG-5'));
    expect(opened.at(-1)).toBe('https://x.atlassian.net/browse/GG-5');
    expect(button('Open GG-1')).toBeUndefined();
  });

  it('is one icon button without the arrow when only one action is available, and none without any', async () => {
    // No web address: update only. 005-remote with every part in the tracker has nothing to update.
    await open(ALL_ON, () => write(repo, 'harness.config.json', trackerConfig(ALL_ON, 'x.atlassian.net')));
    await click(row('001-local'));
    expect(lastInRow()).toBe(trackerButton());
    expect(trackerButton()).toBe(button('Update from Jira'));
    expect(icons()).toEqual(['cloud-download']);
    expect(chevron()).toBeUndefined();
    await click(row('005-remote'));
    expect(trackerButton()).toBeNull();
  });

  it('is one external-link button when the item cannot be updated', async () => {
    await open(ALL_ON);
    await click(row('005-remote'));
    expect(trackerButton()).toBe(button('Open GG-5'));
    expect(icons()).toEqual(['external-link']);
    expect(chevron()).toBeUndefined();
  });

  it('stands alone in the row of a task with no other action', async () => {
    mode = 'scope';
    await open(ALL_OFF, () => write(repo, 'docs/features/007-done.feature.md', spec('Done one', 'Zrobione', 'tracker: GG-1\n')));
    await click(row('Zrobione'));
    await click(row('Done one'));
    expect(button('Run it')).toBeUndefined();
    expect(container.querySelector('.tasks-actions__row')?.children).toHaveLength(1);
    expect(lastInRow()).toBe(trackerButton());
  });

  it('says once that the item was read, also when nothing changed, and that local files stay as they are', async () => {
    // A script that waits while `stub/hold` is there. Changed before consent, which is tied to the scripts.
    await open(ALL_OFF, () => {
      const script = path.join(repo, '.seh/scripts/jira');
      fs.writeFileSync(script, fs.readFileSync(script, 'utf8').replace('line=', 'while [ -f stub/hold ]; do sleep 0.05; done\nline='));
      expect(fs.readFileSync(script, 'utf8')).toContain('stub/hold');
    });
    await click(row('001-local'));
    const before = fs.readFileSync(path.join(repo, 'docs/features/001-local.feature.md'), 'utf8');
    await updateItem();
    expect(toasts()).toEqual([]);
    await click(button('Allow reading'));
    await until(() => expect(toasts()).toEqual(['Jira item read']));
    expect(container.querySelector('.tasks-tracker__banner')?.textContent).toMatch(/^Jira version, read .+\. Local files are not changed\./);
    expect(fs.readFileSync(path.join(repo, 'docs/features/001-local.feature.md'), 'utf8')).toBe(before);
    await click(button('Back to local files'));
    expect(document.activeElement).toBe(chevron());

    // The same content again, read slowly: kept on screen with the reading line, then one more toast.
    write(repo, 'stub/hold', '');
    // Toasts time out, so the new ones are told apart by element, not counted.
    const readToasts = (): Element[] => [...document.querySelectorAll('.toast__text')].filter((t) => t.textContent === 'Jira item read');
    const earlier = new Set(readToasts());
    const fresh = (): number => readToasts().filter((t) => !earlier.has(t)).length;
    await updateItem();
    await until(() => expect(reading()).toBe('Reading from Jira…'));
    expect(text()).toContain('Tracker spec of one');
    expect(fresh()).toBe(0);
    fs.rmSync(path.join(repo, 'stub/hold'));
    await until(() => expect(reading()).toBe(''));
    await until(() => expect(fresh()).toBe(1));
  }, 30_000);

  it('shows the banner and no toast when the update fails', async () => {
    await open(ALL_OFF, () => write(repo, 'stub/GG-1.fail', fail));
    await click(row('001-local'));
    await updateItem();
    await click(button('Allow reading'));
    await until(() => expect(container.querySelector('.tasks-doc [role="alert"]')?.textContent).toContain("Can't reach Jira"));
    expect(toasts()).toEqual([]);
    expect(text()).toContain('Jira version. Local files are not changed.');
    fs.rmSync(path.join(repo, 'stub/GG-1.fail'));
    await click(container.querySelector('.tasks-doc [role="alert"] button'));
    await until(() => expect(toasts()).toEqual(['Jira item read']));
  });

  it('reads a task opened by key again in place, without the sentence about local files', async () => {
    await open(ALL_OFF, () => item(repo, 'GG-7', { summary: 'Seventh', status: 'Backlog', spec: 'Seven spec' }));
    await type('GG-7');
    await click(row('Open GG-7'));
    await click(button('Allow reading'));
    await until(() => expect(text()).toContain('Seven spec'));
    item(repo, 'GG-7', { summary: 'Seventh', status: 'Backlog', spec: 'Seven spec, again' });
    await updateItem();
    await until(() => expect(text()).toContain('Seven spec, again'));
    await until(() => expect(toasts()).toContain('Jira item read'));
    expect(text()).not.toContain('Local files are not changed');
  });

  it('retries a failed update of a task opened by key as an update, with parts kept in the tracker', async () => {
    await open(ALL_ON, () => item(repo, 'GG-7', { summary: 'Seventh', status: 'Backlog', spec: 'Seven spec' }));
    await type('GG-7');
    await click(row('Open GG-7'));
    if (button('Allow reading')) await click(button('Allow reading'));
    await until(() => expect(text()).toContain('Seven spec'));
    write(repo, 'stub/GG-7.fail', fail);
    await updateItem();
    const retry = (): HTMLButtonElement | null => container.querySelector('.tasks-doc [role="alert"] button');
    await until(() => expect(retry()).not.toBeNull());
    expect(toasts()).toEqual([]);
    fs.rmSync(path.join(repo, 'stub/GG-7.fail'));
    const asked = (): number => calls(repo).filter((c) => c === 'get|GG-7|--user-request|Update from Jira').length;
    const before = asked();
    await click(retry());
    await until(() => expect(toasts()).toEqual(['Jira item read']));
    expect(asked()).toBe(before + 1);
  }, 30_000);

  it('keeps the focus in the tab when the button changes its form or goes away', async () => {
    await open(ALL_OFF);
    await click(row('001-local'));
    const focused = async (el: HTMLElement | undefined): Promise<void> => act(async () => el?.focus());
    await focused(chevron());
    write(repo, 'harness.config.json', trackerConfig(ALL_OFF, 'x.atlassian.net'));
    await until(() => expect(chevron()).toBeUndefined());
    await until(() => expect(document.activeElement).toBe(button('Update from Jira')));
    write(repo, 'harness.config.json', config({}));
    await until(() => expect(trackerButton()).toBeNull());
    await until(() => expect(document.activeElement).not.toBe(document.body));
    expect(document.activeElement?.closest('.tasks-panel')).not.toBeNull();
  }, 30_000);
});

// 107: a built task with an open change.
describe('a change made after the task was built', () => {
  const head = '| date | agent | action | note |\n|------|-------|--------|------|\n';
  const row107 = (agent: string, action: string, note: string): string => `| 2026-12-27 | ${agent} | ${action} | ${note} |\n`;
  const change = row107('architect', 'spec change', 'spec change: first one<br>continued');
  const closed = row107('implementer', 'implemented', 'done');
  const logFile = 'docs/feature-log/010-built.log.md';
  const built = (log: string) => (): void => {
    write(repo, 'docs/features/010-built.feature.md', spec('Built one', 'Gotowe kodowo'));
    write(repo, 'docs/prompt/010-built.prompt.md', 'p\n');
    write(repo, logFile, head + log);
  };
  const actions = (): string[] => [...container.querySelectorAll('.split-button:not(.tasks-tracker-button) .split-button__main')].map((b) => b.textContent ?? '');
  const main = (label: string): HTMLButtonElement | undefined => [...container.querySelectorAll<HTMLButtonElement>('.split-button__main')].find((b) => b.textContent === label);
  const described = (el: Element | null | undefined): string[] => (el?.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => document.getElementById(id)?.textContent ?? '');
  const changes = (): string[] => [...container.querySelectorAll('.tasks-changes li')].map((li) => li.textContent ?? '');
  const CHANGED = 'Changed after it was built. Build the change before you check the task.';

  // The watch may arm late, so the file is written again until the window follows.
  async function rewrite(log: string, check: () => void): Promise<void> {
    let n = 0;
    await until(() => {
      write(repo, logFile, `${head}${log}${'\n'.repeat((n += 1))}`);
      check();
    });
  }
  async function focus(el: HTMLElement | null | undefined): Promise<void> {
    await act(async () => el?.focus());
  }

  it('offers Run it and Do it with the mark and the changes, and Check it once the change is built', async () => {
    await open(ALL_OFF, built(row107('architect', 'spec change', 'spec change: old') + closed + change + row107('designer', 'ux change', 'ux change: second<br>D1: not part')));
    await click(row('Built one'));
    await until(() => expect(actions()).toEqual(['Run it', 'Do it']));
    expect(row('Built one')?.querySelector('.chip:not(.chip--outline)')?.textContent).toBe('changed');
    expect(changes()).toEqual(['first one\ncontinued', 'second']);
    expect(document.getElementById(container.querySelector('.tasks-changes')?.getAttribute('aria-labelledby') ?? '')?.textContent).toBe('Changes to build');
    expect(described(main('Run it'))).toEqual([CHANGED]);
    expect(container.querySelector('.tasks-changes')?.hasAttribute('tabindex')).toBe(false);

    const said = (): string | undefined => [...container.querySelectorAll('[role="status"].visually-hidden')].map((s) => s.textContent ?? '').find((s) => s.startsWith('Log shown'));
    await focus(button('Show log'));
    await click(button('Show log'));
    expect(container.querySelector('.tasks-doc__views [role="tab"][aria-selected="true"]')?.textContent).toBe('Log');
    expect(document.activeElement).toBe(button('Show log'));
    const first = said();
    await click(button('Show log'));
    expect(said()).not.toBe(first);
    expect(first).toBe('Log shown');

    // Show log goes away with the change: focus goes to the first action.
    await rewrite(change + closed, () => expect(actions()).toEqual(['Check it']));
    expect(document.activeElement).toBe(main('Check it'));
    expect(changes()).toEqual([]);
    expect(row('Built one')?.textContent).not.toContain('changed');
    expect(text()).not.toContain(CHANGED);

    // Focus on a button that goes away, and focus elsewhere.
    await rewrite(change, () => expect(actions()).toEqual(['Run it', 'Do it']));
    expect(document.activeElement).toBe(main('Run it'));
    await focus(search());
    await rewrite(closed, () => expect(actions()).toEqual(['Check it']));
    expect(document.activeElement).toBe(search());
  }, 40_000);

  it('disables the actions for the reasons of todo, and leaves focus on the document tab when none is left', async () => {
    const file = 'docs/features/010-built.feature.md';
    await open(ALL_OFF, () => {
      write(repo, 'harness.config.json', JSON.stringify({ agents: { statuses: STATUSES, designer: { enabled: true } } }));
      for (let n = 1; n <= 5; n += 1) write(repo, `docs/features/02${n}-dep.feature.md`, spec('Dep', 'Nowe'));
      write(repo, file, spec('Built one', 'W przeglądzie', 'ui: true\ndepends: [021-dep, 022-dep, 023-dep, 024-dep, 025-dep]\n'));
      write(repo, logFile, head + change);
    });
    await click(row('Built one'));
    await until(() => expect(actions()).toEqual(['Run it', 'Do it']));
    const needs = 'Run it, Do it: Needs 021-dep, 022-dep, 023-dep and 2 more to be done';
    expect(described(main('Run it'))).toEqual([CHANGED, needs]);
    expect(described(main('Do it'))).toEqual([CHANGED, needs]);
    await focus(main('Do it'));
    let n = 0;
    await until(() => {
      write(repo, file, `${spec('Built one', 'Zrobione')}${'\n'.repeat((n += 1))}`);
      expect(actions()).toEqual([]);
    });
    expect(changes()).toEqual([]);
    expect(document.activeElement).toBe(container.querySelector('.tasks-doc__views [role="tab"][aria-selected="true"]'));
  }, 30_000);

  it('opens the Log tab from the tracker item view', async () => {
    await open(ALL_OFF, () => {
      built(change)();
      write(repo, 'docs/features/010-built.feature.md', spec('Built one', 'Gotowe kodowo', 'tracker: GG-1\n'));
    });
    await click(row('Built one'));
    await until(() => expect(canUpdate()).toBe(true));
    await updateItem();
    await click(button('Allow reading'));
    await until(() => expect(button('Back to local files')).toBeDefined());
    await click(button('Show log'));
    expect(button('Back to local files')).toBeUndefined();
    expect(container.querySelector('.tasks-doc__views [role="tab"][aria-selected="true"]')?.textContent).toBe('Log');
  }, 30_000);

  it('closes the menu of an action that goes away', async () => {
    await open(ALL_OFF, built(change));
    await click(row('Built one'));
    await until(() => expect(actions()).toContain('Do it'));
    await focus(button('More Do it options'));
    await click(button('More Do it options'));
    await until(() => expect(document.querySelector('[role="menu"]')).not.toBeNull());
    await rewrite(change + closed, () => expect(actions()).toEqual(['Check it']));
    await until(() => expect(document.activeElement).toBe(main('Check it')));
    expect(document.querySelector('[role="menu"]')).toBeNull();
  }, 30_000);

  it('follows the tracker log: said while not read, dropped after Stop reading', async () => {
    const NOT_READ = 'The log was not read from Jira, so a change may be open.';
    await open(ALL_ON, () => {
      write(repo, 'docs/features/001-local.feature.md', spec('Local one', 'Gotowe kodowo', 'tracker: GG-1\n'));
      item(repo, 'GG-1', { status: 'Coding done', spec: 'S', prompt: 'P', log: 'architect · spec change\nspec change: from the tracker' });
    });
    await click(row('Local one'));
    await until(() => expect(text()).toContain(NOT_READ));
    expect(actions()).toEqual(['Check it']);
    expect(described(main('Check it'))).toEqual([NOT_READ]);
    await click(button('Allow reading'));
    await until(() => expect(changes()).toEqual(['from the tracker']));
    expect(actions()).toEqual(['Run it', 'Do it']);
    expect(text()).not.toContain(NOT_READ);

    // A failed re-read keeps what was read before.
    write(repo, 'stub/GG-1.fail', 'BLOCKED: Jira HTTP 500 — retry\n');
    await click(button('Refresh tasks'));
    await until(() => expect(text()).toContain('HTTP 500'));
    expect(changes()).toEqual(['from the tracker']);
    expect(text()).not.toContain(NOT_READ);
    fs.rmSync(path.join(repo, 'stub/GG-1.fail'));

    await focus(button('Show log'));
    await click(button('Tracker reading'));
    await click([...document.querySelectorAll('[role="menuitem"]')].find((m) => m.textContent === 'Stop reading from Jira'));
    await until(() => expect(actions()).toEqual(['Check it']));
    expect(changes()).toEqual([]);
    expect(text()).toContain(NOT_READ);
    expect(row('Local one')?.textContent).not.toContain('changed');
    expect(document.activeElement).toBe(button('Refresh tasks'));

    await click(button('Allow reading'));
    await until(() => expect(changes()).toEqual(['from the tracker']));
  }, 40_000);

  it('says what it knows about the seh version, above the banners', async () => {
    const newer = `${Number(MIRRORED_SEH_VERSION.split('.')[0]) + 1}.0.0`;
    await open(ALL_ON, () => write(repo, '.seh/VERSION', `${newer}\n`));
    const line = container.querySelector('.tasks-seh-version');
    expect(line?.textContent).toBe(`seh ${newer} is newer than this app knows. What you see may differ from what seh does.`);
    const banner = container.querySelector('.tasks-tracker__banner');
    expect(banner && line && line.compareDocumentPosition(banner) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('says an unknown version in the empty project too', async () => {
    await open(ALL_OFF);
    act(() => root?.unmount());
    fs.rmSync(path.join(repo, 'docs'), { recursive: true });
    write(repo, '.seh/VERSION', 'garbled');
    scope = { kind: 'session', id: `empty${(view += 1)}` };
    root = createRoot(container);
    await act(async () => root?.render(createElement(ToastProvider, null, createElement(Pane))));
    await until(() => expect(text()).toContain('No tasks yet.'));
    expect(container.querySelector('.tasks-seh-version')?.textContent).toBe('The seh version is unknown. What you see may differ from what seh does.');
  });
});

describe('the name, number and file of a row (117)', () => {
  const taskRow = (key: string): HTMLElement => {
    const el = container.querySelector<HTMLElement>(`[data-row="task:${key}"]`);
    if (el === null) throw new Error(`no row of ${key}`);
    return el;
  };
  const number = (key: string): string | null => taskRow(key).querySelector('.chip--outline')?.textContent ?? null;
  const name = (key: string): string | null => taskRow(key).querySelector('.files-row__name')?.textContent ?? null;
  const chips = (key: string): string[] => [...taskRow(key).querySelectorAll('.chip:not(.chip--outline)')].map((c) => c.textContent ?? '');

  it('shows the number before the title as an element of its own, and the path alone as the tooltip', async () => {
    await open(ALL_OFF, () => {
      write(repo, 'docs/features/002-login.feature.md', spec('Login screen', 'Nowe'));
      write(repo, 'docs/prompt/002-login.prompt.md', 'Build it.\n');
      write(repo, 'docs/features/GG-24-pay.feature.md', spec('Payments', 'Nowe'));
      write(repo, 'docs/features/2fa-login.feature.md', spec('Second factor', 'Nowe'));
      write(repo, 'docs/features/003-bare.feature.md', '---\nstatus: Nowe\n---\n');
      write(repo, 'docs/feature-log/004-logged.log.md', '| d |\n');
      write(repo, 'docs/prompt/006-asked.prompt.md', 'Ask.\n');
      write(repo, 'docs/feature-log/006-asked.log.md', '| d |\n');
    });
    const login = taskRow('002-login');
    expect(login.textContent).toBe('002 Login screen');
    expect(login.title).toBe('docs/features/002-login.feature.md');
    expect([number('001-local'), name('001-local'), chips('001-local')]).toEqual(['GG-1', 'Local one', []]);
    expect([number('GG-24-pay'), name('GG-24-pay')]).toEqual(['GG-24', 'Payments']);
    expect([number('2fa-login'), name('2fa-login')]).toEqual([null, 'Second factor']);
    expect([number('003-bare'), name('003-bare')]).toEqual([null, '003-bare']);
    expect([name('004-logged'), taskRow('004-logged').title]).toEqual(['004-logged', 'docs/feature-log/004-logged.log.md']);
    expect([name('006-asked'), taskRow('006-asked').title]).toEqual(['006-asked', 'docs/prompt/006-asked.prompt.md']);

    // The number has no tooltip or focus stop of its own; a click on it selects the task, whose header is unchanged.
    const label = login.querySelector<HTMLElement>('.chip--outline');
    expect(label?.closest('[title]')).toBe(login);
    expect(login.querySelector('[title], [tabindex]')).toBeNull();
    await click(label);
    expect(login.getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector('.tasks-doc__title')?.textContent).toBe('002-login Login screen');
  });

  it('keeps two tasks with one title apart', async () => {
    await open(ALL_OFF, () => {
      for (const key of ['011-twin', '012-twin']) write(repo, `docs/features/${key}.feature.md`, spec('Twin', 'Nowe'));
    });
    expect(taskRow('011-twin').title).not.toBe(taskRow('012-twin').title);
    for (const [key, other] of [['011-twin', '012-twin'], ['012-twin', '011-twin']]) {
      await click(taskRow(key));
      expect([taskRow(key), taskRow(other)].map((r) => r.getAttribute('aria-selected'))).toEqual(['true', 'false']);
      expect(container.querySelector('.tasks-doc__title')?.textContent).toBe(`${key} Twin`);
    }
  });

  it('takes the title from the tracker once it is read, with focus and selection kept', async () => {
    await open(ALL_ON, () => {
      write(repo, 'docs/features/041-kept.feature.md', '---\ntracker: GG-7\n---\n');
      item(repo, 'GG-7', { summary: 'Seventh', status: 'Backlog', prompt: 'Do seven' });
      write(repo, 'stub/GG-7.fail', 'BLOCKED: Jira HTTP 500 — retry\n');
    });
    // A spec that is only a stub is no file, so the row has no tooltip.
    expect([number('041-kept'), name('041-kept'), taskRow('041-kept').hasAttribute('title')]).toEqual(['GG-7', '041-kept', false]);
    await click(taskRow('041-kept'));
    await click(button('Allow reading'));
    await until(() => expect(text()).toContain('HTTP 500'));
    const before = taskRow('041-kept');
    await act(async () => before.focus());
    expect(name('041-kept')).toBe('041-kept');
    fs.rmSync(path.join(repo, 'stub/GG-7.fail'));
    await click(button('Refresh tasks'));
    await until(() => expect(name('041-kept')).toBe('Seventh'));
    // The refresh still reads the project, which the test removes at its end.
    await until(() => expect(button('Refresh tasks')?.getAttribute('aria-busy')).not.toBe('true'));
    expect(number('041-kept')).toBe('GG-7');
    expect(document.activeElement).toBe(before);
    expect(before.getAttribute('aria-selected')).toBe('true');
  });

  it('shows a task opened by key once before its title is read, and as its number after', async () => {
    await open(ALL_ON, () => item(repo, 'GG-7', { summary: 'Seventh', status: 'Backlog' }));
    await click(button('Allow reading'));
    await until(() => expect(button('Allow reading')).toBeUndefined());
    await type('GG-7');
    await press(search(), 'Enter');
    await until(() => expect(name('GG-7')).toBe('Seventh'));
    expect(number('GG-7')).toBe('GG-7');
    expect(taskRow('GG-7').hasAttribute('title')).toBe(false);
    expect(chips('GG-7')).toContain('by key');
    await click(button('Tracker reading'));
    await click([...document.querySelectorAll('[role="menuitem"]')].find((m) => m.textContent === 'Stop reading from Jira'));
    await until(() => expect(name('GG-7')).toBe('GG-7'));
    expect(number('GG-7')).toBeNull();
  });
});

describe('front matter links of a tracker-kept spec (121)', () => {
  const link = (entry: string, within = ''): HTMLAnchorElement | null => container.querySelector(`${within} a.md-entry[data-entry="${entry}"]`);
  const stub = (): Element | null => container.querySelector('.tasks-stub');
  const front = '---\ndepends: [001-local]\n---\n';

  async function openRemote(tracker: string): Promise<void> {
    await open(ALL_ON, () => {
      write(repo, 'docs/features/005-remote.feature.md', '---\ntitle: Remote five\ntracker: GG-5\ndepends: [001-local]\n---\n');
      item(repo, 'GG-5', { status: 'Coding done', spec: tracker });
    });
    await click(row('005-remote'));
  }

  it('shows the stub block before the tracker is allowed, then the tracker text with its links, and keeps the focus on the entry', async () => {
    await openRemote(`${front}Tracker spec of five`);
    await until(() => expect(link('001-local', '.tasks-stub')).not.toBeNull());
    expect(stub()?.textContent).toContain('Local front matter');
    expect(calls(repo)).toEqual([]);

    await act(async () => link('001-local')?.focus());
    await act(async () => {
      await (window as unknown as { seh: { tasks: { trackerAllow(s: ShellScopeDto): Promise<void>; trackerRefresh(s: ShellScopeDto): Promise<void> } } }).seh.tasks.trackerAllow(scope);
      await (window as unknown as { seh: { tasks: { trackerRefresh(s: ShellScopeDto): Promise<void> } } }).seh.tasks.trackerRefresh(scope);
    });
    await until(() => expect(text()).toContain('Tracker spec of five'));
    expect(stub()).toBeNull();
    expect(document.activeElement).toBe(link('001-local'));

    await click(link('001-local'));
    expect(document.activeElement).toBe(row('001-local'));
  });

  it('keeps the stub block above tracker text that does not name its entries', async () => {
    await openRemote('Tracker spec of five');
    await click(button('Allow reading'));
    await until(() => expect(text()).toContain('Tracker spec of five'));
    expect(stub()).not.toBeNull();
    await click(link('001-local', '.tasks-stub'));
    expect(document.activeElement).toBe(row('001-local'));
    expect(button('Back to 005-remote')).toBeDefined();
  });
});
