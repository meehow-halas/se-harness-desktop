// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectsView } from '../../src/renderer/projects/ProjectsView';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import type { ProjectDto, SessionDto, WorkspaceDto } from '../../src/shared/api';

// DOM test (131): the sidebar's own order of projects and workspaces. Creation order, canvas order and the stored order
// all differ, and the two projects' workspace orders differ from each other.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const project = (id: string): ProjectDto => ({ id, name: `Project ${id}`, harnessProfileId: 'h1', directory: `/repos/${id}` }) as unknown as ProjectDto;
const workspace = (id: string, projectId: string, x: number): WorkspaceDto =>
  ({ id, projectId, name: `Space ${id}`, harnessProfileId: 'h1', directory: null, x, y: 0, width: 784, height: 224, directoryMissing: false }) as WorkspaceDto;
const session = (id: string, workspaceId: string, day: number): SessionDto =>
  ({ id, workspaceId, harnessProfileId: 'h1', name: `Session ${id}`, status: 'running', exitCode: null, createdAt: `2026-12-0${day}T10:00:00Z`, endedAt: null }) as SessionDto;

// Creation order A, B, C and 1, 2, 3; canvas order of A is 2, 3, 1.
const PROJECTS = ['a', 'b', 'c'].map(project);
const WORKSPACES: Record<string, WorkspaceDto[]> = {
  a: [workspace('a1', 'a', 1600), workspace('a2', 'a', 0), workspace('a3', 'a', 800)],
  b: [workspace('b1', 'b', 800), workspace('b2', 'b', 0)],
  c: [],
};
const SESSIONS: Record<string, SessionDto[]> = {
  a1: [session('s1', 'a1', 1), session('s1b', 'a1', 2)],
  a2: [session('s2', 'a2', 1)],
  a3: [session('s3', 'a3', 1)],
  b1: [session('s4', 'b1', 1)],
  b2: [session('s5', 'b2', 1)],
};
const STORED = { projects: ['c', 'a', 'b'], workspaces: { a: ['a3', 'a1', 'a2'], b: ['b2', 'b1'] } };
const ORDER_KEY = 'sidebar.order';

let root: Root | null = null;
let container: HTMLDivElement;
let stored: Map<string, unknown>;
let writes: Array<[string, unknown]>;
let failSave: boolean;
let failRead: boolean;
let archived: string[];

const counts = (needsInput: number) => ({ top: null, attention: 0, summary: '', counts: { needsInput, error: 0, unread: 0, working: 0, idle: 0, unknown: 0, exited: 0 } });
const waiting = ['s1', 's4'];

function stubSeh(): unknown {
  const handlers: Record<string, Record<string, (...args: never[]) => unknown>> = {
    projects: {
      list: async () => PROJECTS,
      listWorkspaces: async (id: never) => WORKSPACES[id as string].filter((w) => !archived.includes(w.id)),
      archiveWorkspace: async (id: never) => void archived.push(id as string),
      setGeometry: async (...args: never[]) => void writes.push(['geometry', args]),
      archivedList: async () => [],
      archiveList: async () => [],
    },
    sessions: {
      list: async (id: never) => SESSIONS[id as string] ?? [],
      hookStatuses: async () => waiting.map((sessionId) => ({ sessionId, status: 'needs_input', at: 1, annotation: null })),
      thumbnails: async () => ({}),
    },
    harness: { list: async () => [{ id: 'h1', name: 'Claude' }] },
    status: {
      summary: async () => ({ projects: { a: counts(1), b: counts(1) }, workspaces: { a1: counts(1), b1: counts(1) }, unread: [] }),
      setVisibility: async () => undefined,
    },
    costs: { summary: async (id: string) => ({ projectId: id, project: null, workspaces: {}, sessions: {} }) },
    uiState: {
      get: async (key: string, fallback?: unknown) => {
        if (key === ORDER_KEY && failRead) throw new Error('unreadable');
        return stored.has(key) ? stored.get(key) : fallback;
      },
      set: async (key: string, value: unknown) => {
        if (key === ORDER_KEY && failSave) throw new Error('disk full');
        writes.push([key, value]);
        stored.set(key, value);
      },
    },
    settings: { get: async (_key: string, fallback?: unknown) => fallback, set: async () => undefined },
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

class NoopObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): [] {
    return [];
  }
}

