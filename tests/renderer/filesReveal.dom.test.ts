// @vitest-environment jsdom
import { createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FilesPanel } from '../../src/renderer/files/FilesPanel';
import { STRINGS } from '../../src/renderer/projects/strings';
import type { FileEntryDto, ShellScopeDto } from '../../src/shared/api';
import type { RevealRequest } from '../../src/shared/revealPath';

// DOM test (054 phase 2): a reveal request from the Changes pane selects the file in the tree, expands its folders and
// shows the one message when the file cannot be shown. The files bridge is a fake; the root is /work/app, not a hardcoded
// equality with the git top-level (the mapping lives in relativeTo, here a plain prefix strip).
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ROOT = '/work/app';
// Each test gets its own session id: FilesPanel keeps expanded folders per scope for the whole module.
let scopeId = 0;
let scope: ShellScopeDto = { kind: 'session', id: 's0' };

const tree: Record<string, FileEntryDto[]> = {
  '': [
    { name: 'src', path: 'src', absolutePath: `${ROOT}/src`, kind: 'directory', ignored: false },
    { name: 'README.md', path: 'README.md', absolutePath: `${ROOT}/README.md`, kind: 'file', ignored: false },
  ],
  src: [{ name: 'app', path: 'src/app', absolutePath: `${ROOT}/src/app`, kind: 'directory', ignored: false }],
  'src/app': [
    { name: 'main.ts', path: 'src/app/main.ts', absolutePath: `${ROOT}/src/app/main.ts`, kind: 'file', ignored: false },
  ],
};

let root: Root | null = null;
let container: HTMLDivElement;
let relativeTo: (abs: string) => string | null;
let gate: Promise<void> | null = null;

beforeEach(() => {
  scopeId += 1;
  scope = { kind: 'session', id: `s${scopeId}` };
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  container = document.createElement('div');
  document.body.appendChild(container);
  gate = null;
  relativeTo = (abs) => (abs.startsWith(`${ROOT}/`) ? abs.slice(ROOT.length + 1) : null);
  (window as { seh?: unknown }).seh = {
    worktrees: { list: async () => ({ state: 'ok', message: null, entries: [] }) },  // 061: the view's select reads the list
    settings: {
      get: async (_key: string, fallback: unknown) => fallback,
      set: async () => undefined,
    },
    files: {
      list: async (_scope: ShellScopeDto, rel: string) => {
        if (rel === 'src' && gate !== null) await gate;
        return tree[rel] ?? [];
      },
      relativeTo: async (_scope: ShellScopeDto, abs: string) => relativeTo(abs),
      readPreview: async () => ({ kind: 'none', reason: 'binary', size: 0, mtimeMs: 0, limit: 0 }),
      watch: async () => undefined,
      unwatch: async () => undefined,
      onChanged: () => () => undefined,
    },
  };
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  delete (window as { seh?: unknown }).seh;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function render(element: ReactElement): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(element);
  });
  await flush();
}

function panel(reveal: RevealRequest | null, onRevealSettled: () => void): ReactElement {
  return createElement(FilesPanel, {
    scope,
    name: 'Session',
    mode: 'session',
    onOpenInTerminal: () => undefined,
    reveal,
    onRevealSettled,
  });
}

function rowFor(path: string): HTMLElement | null {
  return container.querySelector<HTMLElement>(`[data-path="${path}"]`);
}

describe('Files reveal (054)', () => {
  it('expands the folders on the way, selects the file, focuses its row and settles the request', async () => {
    const settled = vi.fn();
    const reveal: RevealRequest = { scopeKey: `session:${scope.id}`, absolutePath: `${ROOT}/src/app/main.ts`, token: 1 };
    await render(panel(reveal, settled));
    await flush();
    const row = rowFor('src/app/main.ts');
    expect(row).not.toBeNull();
    expect(row?.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(row);
    expect(settled).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="status"].files-panel__notice')).toBeNull();
  });

  it('shows the one message for a file outside the root and leaves the tree unchanged', async () => {
    const settled = vi.fn();
    const reveal: RevealRequest = { scopeKey: `session:${scope.id}`, absolutePath: '/elsewhere/x.ts', token: 2 };
    await render(panel(reveal, settled));
    await flush();
    const notice = container.querySelector('.files-panel__notice');
    expect(notice?.textContent).toBe(STRINGS.files.notRevealable);
    expect(notice?.getAttribute('role')).toBe('status');
    expect(rowFor('src')).not.toBeNull();
    expect(rowFor('src/app')).toBeNull();
    expect(settled).toHaveBeenCalledTimes(1);
  });

  it('shows the same message for a file that is missing on disk', async () => {
    const settled = vi.fn();
    const reveal: RevealRequest = { scopeKey: `session:${scope.id}`, absolutePath: `${ROOT}/src/app/gone.ts`, token: 3 };
    await render(panel(reveal, settled));
    await flush();
    expect(container.querySelector('.files-panel__notice')?.textContent).toBe(STRINGS.files.notRevealable);
    expect(rowFor('src/app/gone.ts')).toBeNull();
    expect(rowFor('src/app')).toBeNull();
    expect(settled).toHaveBeenCalledWith(3);
  });

  it('ignores a request for another scope', async () => {
    const settled = vi.fn();
    const reveal: RevealRequest = { scopeKey: 'session:other', absolutePath: `${ROOT}/src/app/main.ts`, token: 4 };
    await render(panel(reveal, settled));
    await flush();
    expect(rowFor('src/app/main.ts')).toBeNull();
    expect(settled).not.toHaveBeenCalled();
  });
  it('settles the request once when the panel unmounts mid-reveal, and a remount does not reveal it again', async () => {
    const settled = vi.fn();
    let release: () => void = () => undefined;
    gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const reveal: RevealRequest = { scopeKey: `session:${scope.id}`, absolutePath: `${ROOT}/src/app/main.ts`, token: 5 };
    await render(panel(reveal, settled));
    act(() => root?.unmount());
    root = null;
    release();
    gate = null;
    await flush();
    expect(settled).toHaveBeenCalledTimes(1);
    expect(settled).toHaveBeenCalledWith(5);
    await render(panel(null, () => undefined));
    expect(rowFor('src/app/main.ts')).toBeNull();
    expect(container.querySelector('[aria-selected="true"]')).toBeNull();
  });
});
