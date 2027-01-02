// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TreeStatus } from '../../src/renderer/status/TreeStatus';
import { ProjectsView } from '../../src/renderer/projects/ProjectsView';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { isMacPlatform } from '../../src/renderer/terminal/chords';
import type { ProjectDto, SessionDto, WorkspaceDto } from '../../src/shared/api';

// DOM test (135): the visit numbers in the sidebar and the palette, over two projects.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const project = (id: string, name: string): ProjectDto => ({ id, name, harnessProfileId: 'h1', directory: null }) as unknown as ProjectDto;
const workspace = (id: string, projectId: string, x: number): WorkspaceDto =>
  ({ id, projectId, name: `ws-${id}`, harnessProfileId: 'h1', directory: null, x, y: 0, width: 784, height: 224, directoryMissing: false }) as WorkspaceDto;
const session = (id: string, workspaceId: string, day: number): SessionDto =>
  ({ id, workspaceId, harnessProfileId: 'h1', name: `task-${id}`, status: 'running', exitCode: null, createdAt: `2026-12-0${day}T00:00:00.000Z`, endedAt: null }) as SessionDto;

const VISITS = 'sessions.visited';
const visit = (sessionId: string, workspaceId: string) => ({ sessionId, workspaceId });

let workspaces: Record<string, WorkspaceDto[]>;
let sessions: Record<string, SessionDto[]>;
let state: Record<string, unknown>;
let broken: Set<string>;
let historyFails: boolean;
let changed: Array<() => void>;
let root: Root | null = null;
let container: HTMLDivElement;

function stubSeh(): unknown {
  const handlers: Record<string, Record<string, (...args: never[]) => unknown>> = {
    projects: {
      list: async () => [project('p1', 'Shop'), project('p2', 'Blog')],
      listWorkspaces: async (id: string) => workspaces[id] ?? [],
      archivedList: async () => [],
      archiveList: async () => [],
    },
    sessions: {
      list: async (id: string) => {
        if (broken.has(id)) throw new Error('unreadable');
        return sessions[id] ?? [];
      },
      hookStatuses: async () => [],
      thumbnails: async () => ({}),
      onChanged: (listener: () => void) => {
        changed.push(listener);
        return () => undefined;
      },
    },
    harness: { list: async () => [{ id: 'h1', name: 'Claude' }] },
    status: { summary: async () => ({ workspaces: {}, projects: {}, unread: [] }), setVisibility: async () => undefined },
    costs: { summary: async (id: string) => ({ projectId: id, project: null, workspaces: {}, sessions: {} }) },
    uiState: {
      get: async (key: string, fallback?: unknown) => {
        if (key === VISITS && historyFails) throw new Error('unreadable');
        return key in state ? state[key] : fallback;
      },
      set: async (key: string, value: unknown) => {
        state[key] = value;
      },
    },
    settings: { get: async (_key: never, fallback?: never) => fallback, set: async () => undefined },
    app: { accessibilityEnabled: async () => false, takeOpenRequest: async () => null, startupReport: async () => null },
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
  vi.stubGlobal('IntersectionObserver', NoopObserver);
  vi.stubGlobal('ResizeObserver', NoopObserver);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false }));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1200, height: 600, top: 0, left: 0, right: 1200, bottom: 600, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
  workspaces = { p1: [workspace('w1', 'p1', 0), workspace('w3', 'p1', 800)], p2: [workspace('w2', 'p2', 0)] };
  // c is the newest by creation and activity and never visited unless a test says so.
  sessions = { w1: [session('a', 'w1', 1), session('b', 'w1', 2)], w3: [session('c', 'w3', 9)], w2: [session('d', 'w2', 4), session('e', 'w2', 5)] };
  state = { 'projects.selected': { kind: 'project', id: 'p1' }, 'projects.expanded': ['p1', 'p2'], 'projects.expandedWorkspaces': ['w1', 'w2', 'w3'] };
  broken = new Set();
  historyFails = false;
  changed = [];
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
  for (let i = 0; i < 8; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
  }
}

async function start(): Promise<void> {
  (window as unknown as { seh: unknown }).seh = stubSeh();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root?.render(createElement(ToastProvider, null, createElement(ProjectsView))));
  await settle();
}

async function restart(): Promise<void> {
  act(() => root?.unmount());
  root = null;
  container.remove();
  await start();
}

