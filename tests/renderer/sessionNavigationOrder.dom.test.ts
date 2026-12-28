// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectsView } from '../../src/renderer/projects/ProjectsView';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { isMacPlatform } from '../../src/renderer/terminal/chords';
import type { ProjectDto, SessionDto, WorkspaceDto } from '../../src/shared/api';

// DOM test (119): next / previous, next needing input and the archive neighbour and focus follow the tile order (newest
// first), while the store hands the sessions out oldest first.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const shop = { id: 'p1', name: 'Shop', harnessProfileId: 'h1', directory: null } as unknown as ProjectDto;
const backend = { id: 'w1', projectId: 'p1', name: 'Backend', harnessProfileId: 'h1', directory: null, x: 0, y: 0, width: 784, height: 224, directoryMissing: false } as WorkspaceDto;
const make = (id: string, day: number): SessionDto =>
  ({ id, workspaceId: 'w1', harnessProfileId: 'h1', name: `task-${id}`, status: 'running', exitCode: null, createdAt: `2026-12-0${day}T00:00:00.000Z`, endedAt: null }) as SessionDto;

let stored: SessionDto[];
let waiting: string[];
let changed: Array<() => void>;
const uiSet = vi.fn(async (_key: string, _value: unknown) => undefined);
let root: Root | null = null;
let container: HTMLDivElement;

function stubSeh(): unknown {
  const handlers: Record<string, Record<string, (...args: never[]) => unknown>> = {
    projects: { list: async () => [shop], listWorkspaces: async () => [backend], archivedList: async () => [], archiveList: async () => [] },
    sessions: {
      list: async () => stored,
      hookStatuses: async () => waiting.map((sessionId) => ({ sessionId, status: 'needs_input' })),
      thumbnails: async () => ({}),
      onChanged: (listener: never) => {
        changed.push(listener);
        return () => undefined;
      },
      archive: async (id: never) => {
        stored = stored.filter((s) => s.id !== id);
      },
    },
    harness: { list: async () => [{ id: 'h1', name: 'Claude' }] },
    status: { summary: async () => ({ workspaces: {}, projects: {}, unread: [] }), setVisibility: async () => undefined },
    costs: { summary: async (id: never) => ({ projectId: id, project: null, workspaces: {}, sessions: {} }) },
    uiState: { get: async (key: never, fallback?: never) => (key === 'projects.selected' ? { kind: 'project', id: 'p1' } : key === 'projects.expanded' ? ['p1'] : key === 'projects.expandedWorkspaces' ? ['w1'] : fallback), set: uiSet },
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

beforeEach(async () => {
  vi.stubGlobal('IntersectionObserver', NoopObserver);
  vi.stubGlobal('ResizeObserver', NoopObserver);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false }));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1200, height: 600, top: 0, left: 0, right: 1200, bottom: 600, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
  stored = [make('a', 1), make('b', 2), make('c', 3)];
  waiting = [];
  changed = [];
  uiSet.mockClear();
  (window as unknown as { seh: unknown }).seh = stubSeh();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root?.render(createElement(ToastProvider, null, createElement(ProjectsView))));
  await settle();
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

async function chord(code: string, mods: { ctrl?: boolean; shift?: boolean; primary?: boolean }): Promise<void> {
  const mac = isMacPlatform();
  await act(async () => {
    window.dispatchEvent(
      new KeyboardEvent('keydown', {
        code,
        key: code === 'Tab' ? 'Tab' : code.slice(-1).toLowerCase(),
        ctrlKey: mods.ctrl === true || (mods.primary === true && !mac),
        metaKey: mods.primary === true && mac,
        shiftKey: mods.shift === true,
        bubbles: true,
        cancelable: true,
      }),
    );
  });
  await settle();
}

const next = () => chord('Tab', { ctrl: true });
const previous = () => chord('Tab', { ctrl: true, shift: true });
const needsInput = () => chord('KeyJ', { primary: true, shift: true });
const toCanvas = () => chord('KeyW', { primary: true });
const opened = (): string | null => container.querySelector('.open-view__name')?.textContent ?? null;
const tile = (id: string) => container.querySelector<HTMLButtonElement>(`[data-session-id="${id}"] .session-tile__open`);

async function click(el: HTMLElement | null | undefined): Promise<void> {
  if (!el) throw new Error('the element to press is not rendered');
  await act(async () => el.click());
  await settle();
}