beforeEach(() => {
  stored = new Map<string, unknown>([
    ['projects.selected', { kind: 'project', id: 'a' }],
    ['projects.expanded', ['a', 'b']],
    [ORDER_KEY, STORED],
  ]);
  writes = [];
  archived = [];
  failSave = false;
  failRead = false;
  vi.stubGlobal('IntersectionObserver', NoopObserver);
  vi.stubGlobal('ResizeObserver', NoopObserver);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false }));
  (window as unknown as { seh: unknown }).seh = stubSeh();
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  document.body.innerHTML = '';
  document.body.className = '';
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

async function start(): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(ToastProvider, null, createElement(ProjectsView)));
  });
  await settle();
  // Under load the reads take more turns: wait for the workspace rows of both expanded projects.
  for (let i = 0; i < 20 && !['a', 'b'].every((p) => container.querySelector(`[data-tree-id^="w:${p}"]`)); i++) await settle();
}

async function restart(): Promise<void> {
  act(() => root?.unmount());
  await start();
}

const tree = (): HTMLElement => container.querySelector<HTMLElement>('[role="tree"]') as HTMLElement;
const keys = (): string[] => [...tree().querySelectorAll<HTMLElement>('[role="treeitem"]')].map((el) => el.dataset.treeId ?? '').filter((k) => k !== '');
const projectKeys = (): string[] => keys().filter((k) => k.startsWith('p:'));
const workspaceKeys = (prefix: string): string[] => keys().filter((k) => k.startsWith(`w:${prefix}`));
const row = (key: string): HTMLElement => container.querySelector<HTMLElement>(`[data-tree-id="${key}"]`) as HTMLElement;
const button = (name: string): HTMLButtonElement => [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === name) as HTMLButtonElement;
const menuLabels = (): string[] => [...document.querySelectorAll('[role="menuitem"]')].map((el) => el.querySelector('span')?.textContent ?? '');

describe('the shown order', () => {
  it('applies the stored order to projects and to each project’s workspaces', async () => {
    await start();
    expect(projectKeys()).toEqual(['p:c', 'p:a', 'p:b']);
    expect(workspaceKeys('a')).toEqual(['w:a3', 'w:a1', 'w:a2']);
    expect(workspaceKeys('b')).toEqual(['w:b2', 'w:b1']);
  });

  it('is creation order with nothing stored, a wrong shape or a failed read', async () => {
    for (const prepare of [() => stored.delete(ORDER_KEY), () => stored.set(ORDER_KEY, ['c']), () => (failRead = true)]) {
      stored.set(ORDER_KEY, STORED);
      failRead = false;
      prepare();
      await start();
      expect(projectKeys()).toEqual(['p:a', 'p:b', 'p:c']);
      expect(workspaceKeys('a')).toEqual(['w:a1', 'w:a2', 'w:a3']);
      expect(document.body.textContent).not.toContain('unreadable');
      act(() => root?.unmount());
      root = null;
    }
  });

  it('lists the sessions that need input in the sidebar order', async () => {
    await start();
    stored.set(ORDER_KEY, STORED);
    await act(async () => button('2 need input').click());
    await settle();
    expect(menuLabels()).toEqual(['Session s1', 'Session s4']);
  });

  it('follows a reversed project order in the need input list', async () => {
    stored.set(ORDER_KEY, { projects: ['b', 'a'], workspaces: {} });
    await start();
    await act(async () => button('2 need input').click());
    await settle();
    expect(menuLabels()).toEqual(['Session s4', 'Session s1']);
  });
});

