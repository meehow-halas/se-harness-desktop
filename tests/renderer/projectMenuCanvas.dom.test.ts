// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProjectsView } from '../../src/renderer/projects/ProjectsView';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { STRINGS } from '../../src/renderer/projects/strings';
import type { ProjectDto, WorkspaceDto } from '../../src/shared/api';

// macOS only: Ctrl+click is a context click (129). The renderer reads the platform through this module.
vi.mock('../../src/renderer/terminal/chords', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/renderer/terminal/chords')>()),
  isMacPlatform: () => true,
}));

// The project menu (129): right-click and the menu keys on the canvas background and on the no-workspaces card open the
// shown project's menu, with the sidebar's items; a frame or a tile keeps its own menu.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const shop = { id: 'p1', name: 'Shop', harnessProfileId: 'h1', directory: '/var/repos/shop' } as unknown as ProjectDto;
const frame = {
  id: 'w1',
  projectId: 'p1',
  name: 'Frame one',
  harnessProfileId: 'h1',
  directory: '/var/repos/shop',
  x: 0,
  y: 0,
  width: 400,
  height: 300,
  directoryMissing: false,
} as unknown as WorkspaceDto;

let root: Root | null = null;
let container: HTMLDivElement;

function stubSeh(workspaces: WorkspaceDto[], projects: ProjectDto[] = [shop], selected = 'p1'): unknown {
  const handlers: Record<string, Record<string, (...args: never[]) => unknown>> = {
    projects: { list: async () => projects, listWorkspaces: async (id: string) => (id === 'p1' ? workspaces : []), archivedList: async () => [], archiveList: async () => [] },
    sessions: { list: async () => [], hookStatuses: async () => [], thumbnails: async () => ({}) },
    harness: { list: async () => [{ id: 'h1', name: 'Claude' }] },
    status: { summary: async () => ({ workspaces: {}, projects: {}, unread: [] }), setVisibility: async () => undefined },
    costs: { summary: async (id: string) => ({ projectId: id, project: null, workspaces: {}, sessions: {} }) },
    uiState: { get: async (key: string, fallback?: unknown) => (key === 'projects.selected' ? { kind: 'project', id: selected } : fallback), set: async () => undefined },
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

function mount(workspaces: WorkspaceDto[], projects: ProjectDto[] = [shop], selected = 'p1'): void {
  vi.stubGlobal('IntersectionObserver', NoopObserver);
  vi.stubGlobal('ResizeObserver', NoopObserver);
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => false }));
  (window as unknown as { seh: unknown }).seh = stubSeh(workspaces, projects, selected);
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
}

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container?.remove();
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

async function render(workspaces: WorkspaceDto[], projects: ProjectDto[] = [shop], selected = 'p1'): Promise<void> {
  mount(workspaces, projects, selected);
  await act(async () => {
    root?.render(createElement(ToastProvider, null, createElement(ProjectsView)));
  });
  await settle();
}

function rightClick(target: Element, x = 120, y = 90): void {
  act(() => {
    target.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x, clientY: y }));
  });
}

