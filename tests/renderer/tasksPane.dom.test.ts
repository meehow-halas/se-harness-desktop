// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerSehTasksIpc } from '../../src/main/seh/ipc';
import type { IpcHandleTarget } from '../../src/main/ipc';
import { insertedPathText, promptPathTexts } from '../../src/main/sessions/insertedPaths';
import { ProjectsView } from '../../src/renderer/projects/ProjectsView';
import { forgetHeldTasks } from '../../src/renderer/tasks/useSehTasks';
import { memoryStore, trackerService } from '../fixtures/sehTracker';
import { layoutKey, type PaneKind } from '../../src/renderer/shells/sessionLayout';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { IPC, type ProjectDto, type SessionDto, type SessionStartDto, type WorkspaceDto } from '../../src/shared/api';
import { reviewNotesKey } from '../../src/shared/reviewNotes';
import type { SehTaskContextDto, SehTasksChangedEvent, SehTaskSessionDto } from '../../src/shared/sehTasks';
import { config, git, sehRepo, spec, tempDir, write } from '../fixtures/sehProject';
import { sehDirectory } from '../main/sehFixtures';

// 099 in the real ProjectsView, over the real main-process handlers and a real project folder.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const shop = { id: 'p1', name: 'Shop', harnessProfileId: 'h1', directory: '/x' } as unknown as ProjectDto;
const backend = { id: 'w1', projectId: 'p1', name: 'Backend', harnessProfileId: 'h1', directory: null, x: 0, y: 0, width: 784, height: 224, directoryMissing: false } as WorkspaceDto;
const session = { id: 's1', workspaceId: 'w1', harnessProfileId: 'h1', name: 'owner-task', status: 'running', exitCode: null, createdAt: '2026-12-01T00:00:00.000Z', endedAt: null } as SessionDto;

const fresh = { ...session, id: 'new1', name: 'Run 002 Login screen' } as SessionDto;

let dir: string;
let repo: string;
let cwd: string;
let root: Root | null = null;
let container: HTMLDivElement;
let layout: { mode: string; modeOwn: boolean; kind: PaneKind; shellWidthPct: number; shellShown: boolean };
let pasted: string[];
let opened: string[];
let storedNotes: unknown;
// 100: the open session's status, the workspaces of the project, the tasks' sessions, and what the actions did.
let openStatus: SessionDto['status'];
let spaces: WorkspaceDto[];
let taskSessions: SehTaskSessionDto[];
let contextGate: Promise<void>;
let inserted: [string, string, boolean][];
let insertAnswer: () => Promise<boolean>;
let started: SessionStartDto[];
let startAnswer: () => Promise<SessionDto>;
let harnessFocused: number;
let sessionsChanged: () => void;
// 109: what went to the clipboard, and whether writing it fails.
let copied: string[];
let copyFails: boolean;
let trackerKeys: string[];
let contextPatch: (context: SehTaskContextDto) => SehTaskContextDto;

// The keys opened by key earlier (101), for whatever project is read.
function trackerSettings(): ReturnType<typeof memoryStore>['settings'] {
  const { settings } = memoryStore();
  return Object.assign(settings, { keys: () => trackerKeys, removeKey: (_root: string, key: string) => void (trackerKeys = trackerKeys.filter((k) => k !== key)), addKey: (_root: string, key: string) => void (trackerKeys = [...new Set([...trackerKeys, key])]) });
}

function stubSeh(): unknown {
  const listeners = new Set<(event: SehTasksChangedEvent) => void>();
  const main = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const ipc: IpcHandleTarget = { handle: (channel, listener) => void main.set(channel, listener) };
  registerSehTasksIpc(ipc, {
    rootFor: () => cwd,
    sessionsOf: () => taskSessions,
    workspacesOf: (scope) => (scope.kind === 'session' ? [] : spaces.map((w) => ({ id: w.id, name: w.name, directory: cwd }))),
    send: (event) => listeners.forEach((l) => l(event)),
    tracker: trackerService(trackerSettings()).service,
  });
  const call = (channel: string) => async (...args: unknown[]) => main.get(channel)?.(undefined, ...args);
  const handlers: Record<string, Record<string, unknown>> = {
    projects: { list: async () => [shop], listWorkspaces: async () => spaces, archivedList: async () => [], archiveList: async () => [] },
    sessions: {
      list: async (workspaceId: string) => (workspaceId === 'w1' ? [{ ...session, status: openStatus }, ...started.map((_, i) => ({ ...fresh, id: `new${i + 1}` }))] : []),
      hookStatuses: async () => [],
      thumbnails: async () => ({}),
      insertCommand: async (id: string, text: string, wait: boolean) => {
        inserted.push([id, text, wait]);
        return insertAnswer();
      },
      promptPaths: (_id: string, paths: string[]) => promptPathTexts(cwd, paths),
      // The harness works in the project folder (105).
      insertedPathText: (_id: string, paths: string[]) => insertedPathText('claude-code', repo, paths),
      start: async (input: SessionStartDto) => {
        started.push(input);
        return startAnswer();
      },
      onChanged: (listener: () => void) => {
        sessionsChanged = listener;
        return () => undefined;
      },
    },
    clipboard: {
      writeText: async (text: string) => {
        if (copyFails) throw new Error('no clipboard');
        copied.push(text);
      },
    },
    harness: { list: async () => [{ id: 'h1', name: 'Claude', available: true }] },
    status: { summary: async () => ({ workspaces: {}, projects: {}, unread: [] }), setVisibility: async () => undefined },
    costs: { summary: async (id: string) => ({ projectId: id, project: null, workspaces: {}, sessions: {} }) },
    uiState: { get: async (key: string, fallback?: unknown) => (key === 'projects.selected' ? { kind: 'project', id: 'p1' } : key === reviewNotesKey('s1') ? storedNotes : fallback), set: async () => undefined },
    settings: { get: async (key: string, fallback?: unknown) => (key === layoutKey('s1') ? layout : fallback), set: async () => undefined },
    app: { accessibilityEnabled: async () => false, takeOpenRequest: async () => null, startupReport: async () => null },
    shell: { openExternal: async (url: string) => void opened.push(url) },
    worktrees: { list: async () => ({ state: 'no-repo', message: null, entries: [] }) },
    tasks: {
      has: call(IPC.sehTasksHas),
      list: call(IPC.sehTasksList),
      context: (scope: unknown) => contextGate.then(() => call(IPC.sehTasksContext)(scope)).then((context) => contextPatch(context as SehTaskContextDto)),
      readDoc: call(IPC.sehTasksReadDoc),
      trackerRemoveKey: call(IPC.sehTrackerRemoveKey),
      trackerRestoreKey: call(IPC.sehTrackerRestoreKey),
      watch: call(IPC.sehTasksWatch),
      unwatch: call(IPC.sehTasksUnwatch),
      onChanged: (listener: (event: SehTasksChangedEvent) => void) => {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    },
  };
  return new Proxy({}, {
    get(_t, ns: string) {
      return new Proxy({}, {
        get(_u, method: string) {
          const own = handlers[ns]?.[method];
          if (own) return own;
          if (method.startsWith('on')) return () => () => undefined;
          return async () => undefined;
        },
      });
    },
  });
}

// The harness terminal is a fake that records what is pasted into it.
vi.mock('../../src/renderer/terminal/TerminalView', async (importOriginal) => {
  const react = await import('react');
  return {
    ...(await importOriginal<object>()),
    TerminalView: react.forwardRef((_props: unknown, ref) => {
      react.useImperativeHandle(ref, () => ({ focus: () => (harnessFocused += 1), paste: (text: string) => pasted.push(text) }));
      return react.createElement('div');
    }),
  };
});

class NoopObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): [] {
    return [];
  }
}

beforeEach(() => {
  dir = tempDir();
  repo = sehRepo(dir);
  cwd = path.join(repo, 'frontend');
  layout = { mode: 'split', modeOwn: true, kind: 'shell', shellWidthPct: 50, shellShown: false };
  pasted = [];
  opened = [];
  storedNotes = undefined;
  openStatus = 'running';
  spaces = [backend];
  taskSessions = [];
  forgetHeldTasks();
  contextGate = Promise.resolve();
  inserted = [];
  insertAnswer = async () => true;
  started = [];
  startAnswer = async () => fresh;
  harnessFocused = 0;
  copied = [];
  copyFails = false;
  trackerKeys = [];
  contextPatch = (context) => context;
  vi.stubGlobal('IntersectionObserver', NoopObserver);
  vi.stubGlobal('ResizeObserver', NoopObserver);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false }));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1200, height: 600, top: 0, left: 0, right: 1200, bottom: 600, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
  (window as unknown as { seh: unknown }).seh = stubSeh();
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (window as unknown as { seh?: unknown }).seh;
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

