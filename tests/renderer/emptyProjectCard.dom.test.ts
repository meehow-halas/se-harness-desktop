// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectsView } from '../../src/renderer/projects/ProjectsView';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { STRINGS } from '../../src/renderer/projects/strings';
import type { ProjectDto } from '../../src/shared/api';

// The "No workspaces" card belongs to the empty canvas: a project's full-body pane must not have it on top.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const shop = { id: 'p1', name: 'Shop', harnessProfileId: 'h1', directory: '/var/repos/shop' } as unknown as ProjectDto;

let root: Root | null = null;
let container: HTMLDivElement;

function stubSeh(): unknown {
  const handlers: Record<string, Record<string, (...args: never[]) => unknown>> = {
    projects: { list: async () => [shop], listWorkspaces: async () => [], archivedList: async () => [], archiveList: async () => [] },
    sessions: { list: async () => [], hookStatuses: async () => [], thumbnails: async () => ({}) },
    harness: { list: async () => [{ id: 'h1', name: 'Claude' }] },
    status: { summary: async () => ({ workspaces: {}, projects: {}, unread: [] }), setVisibility: async () => undefined },
    costs: { summary: async (id: string) => ({ projectId: id, project: null, workspaces: {}, sessions: {} }) },
    uiState: { get: async (key: string, fallback?: unknown) => (key === 'projects.selected' ? { kind: 'project', id: 'p1' } : fallback), set: async () => undefined },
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

async function browseFiles(): Promise<void> {
  const search = [...container.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === 'Search' || b.textContent?.trim() === 'Search');
  if (search === undefined) throw new Error('no Search button');
  await act(async () => search.click());
  await settle();
  const row = [...container.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.querySelector('.palette__name')?.textContent === STRINGS.files.browse);
  if (row === undefined) throw new Error('no "Browse files" row');
  await act(async () => row.click());
  await settle();
}

describe('ProjectsView empty-project card', () => {
  it('shows on the empty canvas and not over an open project pane', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement(ToastProvider, null, createElement(ProjectsView)));
    });
    await settle();
    expect(container.textContent).toContain(STRINGS.noWorkspaces);
    await browseFiles();
    expect(container.querySelector('[role="tablist"]')).not.toBeNull();
    expect(container.textContent).not.toContain(STRINGS.noWorkspaces);
    const back = [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Back' || b.getAttribute('aria-label') === 'Back');
    if (back === undefined) throw new Error('no Back button');
    await act(async () => back.click());
    await settle();
    expect(container.textContent).toContain(STRINGS.noWorkspaces);
  });
});