describe('lists that follow the sidebar', () => {
  it('lists the projects in the palette in the sidebar order', async () => {
    await start();
    const opener = [...container.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Search' || b.textContent?.trim() === 'Search');
    expect(opener).toBeDefined();
    await act(async () => opener?.click());
    await settle();
    const input = document.querySelector<HTMLInputElement>('[role="combobox"]') as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, 'Project ');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await settle();
    const names = [...document.querySelectorAll('[role="option"] .palette__name')].map((el) => el.textContent ?? '');
    expect(names.filter((n) => n.startsWith('Project '))).toEqual(['Project c', 'Project a', 'Project b']);
  });

  it.each([
    [['a', 'b'], 'Session s1'],
    [['b', 'a'], 'Session s4'],
  ])('starts "next session needing input" in project order %s', async (projects, name) => {
    stored.set(ORDER_KEY, { projects, workspaces: {} });
    await start();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ', key: 'j', ctrlKey: true, shiftKey: true, bubbles: true }));
    });
    await settle();
    expect(document.body.textContent).toContain(`Terminal opened: ${name}`);
  });
});

async function openMenu(key: string): Promise<void> {
  await act(async () => {
    row(key).focus();
    row(key).dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true }));
  });
  await settle();
}

const item = (label: string): HTMLElement => [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.querySelector('span')?.textContent === label) as HTMLElement;

// By keyboard alone: Enter on the focused item.
async function choose(label: string): Promise<void> {
  await act(async () => {
    item(label).focus();
    item(label).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    item(label)?.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
  });
  await settle();
}

async function closeMenu(): Promise<void> {
  await act(async () => {
    document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  });
  await settle();
}

const statuses = (): string[] => [...container.querySelectorAll('[role="status"]')].map((el) => el.textContent ?? '');
const orderWrites = (): unknown[] => writes.filter(([key]) => key === ORDER_KEY).map(([, value]) => value);