async function press(target: EventTarget, init: KeyboardEventInit): Promise<void> {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
  });
  await settle();
}

async function click(el: Element | null | undefined): Promise<void> {
  if (!el) throw new Error('nothing to click');
  await act(async () => (el as HTMLElement).click());
  await settle();
}

// jsdom reports no platform as a Mac: the Linux chord.
const chord = (): Promise<void> => press(window, { code: 'KeyX', ctrlKey: true, shiftKey: true });

async function openApp(): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(ToastProvider, null, createElement(ProjectsView)));
  });
  await settle();
}

async function openSession(): Promise<void> {
  await openApp();
  await click(container.querySelector('button[aria-label="Search"]'));
  const field = container.querySelector<HTMLInputElement>('input[role="combobox"]');
  if (!field) throw new Error('no palette');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, 'owner-task');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle();
  await press(field, { key: 'Enter' });
}

const tabs = (): string[] => [...container.querySelectorAll('.side-pane [role="tablist"] [role="tab"]')].filter((t) => !t.closest('.tasks-doc')).map((t) => t.textContent?.trim() ?? '');
const selectedTab = (): string | undefined => container.querySelector('.side-pane__bar [role="tab"][aria-selected="true"]')?.textContent?.trim();
const rows = (): string[] => [...container.querySelectorAll('.tasks-list [role="treeitem"]')].map((r) => r.textContent ?? '');
// By task key, or by text the row shows.
const row = (text: string): HTMLElement | undefined => [...container.querySelectorAll<HTMLElement>('.tasks-list [role="treeitem"]')].find((r) => r.dataset.row === `task:${text}` || r.textContent?.includes(text));
const button = (text: string): HTMLButtonElement | undefined => [...container.querySelectorAll('button')].find((b) => b.textContent === text);

describe('the Tasks tab (099)', () => {
  it('opens by its chord as the last tab, lists the project of a subdirectory and hides again', async () => {
    await openSession();
    await chord();
    await until(() => expect(rows().length).toBeGreaterThan(0));
    expect(tabs().at(-1)).toBe('Tasks');
    expect(selectedTab()).toBe('Tasks');
    expect(rows()).toEqual(['Nowe1', '002 Login screen', 'W toku1', '010 Search box', 'Zrobione1', 'Archived1']);
    await until(() => expect(document.activeElement?.closest('.tasks-list')).not.toBeNull());
    await chord();
    expect(container.querySelector('.side-pane')).toBeNull();
  });

  it('shows a task, says why insert is off without a prompt file, and inserts the path as "Insert path into session" does, without Enter', async () => {
    await openSession();
    await chord();
    await until(() => expect(row('010-search')).toBeDefined());
    expect(container.textContent).toContain('Select a task to see its documents');
    await click(row('010-search'));
    await until(() => expect(container.querySelector('.files-preview')?.textContent).toContain('Body of Search box'));
    expect(button('Insert prompt')?.getAttribute('aria-disabled')).toBe('true');
    expect(container.textContent).toContain('No prompt file');
    await click(row('002-login'));
    await click(button('Insert prompt'));
    await vi.waitFor(() => expect(pasted).toEqual(['@docs/prompt/002-login.prompt.md ']));
    expect(pasted[0].endsWith(' ')).toBe(true);
  });

  it('names the file of an archived task and of a task in its own worktree in the row tooltip (117)', async () => {
    const tree = path.join(repo, '.git', 'seh-worktrees', '010-search');
    git(repo, 'worktree', 'add', '-q', '-b', '010-search', tree);
    await openSession();
    await chord();
    await until(() => expect(row('010-search')?.title).toBe(path.join(tree, 'docs/features/010-search.feature.md')));
    // The session is in `frontend/`, so the project's files are outside the view's directory.
    await click(row('Archived'));
    expect(row('000-old')?.title).toBe(path.join(repo, 'docs/archive/features/000-old.feature.md'));
    // The tab remembers its groups between tests.
    await click(row('Archived'));
  });

  it('works by keyboard: headers open and close, Enter on a task inserts', async () => {
    await openSession();
    await chord();
    await until(() => expect(document.activeElement?.closest('.tasks-list')).not.toBeNull());
    await press(document.activeElement as Element, { key: 'End' });
    expect(document.activeElement?.textContent).toBe('Archived1');
    await press(document.activeElement as Element, { key: 'Enter' });
    expect(document.activeElement?.nextElementSibling?.getAttribute('data-row')).toBe('task:000-old');
    await press(document.activeElement as Element, { key: 'Home' });
    await press(document.activeElement as Element, { key: 'ArrowDown' });
    await press(document.activeElement as Element, { key: 'Enter' });
    expect(pasted).toHaveLength(1);
  });

  it('follows the disk: a changed status moves the task, and a removed config gives the Terminal with a message', async () => {
    await openSession();
    await chord();
    await until(() => expect(row('010-search')).toBeDefined());
    await click(row('010-search'));
    act(() => row('010-search')?.focus());
    write(repo, 'docs/features/010-search.feature.md', spec('Search box', 'Nowe'));
    await until(() => expect(rows()[0]).toBe('Nowe2'));
    await until(() => expect(document.activeElement).toBe(row('010-search')));
    expect(row('010-search')?.getAttribute('aria-selected')).toBe('true');
    // Specs alone keep the tab (109): they go too.
    fs.rmSync(path.join(repo, 'harness.config.json'));
    fs.rmSync(path.join(repo, 'docs/features'), { recursive: true });
    await until(() => expect(selectedTab()).toBe('Terminal'));
    expect(tabs()).not.toContain('Tasks');
    expect(document.body.textContent).toContain('No harness.config.json or spec in docs/features here, so there are no tasks.');
  });

  it('outside a seh directory shows a stored Tasks layout as Terminal silently, and the chord only says why', async () => {
    cwd = dir;
    layout = { ...layout, kind: 'tasks', shellShown: true };
    await openSession();
    await until(() => expect(selectedTab()).toBe('Terminal'));
    expect(tabs()).not.toContain('Tasks');
    expect(document.body.textContent).not.toContain('No harness.config.json or spec');
    await chord();
    await until(() => expect(document.body.textContent).toContain('No harness.config.json or spec in docs/features here, so there are no tasks.'));
    expect(selectedTab()).toBe('Terminal');
  });

  it('adds the tab when the config appears, and lists "Browse tasks" in the palette only then', async () => {
    cwd = path.join(dir, 'later');
    fs.mkdirSync(cwd);
    layout = { ...layout, shellShown: true };
    await openSession();
    const palette = async (): Promise<string[]> => {
      await click(container.querySelector('button[aria-label="Search"]'));
      const found = [...container.querySelectorAll('.palette [role="group"][aria-label="This session"] .palette__name')].map((n) => n.textContent ?? '');
      await press(container.querySelector('input[role="combobox"]') as Element, { key: 'Escape' });
      return found;
    };
    expect(await palette()).not.toContain('Browse tasks');
    write(cwd, 'harness.config.json', config());
    await until(() => expect(tabs()).toContain('Tasks'));
    const listed = await palette();
    expect(listed.indexOf('Browse tasks')).toBe(listed.indexOf('Browse artifacts') + 1);
  });

  it('on the canvas, the chord opens the selected project pane in a seh project', async () => {
    await openApp();
    await chord();
    await until(() => expect(rows().length).toBeGreaterThan(0));
    expect(selectedTab()).toBe('Tasks');
    expect(button('Insert prompt')).toBeUndefined();
    await until(() => expect(document.activeElement?.closest('.tasks-list')).not.toBeNull());
    await chord();
    expect(container.querySelector('.tasks-panel')).toBeNull();
  });

  it('says why Enter inserts nothing on a task without a prompt file', async () => {
    await openSession();
    await chord();
    await until(() => expect(row('010-search')).toBeDefined());
    await click(row('010-search'));
    await press(row('010-search') as Element, { key: 'Enter' });
    expect(pasted).toEqual([]);
    expect([...document.body.querySelectorAll('.toast, [role="status"], [role="alert"]')].map((n) => n.textContent).join(' ')).toContain('No prompt file');
  });

  it('on the canvas outside a seh project, the chord only says why', async () => {
    cwd = dir;
    await openApp();
    await chord();
    await until(() => expect(document.body.textContent).toContain('No harness.config.json or spec in docs/features here, so there are no tasks.'));
    expect(container.querySelector('.side-pane')).toBeNull();
    expect(container.querySelector('.tasks-panel')).toBeNull();
  });

  it('runs "Browse tasks" from the palette, and inserts from the row menu', async () => {
    await openSession();
    await click(container.querySelector('button[aria-label="Search"]'));
    await until(() => expect([...container.querySelectorAll('.palette__name')].map((n) => n.textContent)).toContain('Browse tasks'));
    await click([...container.querySelectorAll('.palette__name')].find((n) => n.textContent === 'Browse tasks')?.closest('[role="option"]'));
    await until(() => expect(row('002-login')).toBeDefined());
    expect(selectedTab()).toBe('Tasks');
    await click(row('002-login'));
    await press(row('002-login') as Element, { key: 'F10', shiftKey: true });
    const item = [...document.body.querySelectorAll('[role="menuitem"]')].find((m) => m.textContent?.includes('Insert prompt'));
    await click(item);
    await vi.waitFor(() => expect(pasted).toEqual(['@docs/prompt/002-login.prompt.md ']));
  });

  it('shows the tracker link and what is kept there', async () => {
    write(repo, 'harness.config.json', config({ tracker: { kind: 'jira', url: 'https://acme.atlassian.net/', write: { spec: true } } }));
    write(repo, 'docs/features/040-bound.feature.md', '---\ntitle: Bound\nstatus: Nowe\ntracker: ABC-7\n---\n');
    await openSession();
    await chord();
    await until(() => expect(row('040-bound')).toBeDefined());
    await click(row('040-bound'));
    await until(() => expect(container.textContent).toContain('The spec is kept in Jira'));
    await click(button('Open ABC-7'));
    expect(opened).toEqual(['https://acme.atlassian.net/browse/ABC-7']);
  });

  it('has its own states for no tasks and for a config that cannot be read', async () => {
    fs.rmSync(path.join(repo, 'docs'), { recursive: true });
    await openSession();
    await chord();
    await until(() => expect(container.textContent).toContain('No tasks yet. Specs in docs/features appear here.'));
    write(repo, 'harness.config.json', '{ nope');
    await until(() => expect(container.textContent).toContain("Can't read harness.config.json."));
    expect(button('Retry')).toBeDefined();
  });

  it('jumps to the document of a review note once: coming back to it leaves focus in the list', async () => {
    const absolutePath = path.join(repo, 'docs/prompt/002-login.prompt.md');
    storedNotes = [{ id: 'n1', text: 'check', refs: [{ path: 'docs/prompt/002-login.prompt.md', absolutePath, startLine: 1, endLine: 1, side: 'new', quote: [{ type: 'context', text: '# Prompt' }], codeChanged: false, kind: 'lines' }] }];
    await openSession();
    await chord();
    await until(() => expect(row('010-search')).toBeDefined());
    await click(container.querySelector('.review-bar__line button'));
    await click(container.querySelector('.review-bar__ref-button'));
    await until(() => expect(document.activeElement?.closest('.files-preview__content')).not.toBeNull());
    expect(container.querySelector('.files-preview')?.textContent).toContain('Implement login.');
    for (const key of ['010-search', '002-login']) {
      act(() => row(key)?.focus());
      await click(row(key));
    }
    await until(() => expect(container.querySelector('.files-preview')?.textContent).toContain('Implement login.'));
    await settle();
    expect(document.activeElement).toBe(row('002-login'));
  });
});

