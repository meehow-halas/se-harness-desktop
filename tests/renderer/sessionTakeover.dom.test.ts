// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectsView } from '../../src/renderer/projects/ProjectsView';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { isMacPlatform } from '../../src/renderer/terminal/chords';
import { layoutKey } from '../../src/renderer/shells/sessionLayout';
import * as view from '../../src/renderer/worktrees/viewState';
import type { ProjectDto, SessionDto, WorkspaceDto } from '../../src/shared/api';

// DOM test (091): a session created from an open session view takes over its side pane layout and, in the same
// directory, its expansion; the harness keeps the focus.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const shop = { id: 'p1', name: 'Shop', harnessProfileId: 'h1', directory: '/repo/shop' } as unknown as ProjectDto;
const backend = { id: 'w1', projectId: 'p1', name: 'Backend', harnessProfileId: 'h1', directory: null, x: 0, y: 0, width: 784, height: 224, directoryMissing: false } as WorkspaceDto;
const other = { id: 'p2', name: 'Other', harnessProfileId: 'h1', directory: '/repo/shop' } as unknown as ProjectDto;
const ops = { ...backend, id: 'w2', projectId: 'p2', name: 'Ops' } as WorkspaceDto;
const sessionRow = (id: string, name: string, directory: string | null): SessionDto =>
  ({ id, workspaceId: 'w1', harnessProfileId: 'h1', name, directory, status: 'running', exitCode: null, createdAt: '2026-12-01T00:00:00.000Z', endedAt: null }) as SessionDto;

let root: Root | null = null;
let container: HTMLDivElement;
let stored: Map<string, unknown>;
let sessions: SessionDto[];
// The directory the next started session gets; null is the workspace's.
let startDirectory: string | null;
// The harness and shell attach of the new session wait until the test lets them through.
let attachHarness: () => void;
let attachShell: () => void;
let unsavable: string | null;

function gate(): { wait: Promise<void>; open: () => void } {
  let open = (): void => undefined;
  const wait = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { wait, open };
}

function stubSeh(): unknown {
  const harness = gate();
  const shell = gate();
  attachHarness = harness.open;
  attachShell = shell.open;
  const handlers: Record<string, Record<string, (...args: never[]) => unknown>> = {
    projects: { list: async () => [shop, other], listWorkspaces: async (id: string) => (id === 'p2' ? [ops] : [backend]), archivedList: async () => [], archiveList: async () => [] },
    sessions: {
      list: async (workspaceId: string) => sessions.filter((s) => s.workspaceId === workspaceId),
      hookStatuses: async () => [],
      thumbnails: async () => ({}),
      start: async (input: { workspaceId: string }) => {
        const created = { ...sessionRow('s2', 'new-task', startDirectory), workspaceId: input.workspaceId };
        sessions = [...sessions, created];
        return created;
      },
      open: async (id: string) => {
        if (id === 's2') await harness.wait;
      },
    },
    openShells: {
      open: async (scope: { id: string }) => {
        if (scope.id === 's2') await shell.wait;
        return {};
      },
    },
    harness: { list: async () => [{ id: 'h1', name: 'Claude', resolvedPath: '/bin/claude', enabled: true }] },
    status: { summary: async () => ({ workspaces: {}, projects: {}, unread: [] }), setVisibility: async () => undefined },
    costs: { summary: async (id: string) => ({ projectId: id, project: null, workspaces: {}, sessions: {} }) },
    uiState: { get: async (key: string, fallback?: unknown) => (key === 'projects.selected' ? { kind: 'project', id: 'p1' } : key === 'projects.expanded' ? ['p1', 'p2'] : key === 'projects.expandedWorkspaces' ? ['w1'] : fallback), set: async () => undefined },
    settings: {
      get: async (key: string, fallback?: unknown) => stored.get(key) ?? fallback,
      set: async (key: string, value: unknown) => {
        if (key === unsavable) throw new Error('disk full.');
        stored.set(key, value);
      },
    },
    app: { accessibilityEnabled: async () => false, takeOpenRequest: async () => null, startupReport: async () => null },
    files: { list: async () => [] },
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

let bodyWidth = 1200;
class NoopObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): [] {
    return [];
  }
}

