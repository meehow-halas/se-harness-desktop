// @vitest-environment jsdom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectsView } from '../../src/renderer/projects/ProjectsView';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import type { ArchiveListGroupDto, ProjectDto, SessionDto, WorkspaceDto } from '../../src/shared/api';

// 022 wiring in the real ProjectsView: a palette result for a session, a workspace or an archived session of another
// project lands on the right place. Only the IPC boundary (window.seh) is stubbed.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const shop = { id: 'p1', name: 'Shop', harnessProfileId: 'h1', directory: null } as unknown as ProjectDto;
const lab = { id: 'p2', name: 'Lab', harnessProfileId: 'h1', directory: null } as unknown as ProjectDto;
const ws = (id: string, projectId: string, name: string, x: number, y: number): WorkspaceDto => ({
  id, projectId, name, harnessProfileId: 'h1', directory: null, x, y, width: 784, height: 224, directoryMissing: false,
});
const backend = ws('w1', 'p1', 'Backend', 0, 0);
const main = ws('w2', 'p2', 'Main', 1600, 800);
const session = (id: string, workspaceId: string, name: string, status: SessionDto['status']): SessionDto => ({
  id, workspaceId, harnessProfileId: 'h1', name, status, exitCode: null, createdAt: '2026-12-01T00:00:00.000Z', endedAt: null,
});
const sessionsOf: Record<string, SessionDto[]> = {
  w1: [session('s1', 'w1', 'shop-task', 'exited')],
  // Lost: the session view has no terminal (006 D15), so no xterm is needed in jsdom.
  w2: [session('s2', 'w2', 'lab-runner', 'lost')],
};
const archiveOf: Record<string, ArchiveListGroupDto[]> = {
  p1: [],
  p2: [{
    workspaceId: 'w2', workspaceName: 'Main', workspaceArchived: false, workspaceDeletedAt: null,
    sessions: [{ id: 'a1', name: 'old-spike', harnessName: 'H', status: 'exited', exitCode: 0, archived: true, deletedAt: null, endedAt: '2026-12-01T00:00:00.000Z' }],
  }],
};

let root: Root | null = null;
let container: HTMLDivElement;
let uiSet: ReturnType<typeof vi.fn>;

// Every IPC namespace: listeners return an unsubscribe, other calls resolve to the given value or undefined.
function stubSeh(overrides: Record<string, Record<string, (...args: never[]) => unknown>>): unknown {
  return new Proxy({}, {
    get(_t, ns: string) {
      return new Proxy({}, {
        get(_u, method: string) {
          const own = overrides[ns]?.[method];
          if (own) return own;
          if (method.startsWith('on')) return () => () => undefined;
          return async () => undefined;
        },
      });
    },
  });
}

// Browser APIs jsdom lacks; the view only needs them to exist.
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
  container = document.createElement('div');
  document.body.appendChild(container);
  uiSet = vi.fn(async () => undefined);
  (window as unknown as { seh: unknown }).seh = stubSeh({
    projects: {
      list: async () => [shop, lab],
      listWorkspaces: async (id: string) => (id === 'p1' ? [backend] : [main]),
      archivedList: async () => [],
      archiveList: async (id: string) => archiveOf[id] ?? [],
      storedOutput: async () => ({ body: 'stored text', truncated: false, capturedAt: '2026-12-01T00:00:00.000Z' }),
    },
    sessions: {
      list: async (id: string) => sessionsOf[id] ?? [],
      hookStatuses: async () => [],
      thumbnails: async () => ({}),
    },
    harness: { list: async () => [{ id: 'h1', name: 'Claude' }] },
    status: { summary: async () => ({ workspaces: {}, projects: {}, unread: [] }), setVisibility: async () => undefined },
    costs: { summary: async (id: string) => ({ projectId: id, project: null, workspaces: {}, sessions: {} }) },
    uiState: {
      // The saved selection is the first project: the palette results below go to the other one.
      get: async (key: string, fallback?: unknown) => (key === 'projects.selected' ? { kind: 'project', id: 'p1' } : fallback),
      set: uiSet,
    },
    settings: { get: async (_key: string, fallback?: unknown) => fallback },
    app: { accessibilityEnabled: async () => false, takeOpenRequest: async () => null, startupReport: async () => null },
  });
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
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