describe('the task actions (100)', () => {
  const labels = (): string[] => [...container.querySelectorAll('.tasks-actions__row button')].map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '');
  const lines = (): string[] => [...container.querySelectorAll('.tasks-actions__reason, .tasks-actions__none')].map((l) => l.textContent ?? '');
  const more = (action: string): HTMLButtonElement | null => container.querySelector(`button[aria-label="More ${action} options"]`);
  const off = (el: Element | null | undefined): boolean => el?.getAttribute('aria-disabled') === 'true';
  const items = (): HTMLElement[] => [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  const item = (text: string): HTMLElement | undefined => items().find((m) => m.textContent?.includes(text));
  const announced = (): string => [...document.body.querySelectorAll('[aria-live]')].map((n) => n.textContent).join(' ');
  const toasts = (): string[] => [...document.body.querySelectorAll('.toast__text')].map((n) => n.textContent ?? '');
  const UX = '\n## UX/UI decisions\n\n- One.\n';

  async function choose(key: string): Promise<void> {
    await until(() => expect(row(key)).toBeDefined());
    await click(row(key));
    await until(() => expect(container.querySelector('.tasks-doc__title, .tasks-doc')).not.toBeNull());
  }
  async function inSession(key: string): Promise<void> {
    await openSession();
    await chord();
    await choose(key);
  }
  async function inProject(key: string): Promise<void> {
    await openApp();
    await chord();
    await choose(key);
    await until(() => expect(off(container.querySelector('.split-button__main'))).toBe(false));
  }

  it('gives each status its actions, from the project status strings', async () => {
    write(repo, 'docs/features/020-coded.feature.md', spec('Coded', 'Gotowe kodowo'));
    write(repo, 'docs/features/021-review.feature.md', spec('Reviewed', 'W przeglądzie'));
    write(repo, 'docs/features/022-odd.feature.md', spec('Odd', 'Parked'));
    write(repo, 'docs/features/023-bare.feature.md', '---\ntitle: Bare\n---\n\nText\n');
    write(repo, 'docs/prompt/024-lone.prompt.md', 'Only a prompt.');
    await inSession('002-login');
    const open = ['Run it', 'More Run it options', 'Do it', 'More Do it options', 'Insert prompt'];
    const check = ['Check it', 'More Check it options', 'Insert prompt'];
    const plan = ['Plan it', 'More Plan it options'];
    const seen: Record<string, [string[], string[]]> = {};
    for (const key of ['002-login', '010-search', '020-coded', '021-review', '022-odd', '023-bare', '024-lone']) {
      await choose(key);
      seen[key] = [labels(), lines()];
    }
    expect(seen).toEqual({
      '002-login': [open, []],
      '010-search': [['Resume', 'More Resume options', 'Insert prompt'], [LINE, 'Insert prompt: No prompt file']],
      '020-coded': [check, ['Insert prompt: No prompt file']],
      '021-review': [check, ['Insert prompt: No prompt file']],
      '022-odd': [['Insert prompt'], ['No actions: unknown status "Parked"', 'No prompt file']],
      '023-bare': [['Insert prompt'], ['No actions: no status', 'No prompt file']],
      '024-lone': [plan, []],
    });
    await click(row('Zrobione'));
    await choose('001-setup');
    expect([labels(), lines()]).toEqual([['Insert prompt'], ['No prompt file']]);
  }, 30_000);

  const LINE = 'This task is in progress. Resume it only if nobody is working on it.';
  const login = (status: string): void => write(repo, 'docs/features/002-login.feature.md', spec('Login screen', status));
  const described = (of: Element | null | undefined): string[] =>
    (of?.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent ?? '');

  it('offers one secondary Resume for a task in progress, which inserts what Run it does (130)', async () => {
    write(repo, 'harness.config.json', JSON.stringify({ seh: { generatedPrefix: 'x-' }, ...JSON.parse(config()) }));
    write(repo, 'docs/feature-log/002-login.log.md', '| date | agent | action | note |\n|---|---|---|---|\n| 2026-12-01 | implementer | implemented | built |\n| 2026-12-02 | architect | spec change | spec change: wider |\n');
    login('W toku');
    taskSessions = [{ taskKey: '002-login', id: 's1', name: 'owner-task', workspaceId: 'w1', workspaceName: 'Backend', projectId: 'p1' }];
    await inSession('002-login');
    expect(labels()).toEqual(['Resume', 'More Resume options', 'Insert prompt', 'Sessions: 1']);
    expect(lines()).toEqual([LINE, 'Changed after it was built. Build the change before you check the task.']);
    expect(off(button('Resume'))).toBe(false);
    expect(container.textContent).toContain('Changes to build');
    expect(button('Show log')).toBeDefined();
    expect(button('Resume')?.closest('.split-button')?.innerHTML).not.toContain('primary');
    expect(described(button('Resume'))).toEqual(lines());
    expect(described(more('Resume'))).toEqual(lines());
    await click(button('Resume'));
    for (const text of ['Resume with critical questions', 'Resume autonomously']) {
      await click(more('Resume'));
      expect(items().map((m) => m.textContent)).toEqual(['Resume with critical questions', 'Resume autonomously']);
      await click(item(text));
    }
    expect(inserted).toEqual([
      ['s1', '/x-runit 002-login', false],
      ['s1', '/x-runit 002-login\nMode: critical', false],
      ['s1', '/x-runit 002-login\nMode: autonomous', false],
    ]);
  }, 30_000);

  it('follows a task into progress under the focus and an open menu (130)', async () => {
    await inSession('002-login');
    const run = button('Run it');
    const chevron = more('Run it') as HTMLButtonElement;
    expect(run?.closest('.split-button')?.innerHTML).toContain('primary');
    await click(chevron);
    login('W toku');
    await until(() => expect(items().map((m) => m.textContent)).toEqual(['Resume with critical questions', 'Resume autonomously']));
    expect([button('Resume') === run, more('Resume') === chevron]).toEqual([true, true]);
    await press(document.activeElement as Element, { key: 'Escape' });
    login('Nowe');
    await until(() => expect(button('Do it')).toBeDefined());
    act(() => more('Do it')?.focus());
    await click(more('Do it'));
    login('W toku');
    await until(() => expect(document.activeElement).toBe(button('Resume')));
    expect(items()).toEqual([]);
    login('Gotowe kodowo');
    await until(() => expect(document.activeElement).toBe(button('Check it')));
    expect(lines()).not.toContain(LINE);
  }, 30_000);

  it('closes the workspace picker of Do it, and keeps that of Run it (130)', async () => {
    spaces = [backend, { ...backend, id: 'w2', name: 'Frontend' }];
    await inProject('002-login');
    await click(button('Run it'));
    login('W toku');
    await until(() => expect(button('Resume')).toBeDefined());
    expect(items().map((m) => m.textContent)).toEqual(['Backend', 'Frontend']);
    await press(document.activeElement as Element, { key: 'Escape' });
    login('Nowe');
    await until(() => expect(button('Do it')).toBeDefined());
    act(() => button('Do it')?.focus());
    await click(button('Do it'));
    login('W toku');
    await until(() => expect(document.activeElement).toBe(button('Resume')));
    expect(items()).toEqual([]);
    expect(started).toEqual([]);
  }, 30_000);

  it('disables by dependency, design and prompt, one reason per action, and a disabled button only explains itself', async () => {
    write(repo, 'docs/features/030-ui.feature.md', spec('Needs design', 'Nowe', 'ui: true\n'));
    write(repo, 'docs/features/031-designed.feature.md', spec('Designed', 'Nowe', 'ui: true\n') + UX);
    write(repo, 'docs/features/032-blocked.feature.md', spec('Blocked', 'Nowe', 'ui: true\ndepends: [010-search, 001-setup, 002-login]\n'));
    for (const key of ['030-ui', '031-designed', '032-blocked']) write(repo, `docs/prompt/${key}.prompt.md`, 'Build it.\n');
    // A changed built task offers "Do it" also without a prompt file.
    write(repo, 'docs/features/033-lost.feature.md', spec('Lost prompt', 'Gotowe kodowo'));
    write(repo, 'docs/feature-log/033-lost.log.md', '| date | agent | action | note |\n|---|---|---|---|\n| 2026-12-02 | architect | spec change | spec change: wider |\n');
    write(repo, 'harness.config.json', config({ designer: { enabled: true } }));
    await inSession('030-ui');
    expect(lines()).toEqual(['Do it: Needs design first']);
    expect([off(button('Run it')), off(button('Do it')), off(more('Do it'))]).toEqual([false, true, true]);
    await choose('031-designed');
    expect(lines()).toEqual([]);
    await choose('033-lost');
    expect(lines()).toEqual(['Changed after it was built. Build the change before you check the task.', 'Do it, Insert prompt: No prompt file']);
    await choose('032-blocked');
    expect(lines()).toEqual(['Run it, Do it: Needs 010-search, 002-login to be done']);
    const run = button('Run it');
    expect(run?.disabled).toBe(false);
    expect(document.getElementById(run?.getAttribute('aria-describedby') ?? '')?.textContent).toContain('Needs 010-search');
    await click(run);
    await click(more('Run it'));
    expect(items()).toEqual([]);
    expect(inserted).toEqual([]);
  }, 30_000);

  it('inserts into the open session with the project prefix and the chosen mode, focuses the harness and says so', async () => {
    write(repo, 'harness.config.json', JSON.stringify({ seh: { generatedPrefix: 'x-' }, ...JSON.parse(config()) }));
    layout = { ...layout, mode: 'replace' };
    await inSession('002-login');
    const before = harnessFocused;
    await click(button('Do it'));
    await until(() => expect(announced()).toContain('Command inserted. Press Enter to run it.'));
    expect(harnessFocused).toBeGreaterThan(before);
    // Replace mode: the pane covered the harness.
    expect(container.querySelector('.tasks-panel')).toBeNull();
    await chord();
    await choose('002-login');
    await click(more('Run it'));
    await click(item('with critical questions'));
    await chord();
    await choose('002-login');
    await click(more('Run it'));
    expect(item('Run it autonomously')?.className).toContain('danger');
    expect(document.body.querySelector('[role="separator"]')).not.toBeNull();
    await click(item('autonomously'));
    expect(inserted).toEqual([
      ['s1', '/x-doit 002-login', false],
      ['s1', '/x-runit 002-login\nMode: critical', false],
      ['s1', '/x-runit 002-login\nMode: autonomous', false],
    ]);
    expect(started).toEqual([]);
  }, 30_000);

  it('opens the menu with Down and gives focus back to the chevron on Escape', async () => {
    await inSession('002-login');
    const chevron = more('Run it') as HTMLButtonElement;
    act(() => chevron.focus());
    await press(chevron, { key: 'ArrowDown' });
    expect(items().map((m) => m.textContent)).toEqual(['Run it with critical questions', 'Run it autonomously']);
    await press(document.activeElement as Element, { key: 'Escape' });
    expect(items()).toEqual([]);
    await until(() => expect(document.activeElement).toBe(more('Run it')));
    expect(inserted).toEqual([]);
  });

  it('keeps a message with the whole command when the harness takes no paste, beside later messages', async () => {
    insertAnswer = async () => false;
    await inSession('002-login');
    await click(more('Run it'));
    await click(item('with critical questions'));
    const text = 'The command was not inserted, the harness does not accept pasted text yet: /runit 002-login, Mode: critical';
    await until(() => expect(toasts()).toEqual([text]));
    await choose('010-search');
    await press(row('010-search') as Element, { key: 'Enter' });
    expect(toasts()).toContain('No prompt file');
    expect(toasts()).toContain(text);
  });

  it('is off in an ended session, where "Insert prompt" stays as it was', async () => {
    openStatus = 'exited';
    await inSession('002-login');
    await until(() => expect(lines()).toEqual(['Run it, Do it: Session has ended']));
  });

  it('starts one new session from the project view, also on a double click, and inserts when it is ready', async () => {
    taskSessions = [{ taskKey: '002-login', id: 's1', name: 'owner-task', workspaceId: 'w1', workspaceName: 'Backend', projectId: 'p1' }];
    let ready: (value: boolean) => void = () => undefined;
    insertAnswer = () => new Promise((resolve) => (ready = resolve));
    let start: () => void = () => undefined;
    startAnswer = () => new Promise((resolve) => (start = () => resolve(fresh)));
    await inProject('002-login');
    expect(labels()).toEqual(['Run it', 'More Run it options', 'Do it', 'More Do it options', 'Sessions: 1']);
    const main = button('Run it');
    await act(async () => {
      main?.click();
      main?.click();
    });
    await settle();
    expect(started).toHaveLength(1);
    expect(started[0]).toMatchObject({ workspaceId: 'w1', harnessProfileId: 'h1', task: { skill: 'runit', key: '002-login' } });
    expect(started[0].name ?? null).toBeNull();
    expect(lines()).toEqual(['Starting a session…']);
    expect(off(button('Do it'))).toBe(true);
    await act(async () => start());
    await until(() => expect(inserted).toEqual([['new1', '/runit 002-login', true]]));
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => ready(true));
    await until(() => expect(announced()).toContain('Command inserted. Press Enter to run it.'));
    expect(harnessFocused).toBeGreaterThan(0);
  }, 30_000);

  it('does not take focus back when the user has left the new session, and names a command that never went in', async () => {
    let ready: (value: boolean) => void = () => undefined;
    insertAnswer = () => new Promise((resolve) => (ready = resolve));
    await inProject('002-login');
    await click(more('Do it'));
    await click(item('autonomously'));
    await until(() => expect(inserted).toHaveLength(1));
    // To another session.
    await click(container.querySelector('button[aria-label="Search"]'));
    const field = container.querySelector<HTMLInputElement>('input[role="combobox"]') as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, 'owner-task');
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await settle();
    await press(field, { key: 'Enter' });
    await settle();
    const before = harnessFocused;
    await act(async () => ready(false));
    await until(() => expect(toasts()).toEqual(['The harness did not become ready. Not inserted: /doit 002-login, Mode: autonomous']));
    expect(harnessFocused).toBe(before);
  }, 30_000);

  it('shows why a session could not start, and inserts nothing', async () => {
    startAnswer = async () => Promise.reject(new Error('Too many sessions'));
    await inProject('002-login');
    await click(button('Run it'));
    await until(() => expect(toasts().join()).toContain('Too many sessions'));
    expect(inserted).toEqual([]);
    expect(off(button('Run it'))).toBe(false);
  });

  it('can start the task again after a failed start', async () => {
    startAnswer = async () => Promise.reject(new Error('Too many sessions'));
    await inProject('002-login');
    await click(button('Run it'));
    await until(() => expect(off(button('Run it'))).toBe(false));
    startAnswer = async () => fresh;
    await click(button('Run it'));
    await until(() => expect(inserted).toEqual([['new1', '/runit 002-login', true]]));
    expect(started).toHaveLength(2);
  });

  it('says why a task cannot start in a workspace whose directory is missing, and starts nothing', async () => {
    spaces = [{ ...backend, directoryMissing: true }];
    await inProject('002-login');
    await click(button('Run it'));
    await until(() => expect(toasts().join()).toContain('Could not start the session. Directory not found.'));
    expect(started).toEqual([]);
    expect(inserted).toEqual([]);
  });

  it('asks for the workspace when there are several; Escape starts nothing and returns to the button used', async () => {
    spaces = [backend, { ...backend, id: 'w2', name: 'Frontend' }];
    await inProject('002-login');
    act(() => button('Run it')?.focus());
    await click(button('Run it'));
    expect(document.body.textContent).toContain('New session in');
    expect(items().map((m) => m.textContent)).toEqual(['Backend', 'Frontend']);
    await press(document.activeElement as Element, { key: 'Escape' });
    await until(() => expect(document.activeElement).toBe(button('Run it')));
    act(() => more('Run it')?.focus());
    await click(more('Run it'));
    await click(item('with critical questions'));
    await until(() => expect(items().map((m) => m.textContent)).toEqual(['Backend', 'Frontend']));
    await press(document.activeElement as Element, { key: 'Escape' });
    await until(() => expect(document.activeElement).toBe(more('Run it')));
    expect(started).toEqual([]);
    await click(more('Run it'));
    await click(item('with critical questions'));
    await until(() => expect(item('Frontend')).toBeDefined());
    await click(item('Frontend'));
    await until(() => expect(inserted).toEqual([['new1', '/runit 002-login\nMode: critical', true]]));
    expect(started[0].workspaceId).toBe('w2');
  }, 30_000);

  it('says when no workspace belongs to the project', async () => {
    spaces = [];
    await openApp();
    await chord();
    await choose('002-login');
    await until(() => expect(lines()).toEqual(['No workspace belongs to this seh project']));
    expect(off(button('Run it'))).toBe(true);
  });

  it('says that the workspaces are being read, and that they could not be', async () => {
    let fail: () => void = () => undefined;
    contextGate = new Promise((_, reject) => (fail = () => reject(new Error('gone'))));
    await openApp();
    await chord();
    await choose('002-login');
    expect(lines()).toEqual(['Reading the workspaces…']);
    expect(off(button('Run it'))).toBe(true);
    const reason = (): string | null | undefined => document.getElementById(button('Run it')?.getAttribute('aria-describedby') ?? '')?.textContent;
    expect(reason()).toBe('Reading the workspaces…');
    await act(async () => fail());
    await until(() => expect(lines()).toEqual(["Can't read the workspaces of this seh project"]));
    expect(reason()).toBe("Can't read the workspaces of this seh project");
    contextGate = Promise.resolve();
    await act(async () => sessionsChanged());
    await until(() => expect(off(button('Run it'))).toBe(false));
    expect(lines()).toEqual([]);
  });

  it('counts the sessions of a task live, and goes to them', async () => {
    await inSession('002-login');
    expect(labels().some((l) => l.startsWith('Sessions'))).toBe(false);
    const one: SehTaskSessionDto = { taskKey: '002-login', id: 's1', name: 'owner-task', workspaceId: 'w1', workspaceName: 'Backend', projectId: 'p1' };
    taskSessions = [one];
    await act(async () => sessionsChanged());
    await until(() => expect(button('Sessions: 1')).toBeDefined());
    expect(row('002-login')?.textContent).toContain('Sessions: 1');
    expect(row('002-login')?.querySelector('button')).toBeNull();
    expect(row('010-search')?.textContent).not.toContain('Sessions');
    const before = harnessFocused;
    await click(button('Sessions: 1'));
    expect(harnessFocused).toBeGreaterThan(before);
    started = [{} as SessionStartDto];
    taskSessions = [one, { ...one, id: 'new1', name: 'Check 002 Login screen' }];
    await act(async () => sessionsChanged());
    await until(() => expect(button('Sessions: 2')).toBeDefined());
    await click(button('Sessions: 2'));
    expect(items().map((m) => m.textContent)).toEqual(['owner-taskBackend · current', 'Check 002 Login screenBackend']);
    await click(item('Check 002'));
    await until(() => expect(container.textContent).toContain('Run 002 Login screen'));
  }, 30_000);
});

