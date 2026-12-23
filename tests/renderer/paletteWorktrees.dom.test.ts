// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EMPTY_SNAPSHOT } from '../../src/shared/changes';
import { ProjectsView } from '../../src/renderer/projects/ProjectsView';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { layoutKey, type PaneKind } from '../../src/renderer/shells/sessionLayout';
import type { ProjectDto, SessionDto, ShellScopeDto, WorkspaceDto } from '../../src/shared/api';
import type { WorktreeEntryDto, WorktreesSnapshotDto } from '../../src/shared/worktrees';

// 095 in the real ProjectsView: the palette's action list, its empty query and the Worktrees group. Only window.seh is
// stubbed.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const shop = { id: 'p1', name: 'Shop', harnessProfileId: 'h1', directory: '/repos/clones/app' } as unknown as ProjectDto;
const backend = { id: 'w1', projectId: 'p1', name: 'Backend', harnessProfileId: 'h1', directory: null, x: 0, y: 0, width: 784, height: 224, directoryMissing: false } as WorkspaceDto;
const session = { id: 's1', workspaceId: 'w1', harnessProfileId: 'h1', name: 'owner-task', status: 'running', exitCode: null, createdAt: '2026-12-01T00:00:00.000Z', endedAt: null } as SessionDto;

const entry = (over: Partial<WorktreeEntryDto>): WorktreeEntryDto => ({
  path: '/repos/clones/app',
  branch: 'main',
  head: 'aaaaaaaaaaaa1111',
  detached: false,
  locked: false,
  prunable: false,
  main: true,
  current: true,
  ...over,
});
const OWN = entry({});
const LINKED = entry({ path: '/repos/clones/app-login', branch: 'feature/login', main: false, current: false });
const DETACHED = entry({ path: '/repos/clones/app-pin', branch: null, detached: true, head: 'deadbeefcafe0000', main: false, current: false });
const MISSING = entry({ path: '/repos/clones/app-gone', branch: 'feature/gone', prunable: true, main: false, current: false });

let root: Root | null = null;
let container: HTMLDivElement;
let layout: { mode: string; modeOwn: boolean; kind: PaneKind; shellWidthPct: number; shellShown: boolean };
let worktrees: () => Promise<WorktreesSnapshotDto>;
let changesCalls: unknown[][] = [];
let shellCalls = 0;

const ok = (entries: WorktreeEntryDto[]): (() => Promise<WorktreesSnapshotDto>) => async () => ({ state: 'ok', message: null, entries });

function stubSeh(): unknown {
  const handlers: Record<string, Record<string, (...args: never[]) => unknown>> = {
    projects: { list: async () => [shop], listWorkspaces: async () => [backend], archivedList: async () => [], archiveList: async () => [] },
    sessions: { list: async () => [session], hookStatuses: async () => [], thumbnails: async () => ({}) },
    harness: { list: async () => [{ id: 'h1', name: 'Claude' }] },
    status: { summary: async () => ({ workspaces: {}, projects: {}, unread: [] }), setVisibility: async () => undefined },
    costs: { summary: async (id: string) => ({ projectId: id, project: null, workspaces: {}, sessions: {} }) },
    uiState: { get: async (key: string, fallback?: unknown) => (key === 'projects.selected' ? { kind: 'project', id: 'p1' } : fallback), set: async () => undefined },
    settings: { get: async (key: string, fallback?: unknown) => (key === layoutKey('s1') ? layout : fallback), set: async () => undefined },
    app: { accessibilityEnabled: async () => false, takeOpenRequest: async () => null, startupReport: async () => null },
    worktrees: { list: (_scope: ShellScopeDto) => worktrees() },
    changes: {
      status: async (...args: unknown[]) => {
        changesCalls.push(args);
        return { ...EMPTY_SNAPSHOT, state: 'ok', message: null, branch: 'main', upstream: null, hasRemote: false, operation: null, top: '/repos/clones/app', entries: [{ path: 'a.ts', origPath: null, letter: 'M', untracked: false, conflicted: false, added: 1, removed: 0 }] };
      },
    },
    files: { list: async () => [], relativeTo: async () => null },
  };
  return new Proxy({}, {
    get(_t, ns: string) {
      return new Proxy({}, {
        get(_u, method: string) {
          if (ns === 'openShells' && method === 'close') shellCalls += 1;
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
  layout = { mode: 'split', modeOwn: true, kind: 'changes', shellWidthPct: 50, shellShown: false };
  worktrees = ok([OWN, LINKED, DETACHED, MISSING]);
  changesCalls = [];
  shellCalls = 0;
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
});

async function settle(ms = 0): Promise<void> {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, ms));
    });
  }
}

async function mount(): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(ToastProvider, null, createElement(ProjectsView)));
  });
  await settle();
}

const field = (): HTMLInputElement => {
  const el = container.querySelector<HTMLInputElement>('input[role="combobox"]');
  if (el === null) throw new Error('palette did not open');
  return el;
};

async function openPalette(): Promise<void> {
  const search = container.querySelector<HTMLButtonElement>('button[aria-label="Search"]');
  if (search === null) throw new Error('no Search button');
  await act(async () => search.click());
  await settle();
}

async function type(text: string): Promise<void> {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field(), text);
    field().dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle();
}

async function enter(): Promise<void> {
  await act(async () => {
    field().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  });
  await settle(15);
}

async function openSession(): Promise<void> {
  await openPalette();
  await type('owner-task');
  await enter();
}