// Waits (bounded) until the condition holds: focus moves in a frame callback after the canvas mounts.
async function waitFor(condition: () => boolean, tries = 100): Promise<void> {
  for (let i = 0; i < tries && !condition(); i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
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

async function pick(query: string, name: string): Promise<void> {
  const search = container.querySelector<HTMLButtonElement>('button[aria-label="Search"]');
  if (!search) throw new Error('no Search button');
  await act(async () => search.click());
  await settle();
  const field = container.querySelector<HTMLInputElement>('input[role="combobox"]');
  if (!field) throw new Error('palette did not open');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, query);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const row = [...container.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.querySelector('.palette__name')?.textContent === name);
  if (!row) throw new Error(`no row ${name}`);
  await act(async () => row.click());
  await settle();
}

// The last view written for a project (the canvas persists its view per project).
function savedView(projectId: string): { panX: number; panY: number; zoom: number } | undefined {
  const calls = uiSet.mock.calls.filter((c) => c[0] === `canvas.view.${projectId}`);
  return calls.at(-1)?.[1] as { panX: number; panY: number; zoom: number } | undefined;
}

describe('palette results in ProjectsView (022)', () => {
  it('a session of another project opens; Back to canvas shows that project and does not move its view (035 req. 8, 9)', async () => {
    await mount();
    const viewBeforeOpen = savedView('p2');
    await pick('lab-runner', 'lab-runner');
    expect(container.textContent).toContain('This session ended and has no live terminal.');
    const back = container.querySelector<HTMLButtonElement>('button[aria-label="Back to canvas"]');
    if (!back) throw new Error('no Back to canvas');
    expect(document.activeElement).toBe(back);
    await act(async () => back.click());
    await settle();
    // The canvas shows Lab's frame and its session tile.
    expect(container.querySelector('[data-workspace-id="w2"]')).not.toBeNull();
    expect(container.querySelector('[data-session-id="s2"]')).not.toBeNull();
    // Focus returns to the session's tile (006 D15).
    const focusedTile = (): string | null | undefined => document.activeElement?.closest('[data-session-id]')?.getAttribute('data-session-id');
    await waitFor(() => focusedTile() === 's2');
    expect(document.activeElement?.closest('[data-session-id]')?.getAttribute('data-session-id')).toBe('s2');
    // The palette no longer centres the frame. The view moves on return only when the tile is not fully visible; jsdom
    // has no layout (every rect is 0 px, so the tile counts as visible) and the pan maths is unit-tested in canvasView.
    expect(savedView('p2')).toEqual(viewBeforeOpen);
  });

  // Layout is not in jsdom: these stubs give the host, the tile and the frame their screen rectangles (035 req. 8).
  function stubRects(tile: { left: number; top: number; width: number; height: number }, frame: { left: number; top: number; width: number; height: number }) {
    return vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const box = (r: { left: number; top: number; width: number; height: number }) => ({ ...r, right: r.left + r.width, bottom: r.top + r.height, x: r.left, y: r.top, toJSON: () => r });
      if (this.matches('article.session-tile[data-session-id="s2"]')) return box(tile) as DOMRect;
      if (this.matches('[data-workspace-id="w2"]')) return box(frame) as DOMRect;
      return box({ left: 0, top: 0, width: 1000, height: 600 }) as DOMRect;
    });
  }

  it('palette opens pan on return only when the tile is partly outside the viewport (035 req. 8)', async () => {
    // Tile sticks out of the 1000 px wide viewport; the frame (400 x 224) fits, so it is centred with zoom unchanged.
    const spy = stubRects({ left: 1100, top: 100, width: 240, height: 152 }, { left: 900, top: 40, width: 400, height: 224 });
    try {
      await mount();
      await pick('lab-runner', 'lab-runner');
      const back = container.querySelector<HTMLButtonElement>('button[aria-label="Back to canvas"]');
      if (!back) throw new Error('no Back to canvas');
      await act(async () => back.click());
      await settle();
      await waitFor(() => savedView('p2') !== undefined);
      // Frame centre world (1100, 152) lands on the viewport centre (500, 300) at zoom 100.
      expect(savedView('p2')).toEqual({ panX: -600, panY: 148, zoom: 100 });
    } finally {
      spy.mockRestore();
    }
  });

  it('palette opens leave the view unchanged when the tile is fully visible (035 req. 8)', async () => {
    const spy = stubRects({ left: 100, top: 100, width: 240, height: 152 }, { left: 50, top: 40, width: 400, height: 224 });
    try {
      await mount();
      const viewBeforeOpen = savedView('p2');
      await pick('lab-runner', 'lab-runner');
      const back = container.querySelector<HTMLButtonElement>('button[aria-label="Back to canvas"]');
      if (!back) throw new Error('no Back to canvas');
      await act(async () => back.click());
      await settle();
      expect(savedView('p2')).toEqual(viewBeforeOpen);
    } finally {
      spy.mockRestore();
    }
  });

  it('a workspace of another project shows its canvas with that frame centred and focused', async () => {
    await mount();
    await pick('main', 'Main');
    expect(container.querySelector('[data-workspace-id="w2"]')).not.toBeNull();
    expect(document.activeElement?.getAttribute('data-workspace-id')).toBe('w2');
    const view = savedView('p2');
    const scale = (view?.zoom ?? 100) / 100;
    expect(view?.panX).toBeCloseTo(-(1600 + 784 / 2) * scale, 3);
    expect(view?.panY).toBeCloseTo(-(800 + 224 / 2) * scale, 3);
  });

  it('an archived session opens its project details on the Archive tab with the stored output', async () => {
    await mount();
    await pick('old-spike', 'old-spike');
    const archiveTab = container.querySelector('[role="tab"][aria-selected="true"]');
    expect(archiveTab?.textContent).toContain('Archive');
    // The stored output opens in a dialog, which renders in a portal (026 D5).
    expect(document.body.textContent).toContain('stored text');
  });
});