describe('tasks without seh (109)', () => {
  const lines = (): string[] => [...container.querySelectorAll('.tasks-actions__reason, .tasks-actions__none')].map((l) => l.textContent ?? '');
  const off = (el: Element | null | undefined): boolean => el?.getAttribute('aria-disabled') === 'true';
  const info = (): string | null => container.querySelector('.tasks-plain p')?.textContent ?? null;
  const warning = (): string | null => container.querySelector('.tasks-actions__warning')?.textContent ?? null;
  const toasts = (): string[] => [...document.body.querySelectorAll('.toast__text')].map((n) => n.textContent ?? '');
  const inBody = (text: string): HTMLButtonElement | undefined => [...document.body.querySelectorAll('button')].find((b) => b.textContent === text);
  const items = (): HTMLElement[] => [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  const announced = (): string => [...document.body.querySelectorAll('[aria-live]')].map((n) => n.textContent).join(' ');
  const noSeh = (): void => fs.rmSync(path.join(repo, '.seh'), { recursive: true });
  const linked: SehTaskSessionDto = { taskKey: '010-search', id: 's9', name: 'Do 010 Search box', workspaceId: 'w1', workspaceName: 'Backend', projectId: 'p1' };

  async function choose(key: string): Promise<void> {
    await until(() => expect(row(key)).toBeDefined());
    await click(row(key));
  }
  async function inSession(key: string): Promise<void> {
    await openSession();
    await chord();
    await choose(key);
  }

  it('shows the line of each case, copies the install command only, and switches without a refresh', async () => {
    noSeh();
    await inSession('002-login');
    expect(info()).toBe('seh is set up here but not installed: actions insert a plain prompt.');
    await click(button('Copy install command'));
    expect(copied).toEqual(['npx se-harness install']);
    await until(() => expect(toasts()).toContain('Install command copied. Run it in the project folder.'));
    copyFails = true;
    await click(button('Copy install command'));
    await until(() => expect(toasts()).toContain('Could not copy the command npx se-harness install.'));
    act(() => button('Copy install command')?.focus());
    write(repo, '.seh/VERSION', '4.0.0\n');
    await until(() => expect(info()).toBeNull());
    await until(() => expect(document.activeElement).toBe(row('002-login')));
    expect(row('002-login')?.getAttribute('aria-selected')).toBe('true');
    fs.rmSync(path.join(repo, 'harness.config.json'));
    await until(() => expect(info()).toBe('seh is installed but not set up: actions insert a plain prompt. To set it up, run the seh setup skill in a harness.'));
    write(repo, '.seh/PREFIX', 'z-\n');
    await until(() => expect(info()).toContain('run /z-setit in a harness.'));
    expect(button('Copy install command')).toBeUndefined();
    noSeh();
    await until(() => expect(info()).toBe('No seh in this project: actions insert a plain prompt.'));
    expect(tabs()).toContain('Tasks');
  }, 30_000);

  it('inserts a plain prompt with paths from the session directory, and offers to copy one that did not go in', async () => {
    noSeh();
    await inSession('002-login');
    await click(button('Do it'));
    await until(() => expect(announced()).toContain('Prompt inserted. Press Enter to send it.'));
    const [, text] = inserted[0];
    // The session works in `frontend/`, so the project's files are outside it.
    expect(text.split('\n').slice(0, 2)).toEqual(['Implement task 002-login.', `Spec: ${repo}/docs/features/002-login.feature.md. Follow ${repo}/docs/prompt/002-login.prompt.md.`]);
    expect(text).toContain(`${repo}/docs/feature-log/002-login.log.md`);
    insertAnswer = async () => false;
    await click(button('Do it'));
    await until(() => expect(toasts()).toContain('The prompt for 002-login was not inserted, the harness does not accept pasted text yet.'));
    copyFails = true;
    await click(inBody('Copy prompt'));
    await until(() => expect(toasts()).toContain('Could not copy the prompt for 002-login.'));
    copyFails = false;
    await click(inBody('Copy prompt'));
    await until(() => expect(toasts()).toContain('Prompt copied'));
    expect(copied).toEqual([text]);
  }, 30_000);

  it('gives the reason for what the tracker keeps, with no tracker controls', async () => {
    write(repo, 'harness.config.json', config({ tracker: { kind: 'jira', url: 'https://acme.example', write: { spec: false, prompt: true, log: false, status: false } } }));
    write(repo, 'docs/features/040-bound.feature.md', spec('Bound', 'Nowe', 'tracker: ABC-4\n'));
    write(repo, 'docs/features/041-kept.feature.md', spec('Kept', 'Nowe', 'tracker: ABC-5\n'));
    noSeh();
    await inSession('040-bound');
    expect(off(button('Insert prompt'))).toBe(true);
    expect(lines()).toEqual(['Insert prompt: Prompt is kept in Jira']);
    await press(row('040-bound') as Element, { key: 'Enter' });
    await until(() => expect(toasts()).toContain('Prompt is kept in Jira'));
    expect(inserted).toEqual([]);
    expect(button('Open ABC-4')).toBeDefined();
    expect(button('Update from Jira')).toBeUndefined();
    expect(button('Allow reading')).toBeUndefined();
    await click(button('Do it'));
    await until(() => expect(inserted.length).toBe(1));
    expect(inserted[0][1]).not.toContain('Follow');
    write(repo, 'harness.config.json', config({ tracker: { kind: 'jira', url: 'https://acme.example', write: { spec: false, prompt: false, log: false, status: true } } }));
    write(repo, 'docs/features/041-kept.feature.md', '---\ntitle: Kept\ntracker: ABC-5\n---\n\nText\n');
    await choose('041-kept');
    await until(() => expect(lines()).toContain('No actions: the status is kept in Jira'));
    expect(row('041-kept')?.textContent).toContain('status not read');
    expect(container.textContent).not.toContain('seh script');
  }, 30_000);

  it('warns about another task in the same checkout, and only there', async () => {
    noSeh();
    taskSessions = [linked];
    await inSession('002-login');
    await until(() => expect(warning()).toBe('"Do 010 Search box" (task 010-search) works in this checkout. The two can overwrite each other\'s files.'));
    const run = button('Run it');
    expect(off(run)).toBe(false);
    expect(run?.getAttribute('aria-describedby')?.split(' ').map((id) => document.getElementById(id)?.textContent)).toContain(warning());
    taskSessions = [linked, { ...linked, id: 's8', name: 'other' }];
    await act(async () => sessionsChanged());
    await until(() => expect(warning()).toContain('and 1 more session work in this checkout. They can'));
    // The session that gets the prompt, and a finished task, warn of nothing.
    taskSessions = [{ ...linked, id: 's1' }, { ...linked, id: 's7', taskKey: '001-setup' }];
    await act(async () => sessionsChanged());
    await until(() => expect(warning()).toBeNull());
    write(repo, 'docs/features/050-built.feature.md', spec('Built', 'Gotowe kodowo'));
    taskSessions = [linked];
    await act(async () => sessionsChanged());
    await choose('050-built');
    expect(button('Check it')).toBeDefined();
    expect(warning()).toBeNull();
    write(repo, '.seh/VERSION', '4.0.0\n');
    await choose('002-login');
    await until(() => expect(info()).toBeNull());
    expect(warning()).toBeNull();
  }, 30_000);

  it('shows the line in the empty state above Refresh, and not with a config error', async () => {
    noSeh();
    fs.rmSync(path.join(repo, 'docs'), { recursive: true });
    await openSession();
    await chord();
    await until(() => expect(info()).toBe('seh is set up here but not installed: actions insert a plain prompt.'));
    expect([...container.querySelectorAll('.tasks-panel__state button')].map((b) => b.textContent)).toEqual(['Copy install command', 'Refresh']);
    act(() => button('Copy install command')?.focus());
    write(repo, '.seh/VERSION', '4.0.0\n');
    await until(() => expect(info()).toBeNull());
    await until(() => expect(document.activeElement).toBe(button('Refresh')));
    noSeh();
    write(repo, 'harness.config.json', '{');
    await until(() => expect(container.textContent).toContain('harness.config.json is not valid JSON'));
    expect(info()).toBeNull();
  }, 30_000);

  it('inserts for a new session in another directory, naming the worktree', async () => {
    const tree = path.join(repo, '.git', 'seh-worktrees', '002-login');
    git(repo, 'worktree', 'add', '-q', '-b', '002-login', tree);
    noSeh();
    spaces = [backend, { ...backend, id: 'w2', name: 'Elsewhere' }];
    cwd = repo;
    taskSessions = [linked];
    await openApp();
    await chord();
    await choose('002-login');
    await until(() => expect(off(container.querySelector('.split-button__main'))).toBe(false));
    await click(button('Do it'));
    await until(() => expect(items().map((m) => m.textContent)).toEqual(['Backend', 'Elsewhere']));
    // The task has its own worktree: the session at the project root is not in it.
    expect(warning()).toBeNull();
    await click(items()[0]);
    await until(() => expect(inserted.length).toBe(1));
    // The new session starts in the project root (`cwd`), so the worktree's files are below it.
    expect(inserted[0][1].split('\n').slice(0, 3)).toEqual([
      'Implement task 002-login.',
      `Work in ${tree}.`,
      'Spec: .git/seh-worktrees/002-login/docs/features/002-login.feature.md. Follow .git/seh-worktrees/002-login/docs/prompt/002-login.prompt.md.',
    ]);
  }, 30_000);

  it('puts the warning into the menu items when only some workspaces collide', async () => {
    noSeh();
    spaces = [backend, { ...backend, id: 'w2', name: 'Elsewhere' }];
    cwd = repo;
    taskSessions = [linked];
    // Another checkout for the second workspace than the linked session's.
    contextPatch = (context) => ({ ...context, workspaces: context.workspaces.map((w) => (w.id === 'w2' ? { ...w, checkout: '/elsewhere' } : w)) });
    await openApp();
    await chord();
    await choose('002-login');
    await until(() => expect(off(container.querySelector('.split-button__main'))).toBe(false));
    expect(warning()).toBeNull();
    await click(button('Run it'));
    await until(() => expect(items().map((m) => m.textContent)).toEqual(['BackendAlso used by "Do 010 Search box" (010-search): files can be overwritten', 'Elsewhere']));
  }, 30_000);

  it('shows what the tracker keeps in the document and the row menu, and removes a task opened by key with Undo', async () => {
    write(repo, 'harness.config.json', config({ tracker: { kind: 'jira', url: 'https://acme.example', write: { spec: true, prompt: true, log: false, status: false } } }));
    write(repo, 'docs/features/041-kept.feature.md', '---\ntitle: Kept\ntracker: ABC-5\nstatus: Nowe\n---\n');
    trackerKeys = ['ABC-9'];
    noSeh();
    await inSession('041-kept');
    await click([...container.querySelectorAll('.tasks-doc [role="tab"]')].find((t) => t.textContent === 'Spec'));
    await until(() => expect(container.querySelector('.tasks-doc__message')?.textContent).toContain('The spec is kept in Jira.'));
    expect(button('Retry')).toBeUndefined();
    await act(async () => void row('041-kept')?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })));
    await settle();
    expect(off(items()[0])).toBe(true);
    expect(items()[0].querySelector('span')?.title).toBe('Prompt is kept in Jira');
    await press(document.activeElement as Element, { key: 'Escape' });
    await choose('ABC-9');
    await until(() => expect(lines()).toContain('No actions: the spec is kept in Jira'));
    await click(button('Remove from list'));
    await until(() => expect(row('ABC-9')).toBeUndefined());
    await click(inBody('Undo'));
    await until(() => expect(row('ABC-9')).toBeDefined());
  }, 30_000);

  it('speaks of no seh project', async () => {
    noSeh();
    cwd = repo;
    spaces = [];
    await openApp();
    await chord();
    await choose('002-login');
    await until(() => expect(lines()).toEqual(['No workspace belongs to this project']));
  }, 30_000);

  it('inserts the prompt file as before', async () => {
    noSeh();
    await inSession('002-login');
    await click(button('Insert prompt'));
    await until(() => expect(pasted.join("")).toContain("docs/prompt/002-login.prompt.md"));
  }, 30_000);
});

