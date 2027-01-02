// @vitest-environment jsdom
import { createElement, act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FilesPanel } from '../../src/renderer/files/FilesPanel';
import { viewScopeKey } from '../../src/renderer/worktrees/viewKey';
import { filesViewState, setFilesFolders, setFilesPreview } from '../../src/renderer/worktrees/viewState';
import type { FileEntryDto, ShellScopeDto } from '../../src/shared/api';
import type { RevealRequest } from '../../src/shared/revealPath';
import type { NoteRef } from '../../src/shared/reviewNotes';

// 062: what a Files view remembers across its mounts and across scopes. The files bridge is a fake; the view state
// store is the module-level one the panel reads on mount. Each test uses its own session ids.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ROOT = '/work/app';
const A: ShellScopeDto = { kind: 'session', id: 'view-a' };
const B: ShellScopeDto = { kind: 'session', id: 'view-b' };
const KEY_A = viewScopeKey(A, null);
const KEY_B = viewScopeKey(B, null);

const SRC_APP: FileEntryDto[] = [
  { name: 'main.ts', path: 'src/app/main.ts', absolutePath: `${ROOT}/src/app/main.ts`, kind: 'file', ignored: false },
  { name: 'data.json', path: 'src/app/data.json', absolutePath: `${ROOT}/src/app/data.json`, kind: 'file', ignored: false },
];

const tree: Record<string, FileEntryDto[] | undefined> = {
  '': [
    { name: 'src', path: 'src', absolutePath: `${ROOT}/src`, kind: 'directory', ignored: false },
    { name: 'README.md', path: 'README.md', absolutePath: `${ROOT}/README.md`, kind: 'file', ignored: false },
  ],
  src: [{ name: 'app', path: 'src/app', absolutePath: `${ROOT}/src/app`, kind: 'directory', ignored: false }],
  'src/app': SRC_APP,
};