describe('Move up and Move down', () => {
  it('moves a project by one place, says so, keeps focus, and survives a restart', async () => {
    await start();
    await openMenu('p:a');
    await choose('Move up');
    expect(projectKeys()).toEqual(['p:a', 'p:c', 'p:b']);
    expect(statuses()).toContain('Project a moved, position 1 of 3');
    expect(document.activeElement).toBe(row('p:a'));
    await restart();
    expect(projectKeys()).toEqual(['p:a', 'p:c', 'p:b']);
    expect(workspaceKeys('a')).toEqual(['w:a3', 'w:a1', 'w:a2']);
    expect(workspaceKeys('b')).toEqual(['w:b2', 'w:b1']);
  });

  it('moves a workspace of another expanded project, in that project only, and saves no geometry or view', async () => {
    await start();
    writes = [];
    await openMenu('w:b1');
    await choose('Move up');
    expect(workspaceKeys('b')).toEqual(['w:b1', 'w:b2']);
    expect(workspaceKeys('a')).toEqual(['w:a3', 'w:a1', 'w:a2']);
    expect(orderWrites()).toEqual([{ projects: STORED.projects, workspaces: { a: STORED.workspaces.a, b: ['b1', 'b2'] } }]);
    expect(writes.filter(([key]) => key === 'geometry' || key.startsWith('canvas.'))).toEqual([]);
    // The shown project stays shown.
    expect(writes.filter(([key]) => key === 'projects.selected')).toEqual([]);
  });

  it('is disabled at the ends, and both for a single item', async () => {
    const disabled = (label: string): boolean => item(label).getAttribute('aria-disabled') === 'true';
    await start();
    for (const [key, up, down] of [['p:c', true, false], ['p:a', false, false], ['p:b', false, true], ['w:a2', false, true]] as const) {
      await openMenu(key);
      expect([key, disabled('Move up'), disabled('Move down')]).toEqual([key, up, down]);
      await closeMenu();
    }
    archived = ['b2'];
    await restart();
    await openMenu('w:b1');
    expect([disabled('Move up'), disabled('Move down')]).toEqual([true, true]);
  });

  it('stands after its neighbour item and is in no session or canvas menu', async () => {
    stored.set('projects.expandedWorkspaces', ['a3']);
    await start();
    await openMenu('p:a');
    let labels = menuLabels();
    expect(labels.slice(labels.indexOf('Browse artifacts'), labels.indexOf('Browse artifacts') + 3)).toEqual(['Browse artifacts', 'Move up', 'Move down']);
    await closeMenu();
    await openMenu('w:a3');
    labels = menuLabels();
    expect(labels.slice(labels.indexOf('Position and size…'), labels.indexOf('Position and size…') + 3)).toEqual(['Position and size…', 'Move up', 'Move down']);
    await closeMenu();
    await openMenu('s:s3');
    expect(menuLabels().length).toBeGreaterThan(0);
    expect(menuLabels()).not.toContain('Move up');
    await closeMenu();
    const frameMenu = container.querySelector<HTMLButtonElement>('.canvas-host button[aria-label="Workspace actions"]') as HTMLButtonElement;
    await act(async () => frameMenu.click());
    await settle();
    expect(menuLabels()).toContain('Position and size…');
    expect(menuLabels()).not.toContain('Move up');
  });

  it('puts the saved order back with a toast when saving fails, focus not lost', async () => {
    await start();
    failSave = true;
    await openMenu('p:a');
    await choose('Move down');
    expect(projectKeys()).toEqual(['p:c', 'p:a', 'p:b']);
    expect(document.body.textContent).toContain('Could not save the sidebar order: disk full');
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement?.closest('[role="tree"]')).not.toBeNull();
    expect(button('Retry')).toBeUndefined();
  });

  it('appends a new project and workspace to a stored order', async () => {
    stored.set(ORDER_KEY, { projects: ['b', 'a'], workspaces: { a: ['a2', 'a1'] } });
    await start();
    expect(projectKeys()).toEqual(['p:b', 'p:a', 'p:c']);
    expect(workspaceKeys('a')).toEqual(['w:a2', 'w:a1', 'w:a3']);
  });

  it('returns a restored workspace to its stored place', async () => {
    archived = ['a1'];
    await start();
    expect(workspaceKeys('a')).toEqual(['w:a3', 'w:a2']);
    archived = [];
    await restart();
    expect(workspaceKeys('a')).toEqual(['w:a3', 'w:a1', 'w:a2']);
  });

  it('walks the rows in the shown order, and selects the next shown neighbour after a delete', async () => {
    await start();
    const visited = ['p:c'];
    await act(async () => row('p:c').focus());
    for (let i = 0; i < 4; i++) {
      await act(async () => {
        document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      });
      visited.push((document.activeElement as HTMLElement).dataset.treeId ?? '');
    }
    expect(visited).toEqual(['p:c', 'p:a', 'w:a3', 'w:a1', 'w:a2']);
    // Tab follows the DOM order, which is the shown order.
    expect(keys().slice(0, 5)).toEqual(visited);
    // Delete the first shown one, a3: a1 follows it on screen (a1 is also first created).
    await openMenu('w:a1');
    await choose('Delete workspace…');
    await act(async () => [...document.querySelectorAll('button')].find((b) => b.textContent === 'Delete workspace')?.click());
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    await settle();
    // After a1 in the shown order comes a2, not a3 which follows it in creation order.
    expect(document.activeElement).toBe(row('w:a2'));
  });
});