const node = (key: string) => container.querySelector<HTMLElement>(`[data-tree-id="${key}"]`);
const rowOf = (key: string) => node(key)?.closest('.tree-node') ?? null;
const number = (key: string): string | null => rowOf(key)?.querySelector('.visit-mark')?.textContent ?? null;
const numbers = (): Record<string, string> =>
  Object.fromEntries(['a', 'b', 'c', 'd', 'e'].flatMap((id) => (number(`s:${id}`) === null ? [] : [[id, number(`s:${id}`)!]])));
const description = (key: string): string => document.getElementById(node(key)?.getAttribute('aria-describedby') ?? '')?.textContent ?? '';

async function click(el: HTMLElement | null | undefined): Promise<void> {
  if (!el) throw new Error('the element to press is not rendered');
  await act(async () => el.click());
  await settle();
}

// Opens a session from its tree row and sends input to it, so it is visited at once.
async function visitSession(id: string): Promise<void> {
  await click(node(`s:${id}`));
  await act(async () => void container.querySelector('.terminal-view__xterm')?.dispatchEvent(new Event('paste', { bubbles: true })));
  await settle();
}

async function chord(code: string, shift = false): Promise<void> {
  const mac = isMacPlatform();
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code.slice(-1).toLowerCase(), ctrlKey: !mac, metaKey: mac, shiftKey: shift, bubbles: true, cancelable: true }));
  });
  await settle();
}
const toCanvas = () => chord('KeyW');

async function sessionsChanged(): Promise<void> {
  await act(async () => changed.forEach((listener) => listener()));
  await settle();
}

describe('visit numbers in the sidebar (135)', () => {
  it('numbers the sessions visited before the open one, across projects', async () => {
    await start();
    expect(numbers()).toEqual({});
    for (const id of ['a', 'd', 'b', 'e']) await visitSession(id);
    expect(numbers()).toEqual({ b: '1', d: '2', a: '3' });
    await toCanvas();
    expect(numbers()).toEqual({ e: '1', b: '2', d: '3' });
    await visitSession('a');
    await visitSession('b');
    expect(numbers()).toEqual({ a: '1', e: '2', d: '3' });
    expect((state[VISITS] as { sessionId: string }[]).map((v) => v.sessionId)).toEqual(['b', 'a', 'e', 'd']);
  });

  it('draws the mark instead of the level icon and says it in the description', async () => {
    state[VISITS] = [visit('a', 'w1'), visit('d', 'w2')];
    await start();
    const slot = rowOf('s:a')!.querySelector('.tree-chevron-slot')!;
    expect(slot.querySelector('[data-icon="terminal"]')).toBeNull();
    const mark = slot.querySelector('.visit-mark')!;
    expect([mark.textContent, mark.getAttribute('title'), mark.getAttribute('aria-hidden')]).toEqual(['1', 'Previously visited, 1', 'true']);
    expect(mark.classList.contains('visit-mark--first')).toBe(true);
    expect(rowOf('s:d')!.querySelector('.visit-mark')!.classList.contains('visit-mark--first')).toBe(false);
    expect(rowOf('s:b')!.querySelector('[data-icon="terminal"]')).not.toBeNull();
    expect(description('s:a')).toMatch(/, previously visited, 1$/);
    expect(description('s:b')).not.toContain('visited');
  });

  it('shows the lowest hidden number on the outermost collapsed row', async () => {
    state[VISITS] = [visit('c', 'w3'), visit('a', 'w1'), visit('b', 'w1')];
    state['projects.expandedWorkspaces'] = [];
    await start();
    expect([number('w:w3'), number('w:w1'), number('p:p1'), number('p:p2')]).toEqual(['1', '2', null, null]);
    expect(description('w:w1')).toMatch(/ · previously visited, 2$/);
    expect(node('w:w1')!.querySelector('.tree-name + .visit-mark')).not.toBeNull();
    await click(rowOf('w:w1')!.querySelector<HTMLElement>('.tree-chevron'));
    expect([number('w:w1'), number('s:a'), number('s:b')]).toEqual([null, '2', '3']);
  });

  it('marks a collapsed project that was never expanded', async () => {
    state[VISITS] = [visit('d', 'w2'), visit('a', 'w1')];
    state['projects.expanded'] = ['p1'];
    await start();
    expect(number('p:p2')).toBe('1');
    expect(description('p:p2')).toMatch(/ · previously visited, 1$/);
    expect(number('s:a')).toBe('2');
  });

  it('moves the next ones up when a session is archived or its workspace goes; an ended one keeps its number', async () => {
    state[VISITS] = [visit('a', 'w1'), visit('c', 'w3'), visit('d', 'w2'), visit('b', 'w1')];
    await start();
    expect(numbers()).toEqual({ a: '1', c: '2', d: '3' });
    sessions.w1 = [{ ...sessions.w1![0]!, status: 'exited', exitCode: 0 }, sessions.w1![1]!];
    await sessionsChanged();
    expect(numbers()).toEqual({ a: '1', c: '2', d: '3' });
    sessions.w1 = [sessions.w1![1]!];
    await sessionsChanged();
    expect(numbers()).toEqual({ c: '1', d: '2', b: '3' });
    workspaces.p1 = [workspaces.p1![0]!];
    await restart();
    expect(numbers()).toEqual({ d: '1', b: '2' });
  });

  it('keeps the numbers over a restart', async () => {
    await start();
    for (const id of ['a', 'd', 'b']) await visitSession(id);
    await restart();
    expect(numbers()).toEqual({ b: '1', d: '2', a: '3' });
  });

  it('works without marks on a stored value of the wrong shape, and marks later visits after a failed read', async () => {
    state[VISITS] = { sessionId: 'a' };
    await start();
    expect(numbers()).toEqual({});
    historyFails = true;
    await restart();
    await visitSession('a');
    await toCanvas();
    expect(numbers()).toEqual({ a: '1' });
  });

  it('hides only the marks of a workspace whose sessions cannot be read, without renumbering', async () => {
    state[VISITS] = [visit('gone', 'w1'), visit('d', 'w2'), visit('a', 'w1')];
    broken.add('w2');
    state['projects.expanded'] = ['p1'];
    await start();
    expect(number('s:a')).toBe('2');
    expect(number('p:p2')).toBeNull();
  });
});