// Per-call overrides for the list bridge: a rejection for a folder, once or always.
let listFailure: { path: string; message: string; once: boolean } | null = null;
let readPreview: ReturnType<typeof vi.fn>;
// Holds the listing of one folder until the test releases it: a read that is still pending during a selection.
let listGate: Promise<void> | null = null;
let root: Root | null = null;
let container: HTMLDivElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  listFailure = null;
  listGate = null;
  readPreview = vi.fn(async () => ({ kind: 'none', reason: 'binary', size: 0, mtimeMs: 0, limit: 0 }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  (window as { seh?: unknown }).seh = {
    worktrees: { list: async () => ({ state: 'ok', message: null, entries: [] }) },
    settings: { get: async (_key: string, fallback: unknown) => fallback, set: async () => undefined },
    files: {
      list: async (_scope: ShellScopeDto, rel: string) => {
        if (rel === 'src/app' && listGate !== null) await listGate;
        if (listFailure !== null && listFailure.path === rel) {
          const failure = listFailure;
          if (failure.once) listFailure = null;
          throw new Error(`Error invoking remote method 'files:list': ${failure.message}`);
        }
        const listed = tree[rel];
        if (listed === undefined) throw new Error(`Error invoking remote method 'files:list': FolderNotFoundError: Folder not found: ${rel}`);
        return listed;
      },
      relativeTo: async (_scope: ShellScopeDto, abs: string) => (abs.startsWith(`${ROOT}/`) ? abs.slice(ROOT.length + 1) : null),
      readPreview,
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

function panel(scope: ShellScopeDto): ReactElement {
  return createElement(FilesPanel, { scope, name: 'n', mode: 'scope', onOpenInTerminal: () => undefined });
}

// Mounts (or re-renders the same root with) the panel for a scope, then lets the reads settle.
async function show(scope: ShellScopeDto): Promise<void> {
  if (root === null) root = createRoot(container);
  await act(async () => {
    root?.render(panel(scope));
  });
  await flush();
  await flush();
}

async function unmount(): Promise<void> {
  if (root !== null) await act(async () => root?.unmount());
  root = null;
}

const hasRow = (path: string): boolean => container.querySelector(`[data-path="${path}"]`) !== null;

describe('Files view restore (062)', () => {
  it('a remount of the same session restores the remembered folders', async () => {
    setFilesFolders(KEY_A, ['src']);
    await show(A);
    expect(hasRow('src/app')).toBe(true);
    await unmount();
    await show(A);
    expect(hasRow('src/app')).toBe(true);
  });

  it('a session switch on the same mounted panel shows each scope own folders and keeps the other set intact', async () => {
    setFilesFolders(KEY_A, ['src']);
    setFilesFolders(KEY_B, []);
    await show(A);
    expect(hasRow('src/app')).toBe(true);
    await show(B);
    expect(hasRow('src')).toBe(true);
    expect(hasRow('src/app')).toBe(false);
    await show(A);
    expect(hasRow('src/app')).toBe(true);
    expect(filesViewState(KEY_A).folders).toEqual(['src']);
    expect(filesViewState(KEY_B).folders).toEqual([]);
  });

  it('a remembered folder whose read fails for a reason other than "not found" stays remembered', async () => {
    setFilesFolders(KEY_A, ['src']);
    listFailure = { path: 'src', message: 'EACCES: permission denied', once: true };
    await show(A);
    expect(filesViewState(KEY_A).folders).toEqual(['src']);
    await unmount();
    await show(A);
    expect(hasRow('src/app')).toBe(true);
  });

  it('a remembered folder confirmed missing is dropped', async () => {
    setFilesFolders(KEY_A, ['src']);
    tree.src = undefined;
    try {
      await show(A);
      expect(filesViewState(KEY_A).folders).toEqual([]);
    } finally {
      tree.src = [{ name: 'app', path: 'src/app', absolutePath: `${ROOT}/src/app`, kind: 'directory', ignored: false }];
    }
  });

  it('a remembered preview is read again on remount', async () => {
    const entry: FileEntryDto = { name: 'README.md', path: 'README.md', absolutePath: `${ROOT}/README.md`, kind: 'file', ignored: false };
    setFilesPreview(KEY_A, entry);
    await show(A);
    await unmount();
    readPreview.mockClear();
    await show(A);
    expect(filesViewState(KEY_A).preview).toEqual(entry);
    expect(readPreview).toHaveBeenCalled();
  });

  it('a remembered file that is gone closes the preview without a message', async () => {
    const gone: FileEntryDto = { name: 'gone.txt', path: 'gone.txt', absolutePath: `${ROOT}/gone.txt`, kind: 'file', ignored: false };
    setFilesPreview(KEY_A, gone);
    await show(A);
    expect(filesViewState(KEY_A).preview).toBeNull();
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('a remembered file whose folder is gone closes the preview without a message', async () => {
    const nested: FileEntryDto = { name: 'main.ts', path: 'src/app/main.ts', absolutePath: `${ROOT}/src/app/main.ts`, kind: 'file', ignored: false };
    setFilesFolders(KEY_A, ['src']);
    setFilesPreview(KEY_A, nested);
    tree['src/app'] = undefined;
    try {
      await show(A);
      expect(filesViewState(KEY_A).preview).toBeNull();
      expect(container.querySelector('[role="alert"]')).toBeNull();
    } finally {
      tree['src/app'] = SRC_APP;
    }
  });

  it('a selection made while the remembered file is being checked is not cleared', async () => {
    const nested: FileEntryDto = { name: 'main.ts', path: 'src/app/main.ts', absolutePath: `${ROOT}/src/app/main.ts`, kind: 'file', ignored: false };
    const readme: FileEntryDto = { name: 'README.md', path: 'README.md', absolutePath: `${ROOT}/README.md`, kind: 'file', ignored: false };
    setFilesFolders(KEY_A, ['src']);
    setFilesPreview(KEY_A, nested);
    tree['src/app'] = undefined;
    let release: () => void = () => undefined;
    listGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    try {
      await show(A);
      // The user selects another file while the check of the remembered one is still pending.
      setFilesPreview(KEY_A, readme);
      release();
      listGate = null;
      await flush();
      await flush();
      expect(filesViewState(KEY_A).preview).toEqual(readme);
    } finally {
      tree['src/app'] = SRC_APP;
    }
  });

  it('a remembered file whose folder read fails transiently keeps the preview', async () => {
    const nested: FileEntryDto = { name: 'main.ts', path: 'src/app/main.ts', absolutePath: `${ROOT}/src/app/main.ts`, kind: 'file', ignored: false };
    setFilesFolders(KEY_A, ['src']);
    setFilesPreview(KEY_A, nested);
    listFailure = { path: 'src/app', message: 'EACCES: permission denied', once: true };
    await show(A);
    expect(filesViewState(KEY_A).preview).toEqual(nested);
  });

  it('a reveal request overrides the remembered preview', async () => {
    const remembered: FileEntryDto = { name: 'README.md', path: 'README.md', absolutePath: `${ROOT}/README.md`, kind: 'file', ignored: false };
    setFilesPreview(KEY_A, remembered);
    const reveal: RevealRequest = { scopeKey: KEY_A, absolutePath: `${ROOT}/src/app/main.ts`, token: 1 };
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement(FilesPanel, { scope: A, name: 'n', mode: 'scope', onOpenInTerminal: () => undefined, reveal, onRevealSettled: () => undefined }));
    });
    await flush();
    await flush();
    expect(filesViewState(KEY_A).preview?.path).toBe('src/app/main.ts');
  });

  it('a note reveal from another pane opens the JSON file in Raw, as a note jump does', async () => {
    readPreview.mockImplementation(async () => ({ kind: 'text', text: '{"a":1}', size: 7, mtimeMs: 0 }));
    const ref: NoteRef = {
      path: 'src/app/data.json',
      absolutePath: `${ROOT}/src/app/data.json`,
      startLine: 1,
      endLine: 1,
      side: 'new',
      quote: [],
      codeChanged: false,
      kind: 'json',
    };
    const reveal: RevealRequest = { scopeKey: KEY_A, absolutePath: `${ROOT}/src/app/data.json`, token: 1, ref };
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement(FilesPanel, { scope: A, name: 'n', mode: 'session', onInsert: () => undefined, onOpenInTerminal: () => undefined, reveal, onRevealSettled: () => undefined, notes: undefined }));
    });
    await flush();
    await flush();
    expect(container.querySelector('[data-view="json-raw"]')).not.toBeNull();
  });
});