const ROW = 24;
// jsdom has no layout: rows are 24 px tall, one under another in DOM order; a block spans the rows in it.
function layOut(viewHeight = 1000): void {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const rows = [...document.querySelectorAll('.tree-scroll .tree-node')];
    const inside = this.matches('.tree-node') ? [this] : [...this.querySelectorAll('.tree-node')];
    const first = rows.indexOf(inside[0] as Element);
    const area = this.matches('.tree-scroll');
    const top = area || first < 0 ? 0 : first * ROW;
    const height = area ? viewHeight : first < 0 ? 0 : inside.length * ROW;
    return { x: 8, y: top, left: 8, top, width: 240, height, right: 248, bottom: top + height, toJSON: () => ({}) } as DOMRect;
  });
}

function pointer(target: EventTarget, type: string, y: number, init: PointerEventInit = {}): void {
  act(() => {
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientY: y, clientX: 20, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, ...init }));
  });
}

const middle = (key: string): number => row(key).closest('.tree-node')!.getBoundingClientRect().top + ROW / 2;
const blockTop = (key: string): number => (row(key).closest('li') as HTMLElement).getBoundingClientRect().top;
const blockBottom = (key: string): number => (row(key).closest('li') as HTMLElement).getBoundingClientRect().bottom;
const line = (): HTMLElement | null => container.querySelector<HTMLElement>('.tree-drop');

// Presses the row and moves to `to`; the button stays held.
function hold(key: string, to: number, init?: PointerEventInit): void {
  const from = middle(key);
  pointer(row(key), 'pointerdown', from, init);
  pointer(row(key), 'pointermove', to, init);
}

async function release(key: string, y: number): Promise<void> {
  pointer(row(key), 'pointerup', y, { buttons: 0 });
  await settle();
}

async function drag(key: string, to: number): Promise<void> {
  hold(key, to);
  await release(key, to);
}

