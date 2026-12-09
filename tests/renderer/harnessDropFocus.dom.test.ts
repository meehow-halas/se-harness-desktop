// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectsView } from '../../src/renderer/projects/ProjectsView';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { FILES_DRAG_TYPE, insertText } from '../../src/renderer/files/filesModel';
import { layoutKey } from '../../src/renderer/shells/sessionLayout';
import type { ArchiveListGroupDto, ProjectDto, SessionDto, WorkspaceDto } from '../../src/shared/api';

// 040: a valid Files drop on the harness pane (Split) inserts the paths and focuses the harness terminal; an ignored
// drop (OS file, or no Files type) changes neither the input nor the focus. The terminal is mocked; only the IPC
// boundary (window.seh) is stubbed.
const term = vi.hoisted(() => ({ paste: vi.fn(), focus: vi.fn() }));

vi.mock('../../src/renderer/terminal/TerminalView', async (importOriginal) => {
  const { forwardRef, useImperativeHandle } = await import('react');
  const actual = await importOriginal<typeof import('../../src/renderer/terminal/TerminalView')>();
  const TerminalView = forwardRef(function TerminalView(_props: unknown, ref) {
    useImperativeHandle(ref, () => ({ focus: term.focus, paste: term.paste }));
    return createElement('div', { 'data-testid': 'harness-terminal' });
  });
  return { ...actual, TerminalView };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const shop = { id: 'p1', name: 'Shop', harnessProfileId: 'h1', directory: null } as unknown as ProjectDto;
const backend = { id: 'w1', projectId: 'p1', name: 'Backend', harnessProfileId: 'h1', directory: null, x: 0, y: 0, width: 784, height: 224, directoryMissing: false } as WorkspaceDto;
const runningSession = { id: 's1', workspaceId: 'w1', harnessProfileId: 'h1', name: 'shop-task', status: 'running', exitCode: null, createdAt: '2026-12-01T00:00:00.000Z', endedAt: null } as SessionDto;
const splitLayout = { mode: 'split', modeOwn: true, kind: 'shell', shellWidthPct: 50, shellShown: true };

let root: Root | null = null;
let container: HTMLDivElement;

function stubSeh(): unknown {
  const handlers: Record<string, Record<string, (...args: never[]) => unknown>> = {
    projects: {
      list: async () => [shop],
      listWorkspaces: async () => [backend],
      archivedList: async () => [],
      archiveList: async () => [] as ArchiveListGroupDto[],
    },
    sessions: { list: async () => [runningSession], hookStatuses: async () => [], thumbnails: async () => ({}) },
    harness: { list: async () => [{ id: 'h1', name: 'Claude' }] },
    status: { summary: async () => ({ workspaces: {}, projects: {}, unread: [] }), setVisibility: async () => undefined },
    costs: { summary: async (id: string) => ({ projectId: id, project: null, workspaces: {}, sessions: {} }) },
    uiState: {
      get: async (key: string, fallback?: unknown) => (key === 'projects.selected' ? { kind: 'project', id: 'p1' } : fallback),
      set: async () => undefined,
    },
    settings: {
      get: async (key: string, fallback?: unknown) => (key === layoutKey('s1') ? splitLayout : fallback),
      set: async () => undefined,
    },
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
  // The body width drives Split: a 1200 px body is wide enough for both panes.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 1200, height: 600, top: 0, left: 0, right: 1200, bottom: 600, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
  term.paste.mockReset();
  term.focus.mockReset();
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

async function openSplitSession(): Promise<HTMLElement> {
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(ToastProvider, null, createElement(ProjectsView)));
  });
  await settle();
  const search = container.querySelector<HTMLButtonElement>('button[aria-label="Search"]');
  if (!search) throw new Error('no Search button');
  await act(async () => search.click());
  await settle();
  const field = container.querySelector<HTMLInputElement>('input[role="combobox"]');
  if (!field) throw new Error('palette did not open');
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field, 'shop-task');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const row = [...container.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.querySelector('.palette__name')?.textContent === 'shop-task');
  if (!row) throw new Error('no shop-task row');
  await act(async () => row.click());
  await settle();
  const target = container.querySelector<HTMLElement>('.open-view__session');
  if (!target) throw new Error('harness pane not shown in Split');
  return target;
}

// A native-style drop: React reads dataTransfer from the native event.
async function drop(target: HTMLElement, types: string[], data: string): Promise<void> {
  const event = new Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', {
    value: { types, getData: (type: string) => (type === FILES_DRAG_TYPE ? data : ''), dropEffect: 'none' },
  });
  await act(async () => {
    target.dispatchEvent(event);
  });
}

// The focus call is deferred to a frame: wait (bounded) for it, then let one more frame pass.
async function waitForFocus(): Promise<void> {
  for (let i = 0; i < 50 && term.focus.mock.calls.length === 0; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
  }
}

describe('harness drop focus (040)', () => {
  it('a valid Files drop inserts the paths and focuses the harness terminal', async () => {
    const target = await openSplitSession();
    const paths = ['/work/shop/a b.ts', '/work/shop/c.md'];
    await drop(target, [FILES_DRAG_TYPE], JSON.stringify(paths));
    expect(term.paste).toHaveBeenCalledExactlyOnceWith(insertText(paths));
    // Deferred: the focus is requested in a later frame, not inside the drop handler.
    expect(term.focus).not.toHaveBeenCalled();
    await waitForFocus();
    expect(term.focus).toHaveBeenCalledTimes(1);
  });

  it('an OS file drop is ignored: no paste and no focus', async () => {
    const target = await openSplitSession();
    await drop(target, ['Files'], '');
    await settle();
    expect(term.paste).not.toHaveBeenCalled();
    expect(term.focus).not.toHaveBeenCalled();
  });

  it('a drag without the Files type is ignored: no paste and no focus', async () => {
    const target = await openSplitSession();
    await drop(target, ['text/plain'], '/work/shop/a.ts');
    await settle();
    expect(term.paste).not.toHaveBeenCalled();
    expect(term.focus).not.toHaveBeenCalled();
  });
});