const openPalette = () => click(container.querySelector<HTMLElement>('.tree-header__actions button'));
const options = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')];
const inGroup = (group: string) => [...document.querySelectorAll<HTMLElement>(`[role="group"][aria-label="${group}"] [role="option"]`)];
const nameOf = (row: HTMLElement) => row.querySelector('.palette__name')?.textContent ?? '';
const markOf = (row: HTMLElement) => row.querySelector('.visit-mark')?.textContent ?? '-';
const rows = (group: string) => inGroup(group).map((row) => `${nameOf(row)} ${markOf(row)}`);

async function press(key: string): Promise<void> {
  await act(async () => void document.querySelector('.palette input')?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })));
  await settle();
}

async function type(text: string): Promise<void> {
  const input = document.querySelector<HTMLInputElement>('.palette input')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await settle();
}

describe('visit numbers in the palette (135)', () => {
  it('lists visited sessions first in history order, then the others by activity, with the sidebar numbers', async () => {
    state[VISITS] = [visit('a', 'w1'), visit('d', 'w2')];
    sessions.w1 = [{ ...sessions.w1![0]!, status: 'exited', exitCode: 0 }, sessions.w1![1]!];
    await start();
    await openPalette();
    expect(rows('Recent sessions').slice(0, 5)).toEqual(['task-a 1', 'task-d 2', 'task-c -', 'task-e -', 'task-b -']);
    const first = inGroup('Recent sessions')[0]!;
    expect(first.getAttribute('aria-label')).toMatch(/, previously visited, 1$/);
    expect(first.getAttribute('title')).toBe('task-a — Shop / ws-w1');
    expect(inGroup('Recent sessions')[2]!.getAttribute('aria-label')).not.toContain('visited');
  });

  it('keeps the numbers in typed results without changing their order', async () => {
    state[VISITS] = [visit('b', 'w1'), visit('a', 'w1')];
    await start();
    await openPalette();
    await type('task-');
    expect(rows('Sessions')).toEqual(['task-a 2', 'task-b 1', 'task-c -', 'task-d -', 'task-e -']);
    expect(options().length).toBeGreaterThan(4);
  });

  it('opens the previously visited session with Enter from a session', async () => {
    await start();
    await visitSession('d');
    await visitSession('a');
    await openPalette();
    await press('Enter');
    expect(container.querySelector('.open-view__name')?.textContent).toBe('task-d');
  });
});

describe('a collapsed row with no status and no cost (135)', () => {
  it('is described by the mark text alone, without a tooltip', async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => root?.render(createElement(TreeStatus, { node: 'Workspace x', agg: undefined, loading: false, descId: 'd', visitText: 'previously visited, 3' })));
    expect(document.getElementById('d')?.textContent).toBe('previously visited, 3');
    expect(container.querySelector('[title]')).toBeNull();
  });
});