describe('dragging', () => {
  it('moves a project to the start and to the end, its rows with it, still expanded', async () => {
    stored.delete(ORDER_KEY);
    await start();
    layOut();
    await drag('p:c', 1);
    expect(projectKeys()).toEqual(['p:c', 'p:a', 'p:b']);
    await drag('p:a', 990);
    expect(projectKeys()).toEqual(['p:c', 'p:b', 'p:a']);
    expect(keys().slice(keys().indexOf('p:a'))).toEqual(['p:a', 'w:a1', 'w:a2', 'w:a3']);
    expect(row('p:a').getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(row('p:a'));
    await restart();
    expect(projectKeys()).toEqual(['p:c', 'p:b', 'p:a']);
  });

  it('moves a workspace in the shown project and in another one, changing only that list and nothing else', async () => {
    await start();
    layOut();
    writes = [];
    await drag('w:a2', blockTop('w:a3') + 1);
    expect(workspaceKeys('a')).toEqual(['w:a2', 'w:a3', 'w:a1']);
    expect(workspaceKeys('b')).toEqual(['w:b2', 'w:b1']);
    await drag('w:b1', blockTop('w:b2') + 1);
    expect(workspaceKeys('b')).toEqual(['w:b1', 'w:b2']);
    expect(writes.map(([key]) => key)).toEqual([ORDER_KEY, ORDER_KEY]);
    expect(statuses().join('')).not.toContain('moved, position');
  });

  it('keeps a workspace in its own project: released over another one it goes to that end of its list', async () => {
    await start();
    layOut();
    // b stands below a: releasing over it is the end of a's list.
    hold('w:a3', middle('w:b2'));
    expect(line()?.style.top).toBe(`${blockBottom('w:a2') - 1}px`);
    await release('w:a3', middle('w:b2'));
    expect(workspaceKeys('a')).toEqual(['w:a1', 'w:a2', 'w:a3']);
    expect(workspaceKeys('b')).toEqual(['w:b2', 'w:b1']);
  });

  it('marks the gap with one line at the level indent, none at the block’s own boundaries, and dims the block', async () => {
    await start();
    layOut();
    hold('p:a', blockBottom('p:b') + 100);
    expect(line()?.style.top).toBe(`${blockBottom('p:b') - 1}px`);
    expect(line()?.className).toBe('tree-drop');
    expect(row('p:a').closest('li')?.className).toBe('tree-block--dragged');
    expect(container.querySelectorAll('.tree-block--dragged')).toHaveLength(1);
    expect(document.body.classList.contains('tree-dragging')).toBe(true);
    for (const y of [blockTop('p:a') + 1, blockBottom('p:a') - 1]) {
      pointer(row('p:a'), 'pointermove', y);
      expect(line()).toBeNull();
    }
    pointer(row('p:a'), 'pointermove', 0);
    expect(line()?.style.top).toBe('0px');
    await release('p:a', blockTop('p:a') + 1);
    expect(document.body.classList.contains('tree-dragging')).toBe(false);
    expect(container.querySelector('.tree-block--dragged')).toBeNull();
    hold('w:a3', blockBottom('w:a2'));
    expect(line()?.className).toBe('tree-drop tree-drop--workspace');
    await release('w:a3', middle('w:a3'));
  });

  it.each([
    ['Escape', () => act(() => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })))],
    ['a cancelled pointer', () => pointer(window, 'pointercancel', 0)],
    ['the window losing focus', () => act(() => void window.dispatchEvent(new Event('blur')))],
    ['a context menu request', () => act(() => void row('p:a').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })))],
  ])('ends without a change on %s', async (_name, end) => {
    await start();
    layOut();
    writes = [];
    const reached = vi.fn();
    document.addEventListener('keydown', reached);
    hold('p:b', 1);
    end();
    await release('p:b', 1);
    document.removeEventListener('keydown', reached);
    expect(reached).not.toHaveBeenCalled();
    expect(projectKeys()).toEqual(['p:c', 'p:a', 'p:b']);
    expect(writes).toEqual([]);
    expect(line()).toBeNull();
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(row('p:b'));
  });

  it('saves nothing at the item’s own place', async () => {
    await start();
    layOut();
    writes = [];
    await drag('p:a', blockBottom('p:a') - 2);
    expect(writes).toEqual([]);
  });

  it('takes less than 4 px as a click, and selects and expands nothing on a drag', async () => {
    await start();
    layOut();
    writes = [];
    const from = middle('p:b');
    pointer(row('p:b'), 'pointerdown', from);
    pointer(row('p:b'), 'pointermove', from - 3);
    expect(line()).toBeNull();
    pointer(row('p:b'), 'pointerup', from - 3, { buttons: 0 });
    await act(async () => row('p:b').click());
    await settle();
    expect(writes.map(([key]) => key)).toContain('projects.selected');
    expect(orderWrites()).toEqual([]);

    writes = [];
    hold('p:a', 1);
    // The click that ends the drag comes with the release.
    await act(async () => {
      row('p:a').dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientY: 1, clientX: 20, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0 }));
      row('p:a').click();
    });
    await settle();
    expect(writes.map(([key]) => key)).toEqual([ORDER_KEY]);
    // A later click with no press of its own selects again.
    await act(async () => new Promise((r) => setTimeout(r, 250)));
    await act(async () => row('p:a').click());
    await settle();
    expect(writes.map(([key]) => key)).toContain('projects.selected');
  });

  it('starts no drag on a session row, the chevron or "..."', async () => {
    stored.set('projects.expandedWorkspaces', ['a1']);
    await start();
    layOut();
    writes = [];
    const chevron = row('w:a1').closest('.tree-node')!.querySelector('.tree-chevron') as HTMLElement;
    const more = row('p:a').closest('.tree-node')!.querySelector('.node-menu') as HTMLElement;
    for (const handle of [row('s:s1'), chevron, more]) {
      pointer(handle, 'pointerdown', 500);
      pointer(handle, 'pointermove', 1);
      expect(line()).toBeNull();
      expect(document.body.classList.contains('tree-dragging')).toBe(false);
      pointer(handle, 'pointerup', 1, { buttons: 0 });
    }
    expect(orderWrites()).toEqual([]);
    // The sessions stay newest first after their workspace moved.
    await drag('w:a1', 1);
    const at = keys().indexOf('w:a1');
    expect(keys().slice(at, at + 3)).toEqual(['w:a1', 's:s1b', 's:s1']);
  });

  it('scrolls the sidebar while the pointer is near an edge or past it', async () => {
    await start();
    layOut(100);
    const area = container.querySelector<HTMLElement>('.tree-scroll') as HTMLElement;
    const wait = async (): Promise<void> => act(async () => new Promise((r) => setTimeout(r, 60)));
    hold('p:c', 130);
    await wait();
    const down = area.scrollTop;
    expect(down).toBeGreaterThan(0);
    // A gap below the view is marked at its edge.
    expect(line()?.style.top).toBe('98px');
    pointer(row('p:c'), 'pointermove', 50);
    await wait();
    expect(area.scrollTop).toBe(down);
    pointer(row('p:c'), 'pointermove', 10);
    await wait();
    expect(area.scrollTop).toBeLessThan(down);
    await release('p:c', 10);
  });

  it('puts the order back when a drop cannot be saved, without losing focus', async () => {
    await start();
    layOut();
    failSave = true;
    await drag('p:b', 1);
    expect(projectKeys()).toEqual(['p:c', 'p:a', 'p:b']);
    expect(document.body.textContent).toContain('Could not save the sidebar order: disk full');
    expect(document.activeElement).toBe(row('p:b'));
  });

  it('draws no row before the stored order is read', async () => {
    let answer: (value: unknown) => void = () => undefined;
    const seh = (window as unknown as { seh: Record<string, Record<string, (...args: never[]) => unknown>> }).seh;
    const ui = seh.uiState;
    (window as unknown as { seh: unknown }).seh = new Proxy(seh, {
      get: (target, ns: string) =>
        ns !== 'uiState'
          ? target[ns]
          : { set: ui.set, get: (key: never, fallback: never) => (key === ORDER_KEY ? new Promise((r) => (answer = r)) : ui.get(key, fallback)) },
    });
    await start();
    expect(container.querySelectorAll('[role="treeitem"]')).toHaveLength(0);
    await act(async () => answer(STORED));
    await settle();
    expect(projectKeys()).toEqual(['p:c', 'p:a', 'p:b']);
  });
});

