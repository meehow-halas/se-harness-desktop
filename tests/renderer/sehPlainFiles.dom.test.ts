// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ProjectsView } from '../../src/renderer/projects/ProjectsView';
import { resetSehViews } from '../../src/renderer/seh/sehPick';
import { layoutKey } from '../../src/renderer/shells/sessionLayout';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import type { ProjectDto, SessionDto, WorkspaceDto } from '../../src/shared/api';
import { EMPTY_SNAPSHOT } from '../../src/shared/changes';
import type { SehRepoState } from '../../src/shared/sehTasks';

// 124 through the app's view: the directory Files shows for a project without git is kept through a switch of pane and
// through git init.
Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true);

const shop: ProjectDto = { id: 'p1', name: 'Shop', harnessProfileId: 'h1', directory: null, directoryMissing: false };
const backend: WorkspaceDto = { id: 'w1', projectId: 'p1', name: 'Backend', harnessProfileId: 'h1', directory: null, x: 0, y: 0, width: 784, height: 224, directoryMissing: false };
const session: SessionDto = { id: 's1', workspaceId: 'w1', harnessProfileId: 'h1', name: 'owner-task', status: 'running', exitCode: null, createdAt: '2026-12-01T00:00:00.000Z', endedAt: null };

let repo: SehRepoState;
let listed: (string | null)[];
let folders: string[];
let changed: (event: { scopeKey: string }) => void;
let root: Root | null = null;
let container: HTMLDivElement;

function stubSeh(): unknown {
  const handlers: Record<string, Record<string, (...args: never[]) => unknown>> = {
    projects: { list: async () => [shop], listWorkspaces: async () => [backend], archivedList: async () => [], archiveList: async () => [] },
    sessions: { list: async () => [session], hookStatuses: async () => [], thumbnails: async () => ({}) },
    harness: { list: async () => [{ id: 'h1', name: 'Claude' }] },
    status: { summary: async () => ({ workspaces: {}, projects: {}, unread: [] }) },
    costs: { summary: async (id: string) => ({ projectId: id, project: null, workspaces: {}, sessions: {} }) },
    uiState: { get: async (key: string, fallback?: unknown) => (key === 'projects.selected' ? { kind: 'project', id: 'p1' } : fallback) },
    settings: { get: async (key: string, fallback?: unknown) => (key === layoutKey('s1') ? { mode: 'split', modeOwn: true, kind: 'files', shellWidthPct: 50, shellShown: true } : fallback) },
    app: { accessibilityEnabled: async () => false, takeOpenRequest: async () => null, startupReport: async () => null },
    tasks: {
      list: async () => ({ state: 'ok', tasks: [], groups: [], folderErrors: [], configError: null, unreadable: false, tracker: null, seh: { registry: null, project: 'app', projects: [{ name: 'app', noRepo: repo === 'none' }], configErrors: [], directoryErrors: [], taskDir: '' } }),
      place: async () => ({ ownRepo: false, filesOwn: { app: true }, dirs: { app: '/seh/app' }, own: '/seh', nearest: null, repos: { app: repo }, rootRepo: false }),
      context: async () => ({ sessions: [], workspaces: [] }),
      onChanged: (listener: (event: { scopeKey: string }) => void) => {
        changed = listener;
        return () => undefined;
      },
      watch: async () => undefined,
    },
    worktrees: { list: async () => (repo === 'none' ? { state: 'project-plain', message: null, entries: [], seh: { own: '/seh', start: null, dir: '/seh/app' } } : { state: 'ok', message: null, entries: [{ path: '/seh/app', branch: 'main', head: 'abcdef1234', detached: false, locked: false, prunable: false, main: true, current: false }, { path: '/wt/fix', branch: 'fix', head: 'abcdef1234', detached: false, locked: false, prunable: false, main: false, current: false }], seh: { own: '/seh', start: '/seh/app', dir: '/seh/app' } }) },
    changes: {
      status: async () => ({ ...EMPTY_SNAPSHOT, state: 'ok', top: '/seh/app', uncommitted: 1, entries: [{ path: 'src/a.ts', origPath: null, letter: 'M', untracked: false, conflicted: false, added: 1, removed: 0 }] }),
    },
    files: {
      list: async (_s: never, rel: never, worktree: never) => {
        listed.push(worktree);
        folders.push(rel);
        return [];
      },
      relativeTo: async (_s: never, absolute: string) => absolute.slice('/seh/app/'.length),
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

class NoopObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): [] {
    return [];
  }
}

beforeEach(() => {
  resetSehViews();
  repo = 'none';
  listed = [];
  folders = [];
  vi.stubGlobal('IntersectionObserver', NoopObserver);
  vi.stubGlobal('ResizeObserver', NoopObserver);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false }));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1200, height: 600, top: 0, left: 0, right: 1200, bottom: 600, x: 0, y: 0, toJSON: () => ({}) } satisfies DOMRect);
  Reflect.set(window, 'seh', stubSeh());
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(window, 'seh');
});

async function settle(): Promise<void> {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
  }
}

function button(label: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll('button')).find((b) => b.getAttribute('aria-label') === label || b.textContent?.trim() === label);
}

async function press(el: HTMLElement | undefined): Promise<void> {
  if (el === undefined) throw new Error('the element to press is not rendered');
  await act(async () => {
    el.click();
  });
  await settle();
}