describe('seh tasks in the command palette (102)', () => {
  const combobox = (): HTMLInputElement => container.querySelector<HTMLInputElement>('input[role="combobox"]')!;
  const openPalette = (): Promise<void> => click(container.querySelector('button[aria-label="Search"]'));
  async function type(text: string): Promise<void> {
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(combobox(), text);
      combobox().dispatchEvent(new Event('input', { bubbles: true }));
    });
    await settle();
  }
  const found = (): string[] => [...container.querySelectorAll('.palette [role="group"][aria-label="Tasks"] [role="option"]')].map((o) => o.getAttribute('aria-label') ?? '');
  const enter = (): Promise<void> => press(combobox(), { key: 'Enter' });

  it('names the seh project in the Tasks heading where the directory has several (111)', async () => {
    cwd = path.join(dir, 'seh');
    sehDirectory(cwd, true);
    write(cwd, 'harness.config.json', config());
    write(cwd, 'projects/app/harness.config.project.json', JSON.stringify({ agents: {} }));
    write(cwd, 'projects/app/docs/features/020-x.feature.md', spec('Cart', 'Nowe'));
    await openSession();
    await openPalette();
    await type('cart');
    await until(() => expect(container.querySelector('.palette [role="group"][aria-label="Tasks · app"] [role="option"]')).not.toBeNull());
  });

  it('lists open tasks for a typed query only, with title, key and status in the name, never done or archived', async () => {
    await openSession();
    await openPalette();
    expect(found()).toEqual([]);
    await type('0');
    await until(() => expect(found()).toEqual(['Search box, 010-search, W toku', 'Login screen, 002-login, Nowe']));
    await type('login');
    expect(found()).toEqual(['Login screen, 002-login, Nowe']);
    const option = container.querySelector('.palette [role="group"][aria-label="Tasks"] [role="option"]');
    expect(option?.getAttribute('title')).toBe('002-login — Login screen — Nowe');
    for (const text of ['setup', 'old', 'nowe']) {
      await type(text);
      expect(found()).toEqual([]);
    }
  });

  it('marks a task with an open change in the row, its name and its tooltip (107)', async () => {
    write(repo, 'docs/features/040-built.feature.md', spec('Built thing', 'Gotowe kodowo'));
    write(repo, 'docs/feature-log/040-built.log.md', '| d | agent | action | note |\n| 1 | architect | spec change | spec change: x |\n');
    await openSession();
    await openPalette();
    await type('built');
    await until(() => expect(found()).toEqual(['Built thing, 040-built, Gotowe kodowo, changed']));
    const option = container.querySelector('.palette [role="group"][aria-label="Tasks"] [role="option"]');
    expect(option?.getAttribute('title')).toBe('040-built — Built thing — Gotowe kodowo — changed');
  });

  it('opens the tab on the task from a closed group and a search that hides it, and the next Enter inserts', async () => {
    await openSession();
    await chord();
    await until(() => expect(row('010-search')).toBeDefined());
    await click(row('Nowe'));
    expect(row('002-login')).toBeUndefined();
    const search = container.querySelector<HTMLInputElement>('.list-toolbar__search input')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(search, 'box');
      search.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await openPalette();
    await type('login');
    await until(() => expect(found()).toHaveLength(1));
    await enter();
    await until(() => expect(document.activeElement).toBe(row('002-login')));
    expect(row('002-login')?.getAttribute('aria-selected')).toBe('true');
    expect(container.querySelector<HTMLInputElement>('.list-toolbar__search input')?.value).toBe('');
    await press(document.activeElement as Element, { key: 'Enter' });
    await vi.waitFor(() => expect(pasted).toEqual(['@docs/prompt/002-login.prompt.md ']));
  });

  it('finds tasks with the tab never opened, and opens it on the pick', async () => {
    await openSession();
    expect(container.querySelector('.side-pane')).toBeNull();
    await openPalette();
    await type('search box');
    await until(() => expect(found()).toHaveLength(1));
    await enter();
    await until(() => expect(document.activeElement).toBe(row('010-search')));
    expect(selectedTab()).toBe('Tasks');
  });

  it('from the canvas, opens the tasks of the project', async () => {
    await openApp();
    await openPalette();
    await type('login');
    await until(() => expect(found()).toHaveLength(1));
    await enter();
    await until(() => expect(document.activeElement).toBe(row('002-login')));
  });

  it('says a picked task is gone, with focus in the pane, also when it was the last one', async () => {
    await openSession();
    await openPalette();
    await type('login');
    await until(() => expect(found()).toHaveLength(1));
    fs.rmSync(path.join(repo, 'docs'), { recursive: true });
    await enter();
    await until(() => expect(container.querySelector('.tasks-doc')?.textContent).toContain('This task was removed.'));
    // The pane shows the message before the list is read again; the status is said after that read.
    await until(() => expect([...container.querySelectorAll('.tasks-panel [role="status"]')].some((n) => n.textContent === 'This task was removed.')).toBe(true));
    await until(() => expect(document.activeElement?.closest('.tasks-panel')).not.toBeNull());
  });

  it('lists none and offers Retry while the config is unreadable, and Retry reads the tasks again', async () => {
    const good = fs.readFileSync(path.join(repo, 'harness.config.json'), 'utf8');
    write(repo, 'harness.config.json', '{');
    await openSession();
    await openPalette();
    expect(container.querySelector('.palette [role="alert"]')).toBeNull();
    await type('login');
    await until(() => expect(container.querySelector('.palette [role="alert"]')?.textContent).toContain('Some results could not be loaded'));
    expect(found()).toEqual([]);
    expect(container.querySelector('.palette')?.textContent).toContain('No results for "login".');
    write(repo, 'harness.config.json', good);
    await click(container.querySelector('.palette__retry'));
    await until(() => expect(found()).toHaveLength(1));
    expect(container.querySelector('.palette [role="alert"]')).toBeNull();
  });

  it('lists the other tasks, with the error, when one task folder cannot be read', async () => {
    fs.rmSync(path.join(repo, 'docs/archive/features'), { recursive: true });
    write(repo, 'docs/archive/features', 'not a folder');
    await openSession();
    await openPalette();
    await type('login');
    await until(() => expect(found()).toHaveLength(1));
    expect(container.querySelector('.palette [role="alert"]')?.textContent).toContain('Retry');
  });

  it('has no group and no error outside a seh directory', async () => {
    cwd = dir;
    await openSession();
    await openPalette();
    await type('login');
    expect(found()).toEqual([]);
    expect(container.querySelector('.palette [role="alert"]')).toBeNull();
  });
});

