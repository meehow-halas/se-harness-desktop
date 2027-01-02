// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { FilesPanel } from '../../src/renderer/files/FilesPanel';
import { saveComparison } from '../../src/renderer/changes/comparisonStore';
import type { FileEntryDto, ShellScopeDto } from '../../src/shared/api';
import { UNCOMMITTED, type ChangeMarksDto, type ComparisonDto } from '../../src/shared/changes';

// 106: the change marks of the Files tree. The bridge is a fake; each test uses its own session ids, as the comparison
// store keeps what it read for the life of the module.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const node = (path: string, kind: FileEntryDto['kind']): FileEntryDto => ({
  name: path.slice(path.lastIndexOf('/') + 1),
  path,
  absolutePath: `/work/${path}`,
  kind,
  ignored: false,
});

const tree: Record<string, FileEntryDto[]> = {
  '': [node('src', 'directory'), node('a.ts', 'file'), node('b.ts', 'file')],
  src: [node('src/c.ts', 'file')],
};

const marksOf = (entries: ChangeMarksDto['entries'], comparison: ComparisonDto = UNCOMMITTED): ChangeMarksDto => ({ comparison, defaultBase: null, entries });

let answer: () => Promise<ChangeMarksDto | null>;
let read: Mock<(scope: ShellScopeDto, worktree: string | null, comparison: ComparisonDto) => Promise<ChangeMarksDto | null>>;
let saved: Mock;
let stored: Record<string, unknown>;
let root: Root | null = null;
let container: HTMLDivElement;

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement('div');
  document.body.appendChild(container);
  answer = async () => marksOf([{ path: 'a.ts', letter: 'M' }, { path: 'src/c.ts', letter: 'A' }, { path: 'src/gone.ts', letter: 'D' }]);
  read = vi.fn(() => answer());
  saved = vi.fn(async () => undefined);
  stored = {};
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
    uiState: { get: async (key: string) => stored[key] ?? null, set: saved },
    changes: { marks: read },
    files: {
      list: async (_scope: ShellScopeDto, rel: string) => tree[rel] ?? [],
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
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function pass(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function mount(scope: ShellScopeDto, mode: 'session' | 'scope' = 'session', worktree: string | null = null): Promise<void> {
  if (root) act(() => root?.unmount());
  root = createRoot(container);
  act(() => root?.render(createElement(FilesPanel, { scope, mode, worktree, name: 'app', onOpenInTerminal: () => undefined, onInsert: () => undefined })));
  await pass(600);
}

const row = (path: string): HTMLElement => container.querySelector<HTMLElement>(`[role="treeitem"][data-path="${path}"]`)!;
const chip = (path: string): HTMLElement | null => row(path).querySelector<HTMLElement>('.files-row__mark');
const click = (element: Element): void => act(() => void element.dispatchEvent(new MouseEvent('click', { bubbles: true })));

describe('Files tree change marks', () => {
  it('marks files with a letter and folders with a number, in the names and tooltips', async () => {
    await mount({ kind: 'session', id: 'm1' });
    expect(chip('a.ts')?.textContent).toBe('M');
    expect(chip('a.ts')?.className).toContain('chip--square');
    expect(chip('a.ts')?.title).toBe('Modified (Uncommitted)');
    expect(chip('a.ts')?.getAttribute('aria-hidden')).toBe('true');
    expect(row('a.ts').getAttribute('aria-label')).toBe('a.ts, modified');
    expect(row('a.ts').title).toBe('a.ts');
    expect(chip('src')?.textContent).toBe('2');
    expect(chip('src')?.className).not.toContain('chip--square');
    expect(chip('src')?.title).toBe('1 changed, 1 deleted (Uncommitted)');
    expect(row('src').getAttribute('aria-label')).toBe('src, 2 changes');
    expect(chip('b.ts')).toBeNull();
    // A chip is no focus stop, and a click on it is a click on the row.
    expect(chip('a.ts')?.tabIndex).toBe(-1);
    click(chip('a.ts')!);
    expect(row('a.ts').getAttribute('aria-selected')).toBe('true');
  });

  it('follows the stored comparison of the session and worktree, and never saves it', async () => {
    const all: ComparisonDto = { view: 'all', base: 'refs/heads/dev', commit: null };
    stored['changes-compare:m2'] = { '': all };
    answer = async () => marksOf([{ path: 'a.ts', letter: 'M' }], all);
    await mount({ kind: 'session', id: 'm2' });
    expect(read.mock.lastCall?.[2]).toEqual(all);
    expect(chip('a.ts')?.title).toBe('Modified (vs dev)');
    await mount({ kind: 'session', id: 'm2' }, 'session', '/work/tree');
    expect(read.mock.lastCall?.slice(1)).toEqual(['/work/tree', UNCOMMITTED]);
    await mount({ kind: 'session', id: 'm3' });
    expect(read.mock.lastCall?.[2]).toEqual(UNCOMMITTED);
    expect(saved).not.toHaveBeenCalled();
  });

  it('reads uncommitted changes for a workspace, whatever is stored', async () => {
    stored['changes-compare:w1'] = { '': { view: 'all', base: null, commit: null } };
    await mount({ kind: 'workspace', id: 'w1' }, 'scope');
    expect(read.mock.lastCall?.[2]).toEqual(UNCOMMITTED);
  });

  it('refreshes at the pace of Changes without touching the tree state, and clears marks after a failed read', async () => {
    await mount({ kind: 'session', id: 'm4' });
    act(() => void row('src').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
    await pass(0);
    click(row('src/c.ts'));
    act(() => row('src/c.ts').focus());
    expect(chip('src/c.ts')?.textContent).toBe('A');

    answer = async () => marksOf([{ path: 'b.ts', letter: 'U' }]);
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
    await pass(3000);
    expect(chip('b.ts')?.textContent).toBe('U');
    expect(chip('src/c.ts')).toBeNull();
    expect(chip('src')).toBeNull();
    expect(row('src').getAttribute('aria-expanded')).toBe('true');
    expect(row('src/c.ts').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(row('src/c.ts'));

    answer = async () => Promise.reject(new Error('git failed'));
    await pass(3000);
    expect(container.querySelector('.files-row__mark')).toBeNull();
    expect(container.textContent).not.toContain('git failed');
    expect(row('src/c.ts')).not.toBeNull();
  });

  it('reads on the Refresh button and on window focus, and not while hidden or after it is closed', async () => {
    await mount({ kind: 'session', id: 'm5' });
    let calls = read.mock.calls.length;
    const refresh = container.querySelector<HTMLButtonElement>('button[aria-label="Refresh"]')!;
    await act(async () => {
      refresh.click();
    });
    await pass(0);
    expect(read.mock.calls.length).toBe(calls + 1);

    calls = read.mock.calls.length;
    act(() => void window.dispatchEvent(new Event('focus')));
    await pass(600);
    expect(read.mock.calls.length).toBe(calls + 1);

    calls = read.mock.calls.length;
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    await pass(10_000);
    expect(read.mock.calls.length).toBe(calls);

    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    act(() => root?.unmount());
    root = null;
    await pass(10_000);
    expect(read.mock.calls.length).toBe(calls);
  });

  it('never overlaps reads and shows the tree while one is pending', async () => {
    let release: (value: ChangeMarksDto | null) => void = () => undefined;
    answer = () => new Promise((resolve) => (release = resolve));
    await mount({ kind: 'session', id: 'm6' });
    expect(row('a.ts')).not.toBeNull();
    await pass(20_000);
    expect(read).toHaveBeenCalledTimes(1);
    await act(async () => release(marksOf([{ path: 'a.ts', letter: 'C' }])));
    expect(chip('a.ts')?.textContent).toBe('C');
  });
});

describe('held marks (137)', () => {
  const session: ShellScopeDto = { kind: 'session', id: 'held-marks' };

  it('reads at once, shows the last marks in the first render of a return and replaces them', async () => {
    root = createRoot(container);
    await act(async () => root?.render(createElement(FilesPanel, { scope: session, mode: 'session', worktree: null, name: 'app', onOpenInTerminal: () => undefined, onInsert: () => undefined })));
    // No timer has run: the first read does not wait for the debounce.
    expect(read).toHaveBeenCalledTimes(1);
    await pass(0);
    expect(chip('a.ts')?.textContent).toBe('M');
    act(() => root?.unmount());
    let answerLater!: (marks: ChangeMarksDto) => void;
    answer = () => new Promise((resolve) => (answerLater = resolve));
    root = createRoot(container);
    await act(async () => root?.render(createElement(FilesPanel, { scope: session, mode: 'session', worktree: null, name: 'app', onOpenInTerminal: () => undefined, onInsert: () => undefined })));
    expect(chip('a.ts')?.textContent).toBe('M');
    await pass(0);
    await act(async () => answerLater(marksOf([{ path: 'b.ts', letter: 'A' }])));
    expect(chip('a.ts')).toBeNull();
    expect(chip('b.ts')?.textContent).toBe('A');
  });

  it('does not show marks read for another comparison', async () => {
    await mount({ kind: 'session', id: 'held-compare' });
    act(() => root?.unmount());
    await saveComparison('held-compare', null, { view: 'all', base: null, commit: null });
    answer = () => new Promise(() => undefined);
    await mount({ kind: 'session', id: 'held-compare' });
    expect(row('a.ts')).not.toBeNull();
    expect(chip('a.ts')).toBeNull();
  });
});