describe('Files held contents (137)', () => {
  // Every listing waits until the test lets it go.
  function holdReads(): () => Promise<void> {
    const files = (window as unknown as { seh: { files: { list(scope: ShellScopeDto, rel: string): Promise<FileEntryDto[]> } } }).seh.files;
    const list = files.list;
    let open!: () => void;
    const gate = new Promise<void>((resolve) => (open = resolve));
    files.list = async (scope, rel) => {
      await gate;
      return list(scope, rel);
    };
    return async () => {
      open();
      await flush();
      await flush();
    };
  }
  const first = async (scope: ShellScopeDto): Promise<void> => {
    root = createRoot(container);
    await act(async () => root?.render(panel(scope)));
  };

  it('shows the root and the expanded folders in the first render of a return, then what the fresh read holds', async () => {
    setFilesFolders(KEY_A, ['src', 'src/app']);
    await show(A);
    await unmount();
    const release = holdReads();
    const before = tree['src/app'];
    tree['src/app'] = [{ name: 'new.ts', path: 'src/app/new.ts', absolutePath: `${ROOT}/src/app/new.ts`, kind: 'file', ignored: false }];
    try {
      await first(A);
      expect(hasRow('src/app/main.ts')).toBe(true);
      expect(container.querySelector('.files-panel__skeleton')).toBeNull();
      expect(container.textContent).not.toContain('Loading');
      await release();
      expect(hasRow('src/app/new.ts')).toBe(true);
      expect(hasRow('src/app/main.ts')).toBe(false);
    } finally {
      tree['src/app'] = before;
    }
  });

  it('shows the loading state on the first visit and never the rows of another view', async () => {
    await show(A);
    await unmount();
    holdReads();
    await first(B);
    expect(container.querySelector('.files-panel__skeleton')).not.toBeNull();
    expect(hasRow('README.md')).toBe(false);
  });

  it('opens a file created after the rows were held, with no message before the fresh read ends', async () => {
    setFilesFolders(KEY_A, ['src', 'src/app']);
    await show(A);
    await unmount();
    const release = holdReads();
    const before = tree['src/app'];
    tree['src/app'] = [...SRC_APP, { name: 'late.ts', path: 'src/app/late.ts', absolutePath: `${ROOT}/src/app/late.ts`, kind: 'file', ignored: false }];
    try {
      root = createRoot(container);
      const reveal: RevealRequest = { scopeKey: KEY_A, absolutePath: `${ROOT}/src/app/late.ts`, token: 1 };
      await act(async () => root?.render(createElement(FilesPanel, { scope: A, name: 'n', mode: 'scope', onOpenInTerminal: () => undefined, reveal })));
      await flush();
      expect(container.querySelector('.files-panel__notice')).toBeNull();
      await release();
      await flush();
      expect(container.querySelector('[data-path="src/app/late.ts"]')?.getAttribute('aria-selected')).toBe('true');
      expect(container.querySelector('.files-panel__notice')).toBeNull();
    } finally {
      tree['src/app'] = before;
    }
  });

  it('moves focus to the tree when the fresh read no longer holds the focused row', async () => {
    await show(A);
    await unmount();
    const release = holdReads();
    const before = tree[''];
    tree[''] = before?.filter((e) => e.path !== 'README.md');
    try {
      await first(A);
      const row = container.querySelector<HTMLElement>('[data-path="README.md"]');
      act(() => row?.focus());
      await release();
      expect(document.activeElement?.getAttribute('data-path')).toBe('src');
    } finally {
      tree[''] = before;
    }
  });

  it('shows a failed read in place and the last rows on the next return', async () => {
    await show(A);
    await unmount();
    listFailure = { path: '', message: 'Error: disk gone', once: true };
    await show(A);
    expect(container.textContent).toContain('disk gone');
    await unmount();
    holdReads();
    await first(A);
    expect(hasRow('README.md')).toBe(true);
    expect(container.textContent).not.toContain('disk gone');
  });
});