describe('the find chord (120)', () => {
  const find = (target: EventTarget): Promise<void> => press(target, { code: 'KeyF', ctrlKey: true, shiftKey: true });
  const search = (): HTMLInputElement => container.querySelector('.side-pane [data-list-search] input') as HTMLInputElement;

  it('focuses the list search from the list, and opens the document find from the document', async () => {
    await openSession();
    await chord();
    await until(() => expect(row('010-search')).toBeDefined());
    await click(row('010-search'));
    await act(async () => row('010-search')?.focus());
    await find(document.activeElement as Element);
    expect(document.activeElement).toBe(search());
    expect(container.querySelector('#history-query')).toBeNull();

    await until(() => expect(container.querySelector('.side-pane [data-find-text]')).not.toBeNull());
    const content = container.querySelector<HTMLElement>('.side-pane .files-split__preview .files-preview__content') as HTMLElement;
    await act(async () => content.focus());
    await find(content);
    await until(() => expect(document.activeElement).toBe(container.querySelector('.find-bar input')));
  });

  it('opens the history search from the session bar', async () => {
    await openSession();
    const back = container.querySelector<HTMLElement>('.open-view__bar button') as HTMLElement;
    await act(async () => back.focus());
    await find(back);
    await until(() => expect(container.querySelector('#history-query')).not.toBeNull());
  });

  it('does nothing on the canvas', async () => {
    await openApp();
    await find(window);
    await settle();
    expect(container.querySelector('#history-query, .find-bar')).toBeNull();
  });
});

