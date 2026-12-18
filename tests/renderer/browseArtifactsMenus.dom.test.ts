// @vitest-environment jsdom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectsView } from '../../src/renderer/projects/ProjectsView';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { isMacPlatform } from '../../src/renderer/terminal/chords';
import type { ProjectDto, WorkspaceDto } from '../../src/shared/api';

// 083: "Browse artifacts" in the project and workspace menus and in the command palette opens the Artifacts pane at that
// scope, also for a project and a workspace with no directory (where Open shell / Browse files are disabled or absent).
// Only the IPC boundary (window.seh) is stubbed.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const shop = { id: 'p1', name: 'Shop', harnessProfileId: 'h1', directory: null } as unknown as ProjectDto;
const backend: WorkspaceDto = {
  id: 'w1', projectId: 'p1', name: 'Backend', harnessProfileId: 'h1', directory: null, x: 0, y: 0, width: 784, height: 224, directoryMissing: false,
};

let root: Root | null = null;
let container: HTMLDivElement;

function stubSeh(): unknown {
  const overrides: Record<string, Record<string, (...args: never[]) => unknown>> = {
    projects: { list: async () => [shop], listWorkspaces: async () => [backend], archivedList: async () => [], archiveList: async () => [] },
    sessions: { list: async () => [], hookStatuses: async () => [], thumbnails: async () => ({}) },
    harness: { list: async () => [{ id: 'h1', name: 'Claude' }] },
    status: { summary: async () => ({ workspaces: {}, projects: {}, unread: [] }), setVisibility: async () => undefined },
    costs: { summary: async (id: string) => ({ projectId: id, project: null, workspaces: {}, sessions: {} }) },
    uiState: {
      get: async (key: string, fallback?: unknown) => (key === 'projects.selected' ? { kind: 'project', id: 'p1' } : fallback),
      set: async () => undefined,
    },
    settings: { get: async (_key: string, fallback?: unknown) => fallback },
    app: { accessibilityEnabled: async () => false, takeOpenRequest: async () => null, startupReport: async () => null },
    artifacts: { list: async () => [], onChanged: () => () => undefined },
  };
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
  (window as unknown as { seh: unknown }).seh = stubSeh();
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

async function mount(): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(ToastProvider, null, createElement(ProjectsView)));
  });
  await settle();
}

function menuItem(label: string): HTMLElement | undefined {
  return [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((el) => el.textContent?.includes(label));
}

async function openMenuOf(name: string): Promise<void> {
  const button = container.querySelector<HTMLButtonElement>(`button[aria-label="Actions for ${name}"]`);
  if (!button) throw new Error(`no actions button for ${name}`);
  await act(async () => button.click());
  await settle();
}

describe('Browse artifacts without a directory (083)', () => {
  it('is in the project menu, enabled, and opens the Artifacts pane at project scope', async () => {
    await mount();
    await openMenuOf('Shop');
    const shell = menuItem('Open shell');
    const artifacts = menuItem('Browse artifacts');
    if (!shell) throw new Error('no Open shell item');
    expect(shell.getAttribute('aria-disabled') === 'true' || shell.hasAttribute('disabled')).toBe(true);
    if (!artifacts) throw new Error('no Browse artifacts item');
    expect(artifacts.hasAttribute('disabled')).toBe(false);
    expect(artifacts.getAttribute('aria-disabled')).not.toBe('true');
    expect(container.querySelector('[aria-label="Artifacts: Shop"]')).toBeNull();
    await act(async () => artifacts.click());
    await settle();
    expect(container.querySelector('[aria-label="Artifacts: Shop"]')).not.toBeNull();
  });

  it('is in the workspace menu and opens the Artifacts pane at workspace scope', async () => {
    await mount();
    // The project row expands its workspaces.
    const projectRow = container.querySelector<HTMLButtonElement>('[data-tree-id="p:p1"]');
    if (!projectRow) throw new Error('no project row');
    if (projectRow.getAttribute('aria-expanded') !== 'true') {
      await act(async () => projectRow.click());
      await settle();
    }
    await openMenuOf('Backend');
    const artifacts = menuItem('Browse artifacts');
    if (!artifacts) throw new Error('no Browse artifacts item');
    await act(async () => artifacts.click());
    await settle();
    expect(container.querySelector('[aria-label="Artifacts: Backend"]')).not.toBeNull();
  });

  it('is listed by the palette for a target without a directory, where Open shell and Browse files are absent', async () => {
    await mount();
    const search = container.querySelector<HTMLButtonElement>('button[aria-label="Search"]');
    if (!search) throw new Error('no Search button');
    await act(async () => search.click());
    await settle();
    const names = (): string[] => [...document.querySelectorAll('.palette__name')].map((n) => n.textContent ?? '');
    expect(names()).toContain('Browse artifacts');
    expect(names()).not.toContain('Open shell');
    expect(names()).not.toContain('Browse files');
    const row = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.querySelector('.palette__name')?.textContent === 'Browse artifacts');
    if (!row) throw new Error('no palette row');
    await act(async () => row.click());
    await settle();
    expect(container.querySelector('[aria-label^="Artifacts: "]')).not.toBeNull();
  });

  it('opens at the selected project for the canvas chord Cmd/Ctrl+Shift+A, also without a directory', async () => {
    await mount();
    expect(container.querySelector('[aria-label="Artifacts: Shop"]')).toBeNull();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', shiftKey: true, ...(isMacPlatform() ? { metaKey: true } : { ctrlKey: true }), bubbles: true, cancelable: true }));
    });
    await settle();
    expect(container.querySelector('[aria-label="Artifacts: Shop"]')).not.toBeNull();
  });

  it('opens at the selected workspace for the canvas chord', async () => {
    await mount();
    const projectRow = container.querySelector<HTMLButtonElement>('[data-tree-id="p:p1"]');
    if (!projectRow) throw new Error('no project row');
    if (projectRow.getAttribute('aria-expanded') !== 'true') {
      await act(async () => projectRow.click());
      await settle();
    }
    const workspaceRow = container.querySelector<HTMLButtonElement>('[data-tree-id="w:w1"]');
    if (!workspaceRow) throw new Error('no workspace row');
    await act(async () => workspaceRow.click());
    await settle();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyA', shiftKey: true, ...(isMacPlatform() ? { metaKey: true } : { ctrlKey: true }), bubbles: true, cancelable: true }));
    });
    await settle();
    expect(container.querySelector('[aria-label="Artifacts: Backend"]')).not.toBeNull();
  });
});