beforeEach(() => {
  vi.stubGlobal('IntersectionObserver', NoopObserver);
  vi.stubGlobal('ResizeObserver', NoopObserver);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false }));
  bodyWidth = 1200;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ width: bodyWidth, height: 600, top: 0, left: 0, right: bodyWidth, bottom: 600, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect);
  stored = new Map();
  sessions = [sessionRow('s1', 'owner-task', null)];
  startDirectory = null;
  unsavable = null;
  (window as unknown as { seh: unknown }).seh = stubSeh();
  container = document.createElement('div');
  document.body.appendChild(container);
  view.setFilesFolders('session:s1', ['src']);
  view.setArtifactsFolders('session:s1', ['docs']);
  view.setChangesExpanded('session:s1', ['src/app.ts']);
  view.setFilesFolders('session:s2', []);
  view.setArtifactsFolders('session:s2', []);
  view.setChangesExpanded('session:s2', []);
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete (window as unknown as { seh?: unknown }).seh;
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

async function pick(label: string, option: string): Promise<void> {
  await press(button('Search'));
  const field = container.ownerDocument.querySelector<HTMLInputElement>('input[role="combobox"]');
  if (field === null) throw new Error('palette did not open');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, label);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle();
  const row = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.querySelector('.palette__name')?.textContent === option);
  if (row === undefined) throw new Error(`no ${option} row`);
  await press(row);
}

async function start(layout: Record<string, unknown>): Promise<void> {
  stored.set(layoutKey('s1'), layout);
  root = createRoot(container);
  await act(async () => root?.render(createElement(ToastProvider, null, createElement(ProjectsView))));
  await settle();
}

// Cmd on macOS; on Linux Ctrl+Shift, except the close-view chord, which has no Shift.
async function chord(code: string): Promise<void> {
  await act(async () => {
    (document.activeElement ?? window).dispatchEvent(new KeyboardEvent('keydown', { code, ...(isMacPlatform() ? { metaKey: true } : { ctrlKey: true, shiftKey: code !== 'KeyW' }), bubbles: true, cancelable: true }));
  });
  await settle();
}

async function releaseAttach(open: () => void): Promise<void> {
  await act(async () => open());
  await settle();
}

const inHarness = () => document.activeElement?.closest('.open-view__session') != null;
const shown = () => container.querySelector('.side-pane') !== null;
const layout = (patch: Record<string, unknown> = {}) => ({ mode: 'split', modeOwn: true, kind: 'shell', shellWidthPct: 37, shellShown: true, ...patch });

const paths = [
  ['quick start', async () => chord('KeyN')],
  [
    'New session dialog',
    async () => {
      await pick('New session', 'New session...');
      const submit = [...document.querySelectorAll<HTMLButtonElement>('[role="dialog"] button[type="submit"]')][0];
      await press(submit);
    },
  ],
] as const;

describe.each(paths)('a session created from a session view (091, %s)', (_name, create) => {
  it('takes over the pane and expansion, and the harness keeps focus while the Terminal tab loads', async () => {
    await start(layout());
    await pick('owner-task', 'owner-task');
    await create();
    expect(stored.get(layoutKey('s2'))).toEqual(layout());
    expect(container.querySelector('.side-pane--split')).not.toBeNull();
    await releaseAttach(attachHarness);
    expect(inHarness()).toBe(true);
    await releaseAttach(attachShell);
    expect(inHarness()).toBe(true);
    expect(view.filesViewState('session:s2').folders).toEqual(['src']);
    expect(view.artifactsViewState('session:s2').folders).toEqual(['docs']);
    expect(view.changesExpanded('session:s2')).toEqual(['src/app.ts']);
    expect(stored.get(layoutKey('s1'))).toEqual(layout());
    // The close-view chord leaves the session view; it does not only hide the pane.
    await chord('KeyW');
    expect(container.querySelector('.open-view')).toBeNull();
  });
});