async function archiveOpen(): Promise<void> {
  await chord('KeyW', { primary: true, shift: true });
  await click([...document.body.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Archive session'));
}

describe('session navigation order (119)', () => {
  it('next and previous follow the tiles and wrap', async () => {
    await click(tile('b'));
    await next();
    expect(opened()).toBe('task-a');
    await next();
    expect(opened()).toBe('task-c');
    await previous();
    expect(opened()).toBe('task-a');
    await previous();
    expect(opened()).toBe('task-b');
    await previous();
    expect(opened()).toBe('task-c');
  });

  it('from the canvas next opens the first tile and previous the last', async () => {
    await next();
    expect(opened()).toBe('task-c');
    await toCanvas();
    expect(opened()).toBeNull();
    await previous();
    expect(opened()).toBe('task-a');
  });

  it('next needing input visits the waiting sessions in tile order', async () => {
    waiting = ['a', 'b', 'c'];
    for (const name of ['task-c', 'task-b', 'task-a', 'task-c']) {
      await needsInput();
      expect(opened()).toBe(name);
    }
  });

  it('archiving the open middle session opens the tile before it', async () => {
    await click(tile('b'));
    await archiveOpen();
    expect(opened()).toBe('task-c');
  });

  it('archiving the open first session opens the tile after it', async () => {
    await click(tile('c'));
    await archiveOpen();
    expect(opened()).toBe('task-b');
  });

  it('archiving from the canvas focuses the next tile', async () => {
    const menu = container.querySelector<HTMLButtonElement>('[data-session-id="b"] [aria-haspopup="menu"]');
    await click(menu);
    await click([...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((i) => i.textContent?.includes('Archive session')));
    await click([...document.body.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Archive session'));
    expect(document.activeElement).toBe(tile('a'));
  });
});

// Return to canvas (119). jsdom has no layout: a tile's screen rectangle follows its place in the DOM, one column per
// tile in a 1200 px wide canvas, so the third tile is outside it.
describe('return to canvas after the tiles were reordered (119)', () => {
  beforeEach(() => {
    vi.mocked(HTMLElement.prototype.getBoundingClientRect).mockImplementation(function (this: HTMLElement) {
      const index = this.matches('article.session-tile') ? [...container.querySelectorAll('article.session-tile')].indexOf(this) : -1;
      const box = index < 0 ? { left: 0, top: 0, width: 1200, height: 600 } : { left: 100 + index * 600, top: 100, width: 240, height: 152 };
      return { ...box, right: box.left + box.width, bottom: box.top + box.height, x: box.left, y: box.top, toJSON: () => box } as DOMRect;
    });
  });

  const views = () => uiSet.mock.calls.filter((c) => c[0] === 'canvas.view.p1').map((c) => c[1]);
  const back = () => click(container.querySelector<HTMLButtonElement>('button[aria-label="Back to canvas"]'));

  async function sessionAppears(): Promise<void> {
    stored = [...stored, make('d', 4)];
    await act(async () => changed.forEach((listener) => listener()));
    await settle();
  }

  it('leaves the view where it was for a tile that did not move, also when it is not fully visible', async () => {
    await click(tile('a'));
    const before = views();
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    await back();
    expect(views()).toEqual(before);
    expect(document.activeElement).toBe(tile('a'));
    expect(focus.mock.calls.at(-1)?.[0]).toEqual({ preventScroll: true });
  });

  it('keeps the view after an action from the open view\'s own menu', async () => {
    await click(tile('a'));
    const before = views();
    await click(container.querySelector<HTMLButtonElement>('.open-view [aria-haspopup="menu"][aria-label^="Session actions"]'));
    await click([...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((i) => i.textContent?.includes('Search history')));
    await back();
    expect(views()).toEqual(before);
  });

  it('keeps the view after a cancelled dialog from another session\'s sidebar row', async () => {
    await click(tile('a'));
    const before = views();
    const row = [...container.querySelectorAll<HTMLElement>('[data-tree-id]')].find((r) => r.textContent?.includes('task-b'));
    await act(async () => {
      row?.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true }));
    });
    await settle();
    await click([...document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((i) => i.textContent?.includes('Rename')));
    await click([...document.body.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Cancel'));
    await back();
    expect(views()).toEqual(before);
  });

  it('pans to a tile that a new session pushed out of view, at the same zoom', async () => {
    await click(tile('b'));
    const before = views();
    await sessionAppears();
    await back();
    expect(views().length).toBeGreaterThan(before.length);
    expect(views().at(-1)).toMatchObject({ zoom: 100 });
    expect(document.activeElement).toBe(tile('b'));
  });

  it('neither pans nor moves focus when a session started elsewhere appears on the canvas', async () => {
    tile('a')?.focus();
    const before = views();
    await sessionAppears();
    expect(tile('d')).not.toBeNull();
    expect(views()).toEqual(before);
    expect(document.activeElement).toBe(tile('a'));
  });

  it('does not pan to a tile that moved but is still fully visible', async () => {
    await click(tile('c'));
    const before = views();
    await sessionAppears();
    await back();
    expect(views()).toEqual(before);
  });
});