describe('what the order leaves alone', () => {
  const frames = (): string[] => [...container.querySelectorAll<HTMLElement>('.canvas-host [aria-label^="Space "]')].map((el) => `${el.getAttribute('aria-label')} ${el.getAttribute('style')}`);

  it('keeps frames in their places and Tab order after a workspace move and a restart', async () => {
    await start();
    const before = frames();
    expect(before.length).toBeGreaterThan(0);
    await openMenu('w:a3');
    await choose('Move down');
    expect(workspaceKeys('a')).toEqual(['w:a1', 'w:a3', 'w:a2']);
    expect(frames()).toEqual(before);
    await restart();
    expect(frames()).toEqual(before);
  });

  it('keeps the shown project and the open session after a project move', async () => {
    await start();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ', key: 'j', ctrlKey: true, shiftKey: true, bubbles: true }));
    });
    await settle();
    const open = (): string => container.querySelector('[data-tree-id^="p:"][aria-selected="true"], .open-view')?.outerHTML.slice(0, 200) ?? '';
    const before = open();
    expect(container.querySelector('.open-view')).not.toBeNull();
    writes = [];
    await openMenu('p:b');
    await choose('Move up');
    expect(projectKeys()).toEqual(['p:c', 'p:b', 'p:a']);
    expect(open()).toBe(before);
    expect(container.querySelector('.open-view')).not.toBeNull();
    expect(writes.filter(([key]) => key === 'projects.selected')).toEqual([]);
  });
});