// The side pane's kind switch is a tab list (Terminal | Files | Changes).
async function pressTab(label: string): Promise<void> {
  const tab = Array.from(container.querySelectorAll<HTMLElement>('[role="tab"]')).find((t) => t.textContent?.trim() === label);
  await press(tab);
}

// Opens the session in Split through the palette, as the user does.
async function openSession(): Promise<void> {
  await press(button('Search'));
  const field = container.querySelector<HTMLInputElement>('input[role="combobox"]');
  if (field === null) throw new Error('palette did not open');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, 'owner-task');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle();
  const row = [...container.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.querySelector('.palette__name')?.textContent === 'owner-task');
  if (row === undefined) throw new Error('no owner-task row');
  await act(async () => row.click());
  // The Changes refresh waits out its 500 ms debounce before the list shows.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 700));
  });
  await settle();
}

const directory = (): string => container.querySelector('.worktree-select:not(.seh-project) .select__trigger')?.textContent ?? '';

async function chooseSessionDirectory(): Promise<void> {
  const trigger = container.querySelector<HTMLElement>('.worktree-select:not(.seh-project) button.select__trigger');
  if (trigger === null) throw new Error('no Directory select');
  await act(async () => {
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    trigger.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
  });
  await press([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.startsWith('Session directory')));
}

async function start(): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(ToastProvider, null, createElement(ProjectsView)));
  });
  await settle();
  await openSession();
}

it('keeps the chosen directory through a switch of pane and through git init', async () => {
  await start();
  await vi.waitFor(() => expect(directory()).toContain('Project directory — /seh/app'));
  expect(listed.at(-1)).toBe('/seh/app');
  await chooseSessionDirectory();
  await vi.waitFor(() => expect(directory()).toContain('Session directory — /seh'));
  expect(listed.at(-1)).toBeNull();
  await pressTab('Changes');
  await pressTab('Files');
  await vi.waitFor(() => expect(directory()).toContain('Session directory — /seh'));
  repo = 'git';
  await act(async () => changed({ scopeKey: 'session:s1' }));
  await settle();
  await vi.waitFor(() => expect(directory()).toContain('Session directory — /seh'));
  expect(listed.at(-1)).toBeNull();
});

it('does not move to the session folder when git appears under the project directory', async () => {
  await start();
  await vi.waitFor(() => expect(directory()).toContain('Project directory — /seh/app'));
  listed = [];
  repo = 'git';
  await act(async () => changed({ scopeKey: 'session:s1' }));
  await settle();
  await vi.waitFor(() => expect(listed.length).toBeGreaterThan(0));
  expect(new Set(listed)).toEqual(new Set(['/seh/app']));
});

const alert = (): string => container.querySelector('.worktree-select [role="alert"]')?.textContent ?? '';

it('returns from a worktree that went with its repository, says so, and drops the alert on a switch of pane', async () => {
  repo = 'git';
  await start();
  const trigger = await vi.waitFor(() => {
    const found = container.querySelector<HTMLButtonElement>('.worktree-select:not(.seh-project) button.select__trigger');
    expect(found?.disabled).toBe(false);
    return found!;
  });
  await act(async () => {
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    trigger.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
  });
  await press([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.startsWith('fix')));
  await vi.waitFor(() => expect(listed.at(-1)).toBe('/wt/fix'));
  repo = 'none';
  await act(async () => changed({ scopeKey: 'session:s1' }));
  await settle();
  await vi.waitFor(() => expect(alert()).toBe('Worktree not available'));
  expect(listed.at(-1)).not.toBe('/wt/fix');
  await pressTab('Changes');
  await pressTab('Files');
  expect(alert()).toBe('');
});

it('opens a file from Changes while the main worktree is the chosen one', async () => {
  repo = 'git';
  await start();
  const trigger = await vi.waitFor(() => {
    const found = container.querySelector<HTMLButtonElement>('.worktree-select:not(.seh-project) button.select__trigger');
    expect(found?.disabled).toBe(false);
    return found!;
  });
  await act(async () => {
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    trigger.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
  });
  await press([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.startsWith('main')));
  await vi.waitFor(() => expect(listed.at(-1)).toBe('/seh/app'));
  await pressTab('Changes');
  const show = await vi.waitFor(() => {
    const found = container.querySelector<HTMLElement>('[aria-label="Show src/a.ts in Files"]');
    expect(found).not.toBeNull();
    return found!;
  });
  folders = [];
  await press(show);
  await vi.waitFor(() => expect(folders).toContain('src'));
});

async function choose(label: string): Promise<void> {
  const trigger = await vi.waitFor(() => {
    const found = container.querySelector<HTMLButtonElement>('.worktree-select:not(.seh-project) button.select__trigger');
    expect(found?.disabled).toBe(false);
    return found!;
  });
  await act(async () => {
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    trigger.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
  });
  await press([...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.textContent?.startsWith(label)));
}

it('returns to the session folder from a linked worktree chosen after git init', async () => {
  await start();
  await vi.waitFor(() => expect(directory()).toContain('Project directory — /seh/app'));
  repo = 'git';
  await act(async () => changed({ scopeKey: 'session:s1' }));
  await settle();
  await choose('fix');
  await vi.waitFor(() => expect(listed.at(-1)).toBe('/wt/fix'));
  await choose('Session directory');
  await vi.waitFor(() => expect(directory()).toContain('Session directory — /seh'));
  expect(listed.at(-1)).toBeNull();
});