const groups = (): (string | null)[] => [...container.querySelectorAll('.palette [role="group"]')].map((g) => g.getAttribute('aria-label'));
const names = (group?: string): string[] =>
  [...container.querySelectorAll(group === undefined ? '.palette__name' : `.palette [role="group"][aria-label="${group}"] .palette__name`)].map((n) => n.textContent ?? '');
const selectedTab = (): string | undefined => container.querySelector('.side-pane [role="tab"][aria-selected="true"]')?.textContent?.trim();
const announcements = (text: string): number => [...container.querySelectorAll('[aria-live]')].filter((n) => n.textContent === text).length;

const REMOVED = ['Next session', 'Previous session', 'Next session needing input', 'Zoom in', 'Zoom out', 'Reset zoom to 100%', 'Back to canvas'];

describe('palette actions (095)', () => {
  it('lists no removed or unavailable action on the canvas, and no disabled row', async () => {
    await mount();
    await openPalette();
    await type('s');
    const listed = names();
    for (const name of [...REMOVED, 'Archive session', 'Show review notes']) expect(listed).not.toContain(name);
    expect(container.querySelector('.palette [aria-disabled="true"]')).toBeNull();
    expect(container.textContent).not.toContain('Select a workspace first');
  });

  it('lists Quit on Linux and not on macOS', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (X11; Linux x86_64)');
    await mount();
    await openPalette();
    expect(names('Actions')).toContain('Quit SE Harness');
    act(() => root?.unmount());
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Macintosh)');
    await mount();
    await openPalette();
    expect(names('Actions')).not.toContain('Quit SE Harness');
  });

  it('heads the session actions "This session" above the recent sessions, without Archive session or rows of places', async () => {
    await mount();
    await openSession();
    await openPalette();
    expect(groups()).toEqual(['This session', 'Recent sessions', 'Actions']);
    expect(names('This session')).toEqual(['New session', 'New session...', 'Open shell', 'Browse files', 'Browse artifacts', 'Show review notes']);
    expect(names()).not.toContain('Archive session');
  });

  it('lists Archive session last for a query, and Enter opens its confirmation', async () => {
    await mount();
    await openSession();
    await openPalette();
    await type('arch');
    expect(names('Actions').at(-1)).toBe('Archive session');
    await enter();
    expect(document.querySelector('[aria-modal="true"]')?.textContent).toContain('owner-task');
  });
});

describe('palette worktrees (095)', () => {
  it('lists the available worktrees for a query only, matched by branch or folder and never by the full path or a chip', async () => {
    await mount();
    await openSession();
    await openPalette();
    expect(groups()).not.toContain('Worktrees');
    await type('app');
    expect(names('Worktrees')).toEqual(['main', 'feature/login', 'detached deadbee']);
    expect(container.querySelector('.palette [role="option"][aria-label="main, app, shown, current"]')).not.toBeNull();
    for (const text of ['clones', 'shown', 'current', 'gone']) {
      await type(text);
      expect(groups()).not.toContain('Worktrees');
    }
    await type('deadbee');
    expect(names('Worktrees')).toEqual(['detached deadbee']);
  });

  it('shows no group with one available worktree or outside a repository', async () => {
    await mount();
    await openSession();
    for (const read of [ok([OWN, MISSING]), async (): Promise<WorktreesSnapshotDto> => ({ state: 'no-repo', message: null, entries: [] })]) {
      worktrees = read;
      await openPalette();
      await type('main');
      expect(groups()).not.toContain('Worktrees');
      await act(async () => {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      });
      await settle();
    }
  });

  it('opens Changes from a hidden pane, announces once, focuses the pane and changes no shell', async () => {
    await mount();
    await openSession();
    expect(container.querySelector('.side-pane')).toBeNull();
    await openPalette();
    await type('login');
    await enter();
    await settle(120);
    expect(selectedTab()).toBe('Changes');
    expect(container.querySelector('.worktree-foreign')?.textContent).toContain('feature/login');
    expect(changesCalls.some((args) => args.includes(LINKED.path))).toBe(true);
    expect(announcements('Showing worktree feature/login')).toBe(1);
    expect(document.activeElement?.closest('.side-pane')).not.toBeNull();
    expect(shellCalls).toBe(0);
  });

  it.each([
    ['files', 'Files'],
    ['shell', 'Terminal'],
    ['worktrees', 'Changes'],
    ['artifacts', 'Changes'],
  ] as const)('from a shown %s pane shows %s', async (kind, tab) => {
    layout = { ...layout, kind, shellShown: true };
    // jsdom has no xterm: the Terminal case is checked up to the tab.
    await mount();
    await openSession();
    await openPalette();
    await type('login');
    await enter();
    expect(selectedTab()).toBe(tab);
    expect(document.activeElement?.closest('.side-pane')).not.toBeNull();
  });

  it('returns to the session directory when its own worktree is chosen', async () => {
    await mount();
    await openSession();
    await openPalette();
    await type('login');
    await enter();
    await openPalette();
    await type('main');
    await enter();
    await settle(120);
    expect(container.querySelector('.worktree-foreign')).toBeNull();
  });

  it('keeps sessions and actions usable after a failed read, shows the error only for a query and reads again on Retry', async () => {
    await mount();
    await openSession();
    worktrees = async () => ({ state: 'error', message: 'boom', entries: [] });
    await openPalette();
    expect(container.querySelector('.palette [role="alert"]')).toBeNull();
    await type('settings');
    expect(names()).toContain('Settings');
    const retry = container.querySelector<HTMLButtonElement>('.palette__retry');
    worktrees = ok([OWN, LINKED]);
    await act(async () => retry?.click());
    await settle();
    await type('login');
    expect(names('Worktrees')).toEqual(['feature/login']);
  });
});