describe('unready tasks and dragging onto the harness (127)', () => {
  const items = (): HTMLElement[] => [...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  const labels = (): string[] => [...container.querySelectorAll('.tasks-actions__row button')].map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '');
  const announced = (): string => [...document.body.querySelectorAll('[aria-live]')].map((n) => n.textContent).join(' ');
  const chips = (key: string): string[] => [...(row(key)?.querySelectorAll('.chip:not(.chip--outline)') ?? [])].map((c) => c.textContent ?? '');

  async function tasksOpen(key: string): Promise<void> {
    await openSession();
    await chord();
    await until(() => expect(row(key)).toBeDefined());
  }

  // The tab remembers its groups between tests.
  async function openBacklog(): Promise<void> {
    await until(() => expect(row('Backlog')).toBeDefined());
    if (row('Backlog')?.getAttribute('aria-expanded') === 'false') await click(row('Backlog'));
    await until(() => expect(row('Idea')).toBeDefined());
  }

  // What a drag of the row carries; null when the row cannot be dragged.
  async function drag(el: HTMLElement | undefined): Promise<Record<string, string> | null> {
    if (el === undefined) throw new Error('no row');
    if (el.getAttribute('draggable') !== 'true') return null;
    const data: Record<string, string> = {};
    const event = new Event('dragstart', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: { setData: (type: string, value: string) => void (data[type] = value), setDragImage: () => undefined, effectAllowed: 'none' } });
    await act(async () => void el.dispatchEvent(event));
    return data;
  }

  async function drop(data: Record<string, string>): Promise<void> {
    const event = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: { types: Object.keys(data), getData: (type: string) => data[type] ?? '', files: [] } });
    await act(async () => void container.querySelector('.open-view__session')?.dispatchEvent(event));
    await settle();
  }

  it('offers only "Plan it" with the mark, inserts its command, and turns into a ready task when the prompt appears', async () => {
    write(repo, 'harness.config.json', JSON.stringify({ seh: { generatedPrefix: 'x-' }, ...JSON.parse(config()) }));
    write(repo, 'docs/features/040-new.feature.md', spec('New one', 'Nowe'));
    await tasksOpen('040-new');
    expect(chips('040-new')).toEqual(['no plan']);
    expect(chips('002-login')).toEqual([]);
    await click(row('040-new'));
    await until(() => expect(labels()).toEqual(['Plan it', 'More Plan it options']));
    await press(row('040-new') as Element, { key: 'Enter' });
    expect(pasted).toEqual([]);
    expect(document.body.querySelectorAll('.toast')).toHaveLength(0);
    await press(row('040-new') as Element, { key: 'F10', shiftKey: true });
    expect(items().map((i) => i.getAttribute('aria-keyshortcuts'))).toEqual(['P']);
    await press(document.activeElement as Element, { key: 'Escape' });
    await click(button('Plan it'));
    await until(() => expect(inserted).toEqual([['s1', '/x-planit 040-new', false]]));
    await click(row('040-new'));
    act(() => container.querySelector<HTMLElement>('.tasks-actions .split-button__main')?.focus());
    write(repo, 'docs/prompt/040-new.prompt.md', 'Build it.\n');
    await until(() => expect(labels()).toContain('Run it'));
    await until(() => expect(document.activeElement?.textContent).toBe('Run it'));
    expect(chips('040-new')).toEqual([]);
    // And back: a focused "Insert prompt" that goes away hands the focus to "Plan it".
    act(() => button('Insert prompt')?.focus());
    fs.rmSync(path.join(repo, 'docs/prompt/040-new.prompt.md'));
    await until(() => expect(document.activeElement?.textContent).toBe('Plan it'));
    expect(container.querySelectorAll('.tasks-actions__reason, .tasks-actions__none')).toHaveLength(0);
  }, 30_000);

  it('drops the spec, the prompt or the item file by what the task is, without sending it', async () => {
    write(repo, 'docs/features/040-new.feature.md', spec('New one', 'Nowe'));
    write(repo, 'docs/features/041-built.feature.md', spec('Built', 'Gotowe kodowo'));
    write(repo, 'docs/prompt/041-built.prompt.md', 'Built.\n');
    write(repo, 'docs/backlog/idea.md', '---\ntitle: Idea\n---\n');
    await tasksOpen('041-built');
    await openBacklog();
    for (const [name, file] of [
      ['040-new', 'docs/features/040-new.feature.md'],
      ['002-login', 'docs/prompt/002-login.prompt.md'],
      ['041-built', 'docs/features/041-built.feature.md'],
      ['Idea', 'docs/backlog/idea.md'],
    ]) {
      pasted = [];
      const data = await drag(row(name));
      expect(data).not.toBeNull();
      await drop(data ?? {});
      await until(() => expect(pasted).toEqual([`@${file} `]));
    }
    expect(inserted).toEqual([]);
    expect(row('041-built')?.getAttribute('aria-selected')).toBe('false');
  }, 30_000);

  it('inserts the same from the row menu, and the line of a prompt kept in the tracker', async () => {
    write(repo, 'harness.config.json', config({ tracker: { kind: 'jira', url: 'https://acme.atlassian.net/', write: { prompt: true } } }));
    write(repo, 'docs/features/042-kept.feature.md', '---\ntitle: Kept\nstatus: W toku\ntracker: ABC-9\n---\n');
    write(repo, 'docs/backlog/idea.md', '---\ntitle: Idea\n---\n');
    await tasksOpen('042-kept');
    await openBacklog();
    const fromMenu = async (name: string): Promise<void> => {
      // The list's keys act on the row with the focus.
      act(() => row(name)?.focus());
      await press(row(name) as Element, { key: 'F10', shiftKey: true });
      await click(items().find((i) => i.textContent?.includes('Insert path into session')));
    };
    await fromMenu('Idea');
    await until(() => expect(pasted).toEqual(['@docs/backlog/idea.md ']));
    await until(() => expect(announced()).toContain('Path inserted into session'));
    pasted = [];
    await fromMenu('042-kept');
    await until(() => expect(pasted).toHaveLength(1));
    expect(pasted[0]).toMatch(/^Read the implementation prompt of 042-kept \(.*jira get 042-kept\)$/);
    await until(() => expect(announced()).toContain('Prompt reference inserted into session'));
    const line = pasted[0];
    pasted = [];
    await drop((await drag(row('042-kept'))) ?? {});
    await until(() => expect(pasted).toEqual([line]));
  }, 30_000);

  it('has nothing to drag on the canvas', async () => {
    await openApp();
    await chord();
    await until(() => expect(row('002-login')).toBeDefined());
    expect(row('002-login')?.getAttribute('draggable')).toBe('false');
  });
});