function menuNamed(name: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[role="menu"][aria-label="${name}"]`);
}

const projectMenuName = 'Actions for Shop';

describe('project menu on the no-workspaces card', () => {
  it('opens the project menu at the pointer for a right-click on the card text', async () => {
    await render([]);
    const text = [...container.querySelectorAll('p')].find((p) => p.textContent === STRINGS.noWorkspaces);
    if (text === undefined) throw new Error('no card text');
    rightClick(text, 200, 150);
    await settle();
    const menu = menuNamed(projectMenuName);
    expect(menu).not.toBeNull();
    const labels = [...(menu?.querySelectorAll('[role="menuitem"]') ?? [])].map((i) => i.textContent?.trim() ?? '');
    expect(labels.some((l) => l.startsWith('New workspace'))).toBe(true);
  });

  it('opens the same menu for a right-click on the card button', async () => {
    await render([]);
    const button = [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === STRINGS.newWorkspace);
    if (button === undefined) throw new Error('no New workspace button');
    rightClick(button);
    await settle();
    expect(menuNamed(projectMenuName)).not.toBeNull();
  });

  it('opens the menu with the ContextMenu key on the button and returns focus to the button on Escape', async () => {
    await render([]);
    const button = [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === STRINGS.newWorkspace);
    if (button === undefined) throw new Error('no New workspace button');
    button.focus();
    act(() => {
      button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ContextMenu', bubbles: true, cancelable: true }));
    });
    await settle();
    expect(menuNamed(projectMenuName)).not.toBeNull();
    act(() => {
      document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    await settle();
    expect(menuNamed(projectMenuName)).toBeNull();
    expect(document.activeElement).toBe(button);
  });
});

describe('project menu on the canvas background', () => {
  it('opens the project menu for a right-click on the background, and a frame keeps its own menu', async () => {
    await render([frame]);
    const viewport = container.querySelector<HTMLElement>('.canvas-viewport');
    if (viewport === null) throw new Error('no canvas viewport');
    const frameEl = container.querySelector<HTMLElement>('[data-frame]');
    if (frameEl === null) throw new Error('no frame');

    rightClick(frameEl, 50, 60);
    await settle();
    expect(menuNamed(projectMenuName)).toBeNull();
    expect(menuNamed('Workspace actions')).not.toBeNull();

    act(() => {
      document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    await settle();

    rightClick(viewport, 300, 240);
    await settle();
    expect(menuNamed(projectMenuName)).not.toBeNull();
    expect(menuNamed('Workspace actions')).toBeNull();
  });

  it('opens the project menu with the ContextMenu key on the focused canvas', async () => {
    await render([frame]);
    const viewport = container.querySelector<HTMLElement>('.canvas-viewport');
    if (viewport === null) throw new Error('no canvas viewport');
    viewport.focus();
    act(() => {
      viewport.dispatchEvent(new KeyboardEvent('keydown', { key: 'ContextMenu', bubbles: true, cancelable: true }));
    });
    await settle();
    expect(menuNamed(projectMenuName)).not.toBeNull();
  });

  it('on macOS, Ctrl+click opens the project menu and does not pan', async () => {
    Element.prototype.setPointerCapture = () => undefined;
    await render([frame]);
    const viewport = container.querySelector<HTMLElement>('.canvas-viewport');
    if (viewport === null) throw new Error('no canvas viewport');
    const world = container.querySelector<HTMLElement>('.canvas-world');
    if (world === null) throw new Error('no canvas world');
    const before = world.style.transform;
    act(() => {
      viewport.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, ctrlKey: true, clientX: 300, clientY: 240 }));
    });
    act(() => {
      viewport.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, cancelable: true, buttons: 1, clientX: 360, clientY: 290 }));
    });
    act(() => {
      viewport.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, cancelable: true, button: 0, clientX: 360, clientY: 290 }));
    });
    await settle();
    expect(world.style.transform).toBe(before);
    rightClick(viewport, 300, 240);
    await settle();
    expect(menuNamed(projectMenuName)).not.toBeNull();
  });
});

describe('project menu scope and parity', () => {
  it('names the shown project when it is not first in the list', async () => {
    const other = { id: 'p2', name: 'Other', harnessProfileId: 'h1', directory: '/var/repos/other' } as unknown as ProjectDto;
    await render([], [shop, other], 'p2');
    const text = [...container.querySelectorAll('p')].find((p) => p.textContent === STRINGS.noWorkspaces);
    if (text === undefined) throw new Error('no card text');
    rightClick(text);
    await settle();
    expect(menuNamed('Actions for Other')).not.toBeNull();
    expect(menuNamed(projectMenuName)).toBeNull();
  });

  it('disables Open shell for a project without a directory, as the sidebar does', async () => {
    const bare = { id: 'p1', name: 'Shop', harnessProfileId: 'h1', directory: null } as unknown as ProjectDto;
    await render([], [bare]);
    const text = [...container.querySelectorAll('p')].find((p) => p.textContent === STRINGS.noWorkspaces);
    if (text === undefined) throw new Error('no card text');
    rightClick(text);
    await settle();
    const items = [...(menuNamed(projectMenuName)?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const shell = items.find((i) => i.textContent?.includes('Open shell'));
    const artifacts = items.find((i) => i.textContent?.includes('Browse artifacts'));
    if (shell === undefined || artifacts === undefined) throw new Error('menu items missing');
    expect(shell.hasAttribute('data-disabled') || shell.getAttribute('aria-disabled') === 'true').toBe(true);
    expect(artifacts.hasAttribute('data-disabled') || artifacts.getAttribute('aria-disabled') === 'true').toBe(false);
  });

  it('opens no project menu from the full-body pane opened by Browse artifacts', async () => {
    await render([]);
    const text = [...container.querySelectorAll('p')].find((p) => p.textContent === STRINGS.noWorkspaces);
    if (text === undefined) throw new Error('no card text');
    rightClick(text);
    await settle();
    const item = [...(menuNamed(projectMenuName)?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])].find((i) => i.textContent?.includes('Browse artifacts'));
    if (item === undefined) throw new Error('no Browse artifacts item');
    act(() => item.click());
    await settle();
    const section = container.querySelector<HTMLElement>('.viewport-pane');
    if (section === null) throw new Error('no viewport pane');
    rightClick(section, 10, 10);
    await settle();
    expect(menuNamed(projectMenuName)).toBeNull();
  });

  it('opens no project menu in project details, also for a project without workspaces', async () => {
    await render([]);
    const text = [...container.querySelectorAll('p')].find((p) => p.textContent === STRINGS.noWorkspaces);
    if (text === undefined) throw new Error('no card text');
    rightClick(text);
    await settle();
    const item = [...(menuNamed(projectMenuName)?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])].find((i) => i.textContent?.includes('Project details'));
    if (item === undefined) throw new Error('no Project details item');
    act(() => item.click());
    await settle();
    const section = container.querySelector<HTMLElement>('.viewport-pane');
    if (section === null) throw new Error('no viewport pane');
    rightClick(section, 10, 10);
    await settle();
    expect(menuNamed(projectMenuName)).toBeNull();
  });

  it('gives focus back to the card button when a pane opened from the project menu is hidden', async () => {
    await render([]);
    const text = [...container.querySelectorAll('p')].find((p) => p.textContent === STRINGS.noWorkspaces);
    if (text === undefined) throw new Error('no card text');
    rightClick(text);
    await settle();
    const item = [...(menuNamed(projectMenuName)?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])].find((i) => i.textContent?.includes('Browse artifacts'));
    if (item === undefined) throw new Error('no Browse artifacts item');
    act(() => item.click());
    await settle();
    // The full-body pane's Back button hides it.
    const hide = [...container.querySelectorAll<HTMLElement>('button')].find((b) => b.getAttribute('aria-label') === 'Back' || b.textContent?.trim() === 'Back');
    if (hide === undefined) throw new Error('no Back button');
    act(() => hide.click());
    await settle();
    const card = [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === STRINGS.newWorkspace);
    expect(card).toBeDefined();
    expect(document.activeElement).toBe(card);
  });

  it('opens no project menu in the archived projects view, also for a project without workspaces', async () => {
    await render([]);
    const archived = [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Archived projects');
    if (archived === undefined) throw new Error('no Archived projects button');
    act(() => archived.click());
    await settle();
    const section = container.querySelector<HTMLElement>('.viewport-pane');
    if (section === null) throw new Error('no viewport pane');
    rightClick(section, 10, 10);
    await settle();
    expect(menuNamed(projectMenuName)).toBeNull();
  });

  it('opens the card menu for a right-click in the pane around the card (canvas host element)', async () => {
    await render([]);
    const host = container.querySelector<HTMLElement>('.canvas-host');
    if (host === null) throw new Error('no canvas host');
    rightClick(host, 30, 30);
    await settle();
    expect(menuNamed(projectMenuName)).not.toBeNull();
  });

  it('moves focus into the artifacts pane opened from the project menu', async () => {
    await render([]);
    const text = [...container.querySelectorAll('p')].find((p) => p.textContent === STRINGS.noWorkspaces);
    if (text === undefined) throw new Error('no card text');
    rightClick(text);
    await settle();
    const item = [...(menuNamed(projectMenuName)?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])].find((i) => i.textContent?.includes('Browse artifacts'));
    if (item === undefined) throw new Error('no Browse artifacts item');
    act(() => item.click());
    await settle();
    await settle();
    expect(document.activeElement?.closest('.artifacts-panel')).not.toBeNull();
  });
});