describe('a session created from a session view (091)', () => {
  async function created(source: Record<string, unknown>): Promise<void> {
    await start(source);
    await pick('owner-task', 'owner-task');
    await chord('KeyN');
  }

  // Entering a full-view session starts on the harness (029), so the source pane is shown with its chord first.
  it('gives a new session from a full-view pane the Split layout', async () => {
    await start(layout({ mode: 'replace', kind: 'files', shellShown: false }));
    await pick('owner-task', 'owner-task');
    await chord('KeyE');
    expect(container.querySelector('.side-pane--full')).not.toBeNull();
    await chord('KeyN');
    expect(container.querySelector('.side-pane--split')).not.toBeNull();
    expect(stored.get(layoutKey('s2'))).toEqual(layout({ kind: 'files' }));
  });

  it('keeps a hidden pane hidden, with its tab, mode and width', async () => {
    const source = layout({ kind: 'changes', shellShown: false });
    await created(source);
    expect(shown()).toBe(false);
    expect(stored.get(layoutKey('s2'))).toEqual(source);
  });

  it('hides the pane when the window cannot hold Split', async () => {
    bodyWidth = 500;
    await created(layout({ kind: 'files' }));
    expect(shown()).toBe(false);
    expect(stored.get(layoutKey('s2'))).toEqual(layout({ kind: 'files', shellShown: false }));
  });

  it('takes no expansion over in another directory', async () => {
    startDirectory = '/repo/other';
    await created(layout({ kind: 'files' }));
    expect(view.filesViewState('session:s2').folders).toEqual([]);
    expect(view.artifactsViewState('session:s2').folders).toEqual([]);
    expect(view.changesExpanded('session:s2')).toEqual([]);
  });

  // The other project's "New session…" selects that project first, so the source's workspace is no longer on the canvas.
  it('takes the expansion over to a session of another project in the same directory', async () => {
    await start(layout({ kind: 'files' }));
    // Opened from the sidebar row: the palette, which reads every project, is never opened.
    await press([...container.querySelectorAll<HTMLElement>('[role="treeitem"]')].reverse().find((t) => t.textContent?.includes('owner-task')));
    expect(container.querySelector('.open-view')).not.toBeNull();
    await press(container.querySelector<HTMLElement>('button[aria-label*="Ops"][aria-haspopup]') ?? undefined);
    await press([...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((i) => i.textContent?.startsWith('New session')));
    await press(document.querySelector<HTMLButtonElement>('[role="dialog"] button[type="submit"]') ?? undefined);
    expect(stored.get(layoutKey('s2'))).toEqual(layout({ kind: 'files' }));
    expect(view.filesViewState('session:s2').folders).toEqual(['src']);
    expect(view.artifactsViewState('session:s2').folders).toEqual(['docs']);
    expect(view.changesExpanded('session:s2')).toEqual(['src/app.ts']);
  });

  it('keeps the harness focus also when the Terminal tab attaches first', async () => {
    await created(layout());
    await releaseAttach(attachShell);
    await releaseAttach(attachHarness);
    expect(inHarness()).toBe(true);
  });

  it('leaves focus where the user moved it while the view was loading', async () => {
    await created(layout({ kind: 'files' }));
    const back = button('Back to canvas');
    await act(async () => {
      back?.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      back?.focus();
    });
    await releaseAttach(attachHarness);
    expect(document.activeElement).toBe(back);
  });

  it('writes no layout when no session view is open', async () => {
    await start(layout());
    await chord('KeyN');
    expect(container.querySelector('.open-view')).not.toBeNull();
    expect(stored.get(layoutKey('s2'))).toBeUndefined();
    expect(view.filesViewState('session:s2').folders).toEqual([]);
  });

  it('reports a layout that cannot be saved and still opens the session', async () => {
    await start(layout({ kind: 'files' }));
    await pick('owner-task', 'owner-task');
    unsavable = layoutKey('s2');
    await chord('KeyN');
    expect([...document.body.querySelectorAll('.toast__text')].map((n) => n.textContent)).toEqual(['Could not save the shell layout. disk full']);
    expect(container.querySelector('.open-view')?.textContent).toContain('new-task');
  });

  it('lets the Terminal tab take focus when shown after a hidden-pane creation', async () => {
    await created(layout({ shellShown: false }));
    await releaseAttach(attachHarness);
    await chord(isMacPlatform() ? 'KeyJ' : 'KeyT');
    await releaseAttach(attachShell);
    expect(document.activeElement?.closest('.side-pane')).not.toBeNull();
  });
});
