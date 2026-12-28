// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FilesPanel } from '../../src/renderer/files/FilesPanel';
import { viewScopeKey } from '../../src/renderer/worktrees/viewKey';
import { setFilesFolders, setListSearchText } from '../../src/renderer/worktrees/viewState';
import type { RevealRequest } from '../../src/shared/revealPath';
import type { FileEntryDto, FileSearchDto, ShellScopeDto } from '../../src/shared/api';

// 120: the Files search field. The bridge is a fake; the test decides when each search answers.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const entry = (path: string, kind: FileEntryDto['kind'] = 'file'): FileEntryDto => ({
  name: path.slice(path.lastIndexOf('/') + 1),
  path,
  absolutePath: `/w/${path}`,
  kind,
  ignored: false,
});
const tree: Record<string, FileEntryDto[]> = {
  '': [entry('docs', 'directory'), entry('src', 'directory'), entry('top.md')],
  docs: [entry('docs/a.md')],
  src: [entry('src/other.ts'), entry('src/zz.ts')],
};

interface Call {
  query: string;
  resolve(result: FileSearchDto): void;
  reject(err: Error): void;
}

let calls: Call[] = [];
let root: Root | null = null;
let container: HTMLDivElement;
let scopeNumber = 0;
let scope: ShellScopeDto;

beforeEach(() => {
  calls = [];
  scope = { kind: 'session', id: `search-${(scopeNumber += 1)}` };
  container = document.body.appendChild(document.createElement('div'));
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
      list: async (_s: ShellScopeDto, rel: string) => tree[rel] ?? [],
      search: (_s: ShellScopeDto, query: string) =>
        new Promise<FileSearchDto>((resolve, reject) => calls.push({ query, resolve, reject })),
      relativeTo: async () => null,
      readPreview: async () => ({ kind: 'none', reason: 'binary', size: 0, mtimeMs: 0, limit: 0 }),
      watch: async () => undefined,
      unwatch: async () => undefined,
      onChanged: () => () => undefined,
    },
  };
});

afterEach(() => {
  act(() => root?.unmount());
  root = null;
  container.remove();
  delete (window as { seh?: unknown }).seh;
  vi.unstubAllGlobals();
});

const wait = (ms = 0): Promise<void> => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const rows = (): string[] => [...container.querySelectorAll('[role="treeitem"]')].map((r) => r.getAttribute('data-path') ?? '');
const note = (): string => container.querySelector('.list-note')?.textContent ?? '';
const input = (): HTMLInputElement => container.querySelector('[data-list-search] input') as HTMLInputElement;
const hit = (path: string, matched: boolean, kind: FileEntryDto['kind'] = 'file') => ({ ...entry(path, kind), matched });
const answer = async (result: FileSearchDto, call = calls.at(-1)): Promise<void> => {
  await act(async () => call?.resolve(result));
  await wait();
};

async function show(reveal: RevealRequest | null = null): Promise<void> {
  root = createRoot(container);
  await act(async () => root?.render(createElement(FilesPanel, { scope, name: 'n', mode: 'scope', onOpenInTerminal: () => undefined, reveal })));
  await wait();
}

async function type(text: string): Promise<void> {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input(), text);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function key(target: Element, name: string): Promise<void> {
  await act(async () => void target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })));
  await wait();
}

describe('Files search (120)', () => {
  it('searches after a pause, keeps the rows meanwhile, shows results under open folders and restores the tree', async () => {
    setFilesFolders(viewScopeKey(scope, null), ['docs']);
    await show();
    const before = rows();
    await type('z');
    expect(calls).toHaveLength(0);
    expect(note()).toBe('Searching…');
    await wait(350);
    expect(calls.map((c) => c.query)).toEqual(['z']);
    expect(rows()).toEqual(before);
    await answer({ entries: [hit('src', false, 'directory'), hit('src/zz.ts', true)], truncated: true });
    expect(rows()).toEqual(['src', 'src/zz.ts']);
    expect(note()).toBe('Showing the first 500 matches. Refine your search.');
    await key(input(), 'ArrowDown');
    expect(document.activeElement?.getAttribute('data-path')).toBe('src/zz.ts');
    await type('');
    expect(rows()).toEqual(before);
    expect(note()).toBe('');
  });

  it('never shows the answer of an older text, and Enter searches at once', async () => {
    await show();
    await type('a');
    await key(input(), 'Enter');
    await type('ab');
    await key(input(), 'Enter');
    expect(calls.map((c) => c.query)).toEqual(['a', 'ab']);
    await answer({ entries: [], truncated: false }, calls[1]);
    await answer({ entries: [hit('top.md', true)], truncated: false }, calls[0]);
    expect(rows()).toEqual([]);
    expect(note()).toBe('No files or folders match');
    expect(input()).not.toBeNull();
  });

  it('shows the whole listing of a folder matched by name, closed until opened', async () => {
    await show();
    await type('src');
    await key(input(), 'Enter');
    await answer({ entries: [hit('src', true, 'directory')], truncated: false });
    expect(rows()).toEqual(['src']);
    const folder = container.querySelector('[data-path="src"]') as HTMLElement;
    await act(async () => folder.focus());
    await key(folder, 'ArrowRight');
    expect(rows()).toEqual(['src', 'src/other.ts', 'src/zz.ts']);
  });

  it('says why a search failed, shows no rows, and Retry searches again with focus in the field', async () => {
    await show();
    await type('q');
    await key(input(), 'Enter');
    await act(async () => calls[0].reject(new Error("Error invoking remote method 'files:search': Error: no disk")));
    await wait();
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Could not search files. no disk');
    expect(rows()).toEqual([]);
    const retry = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Retry') as HTMLButtonElement;
    await act(async () => retry.click());
    expect(calls).toHaveLength(2);
    expect(note()).toBe('Searching…');
    expect(document.activeElement).toBe(input());
  });

  it('runs a remembered search on mount, and Refresh runs it again without "Searching…", busy until the answer', async () => {
    setListSearchText(`files:${viewScopeKey(scope, null)}`, 'top');
    await show();
    await answer({ entries: [hit('top.md', true)], truncated: false });
    const refresh = container.querySelector('[data-list-search] button[aria-label="Refresh"]') as HTMLButtonElement;
    await act(async () => refresh.click());
    await wait();
    expect(calls).toHaveLength(2);
    expect(note()).toBe('');
    expect(refresh.getAttribute('aria-busy')).toBe('true');
    await answer({ entries: [hit('src', false, 'directory'), hit('src/top2.ts', true), hit('top.md', true)], truncated: false });
    expect(rows()).toEqual(['src', 'src/top2.ts', 'top.md']);
    expect(refresh.getAttribute('aria-busy')).toBe('false');
  });

  it.each([
    ['keeps', 'top', [hit('top.md', true)], 'top'],
    ['clears', 'zz', [hit('src', false, 'directory'), hit('src/zz.ts', true)], ''],
  ])('a reveal before the answer %s the search once it is in', async (_name, query, entries, left) => {
    (window as unknown as { seh: { files: { relativeTo(): Promise<string> } } }).seh.files.relativeTo = async () => 'top.md';
    setListSearchText(`files:${viewScopeKey(scope, null)}`, query);
    await show({ token: 1, scopeKey: viewScopeKey(scope, null), absolutePath: '/p/top.md' });
    expect(input().value).toBe(query);
    await answer({ entries, truncated: false });
    await wait();
    expect(input().value).toBe(left);
    expect(document.activeElement?.getAttribute('data-path')).toBe('top.md');
  });
});
