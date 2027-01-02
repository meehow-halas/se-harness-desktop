// @vitest-environment jsdom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FilesPanel } from '../../src/renderer/files/FilesPanel';
import { STRINGS } from '../../src/renderer/projects/strings';
import type { FileEntryDto, ShellScopeDto } from '../../src/shared/api';
import type { WorktreeEntryDto } from '../../src/shared/worktrees';

// DOM test (061): the Files pane reads the chosen worktree, shows the foreign-worktree bar, and the select drops a
// worktree that the list no longer holds. The bridges are fakes; no session is written.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SESSION_ROOT = '/work/app';
const LINKED = '/work/app-feature';

const entry = (over: Partial<WorktreeEntryDto>): WorktreeEntryDto => ({
  path: SESSION_ROOT,
  branch: 'main',
  head: 'aaaaaaaaaaaa1111',
  detached: false,
  locked: false,
  prunable: false,
  main: true,
  current: true,
  ...over,
});

let scopeId = 0;
let scope: ShellScopeDto = { kind: 'session', id: 'w0' };
let list: WorktreeEntryDto[] = [];
let listCalls: unknown[][] = [];
let fileListCalls: unknown[][] = [];
let root: Root | null = null;
let container: HTMLDivElement;

const tree: Record<string, FileEntryDto[]> = {
  '': [{ name: 'README.md', path: 'README.md', absolutePath: `${SESSION_ROOT}/README.md`, kind: 'file', ignored: false }],
};

beforeEach(() => {
  scopeId += 1;
  scope = { kind: 'session', id: `w${scopeId}` };
  list = [entry({}), entry({ path: LINKED, branch: 'feature/x', main: false, current: false })];
  listCalls = [];
  fileListCalls = [];
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  (window as { seh?: unknown }).seh = {
    settings: { get: async () => null, set: async () => undefined },
    worktrees: {
      list: async (...args: unknown[]) => {
        listCalls.push(args);
        return { state: 'ok', message: null, entries: list };
      },
    },
    files: {
      list: async (...args: unknown[]) => {
        fileListCalls.push(args);
        return tree[''] ?? [];
      },
      readPreview: async () => ({ kind: 'none', reason: 'binary', size: 0, mtimeMs: 0, limit: 0 }),
      relativeTo: async () => null,
      watch: async () => undefined,
      unwatch: async () => undefined,
      onChanged: () => () => undefined,
    },
  };
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  if (root !== null) {
    act(() => root?.unmount());
    root = null;
  }
  container.remove();
});

async function render(
  worktree: string | null,
  onWorktreeChange = vi.fn(),
  extra: { vanishedNotice?: boolean; onWorktreeVanished?: () => void } = {},
): Promise<{ onWorktreeChange: ReturnType<typeof vi.fn> }> {
  root = createRoot(container);
  await act(async () => {
    root?.render(
      createElement(FilesPanel, {
        scope,
        name: 'app',
        mode: 'session',
        onOpenInTerminal: () => undefined,
        worktree,
        onWorktreeChange,
        ...extra,
      }),
    );
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return { onWorktreeChange };
}

describe('Files pane with a chosen worktree (061)', () => {
  it('reads the list of the chosen worktree, passing its path as the view root', async () => {
    await render(LINKED);
    expect(fileListCalls).toContainEqual([scope, '', LINKED]);
  });

  it('reads the session root with a null view root when no worktree is chosen', async () => {
    await render(null);
    expect(fileListCalls).toContainEqual([scope, '', null]);
  });

  it('shows the foreign-worktree note with the branch and a way back, only for a chosen worktree', async () => {
    const { onWorktreeChange } = await render(LINKED);
    const note = container.querySelector('.worktree-foreign');
    expect(note?.textContent).toContain(STRINGS.worktreeView.foreignNote('feature/x'));
    const back = Array.from(container.querySelectorAll('button')).find((b) => b.textContent === STRINGS.worktreeView.backToSession);
    expect(back).toBeDefined();
    await act(async () => {
      back?.click();
    });
    expect(onWorktreeChange).toHaveBeenCalledWith(null);
  });

  it('shows no foreign-worktree note for the session root', async () => {
    await render(null);
    expect(container.querySelector('.worktree-foreign')).toBeNull();
  });

  it('names the select "Worktree" and shows the current worktree with its marker when no worktree is chosen', async () => {
    await render(null);
    const label = Array.from(container.querySelectorAll('.visually-hidden')).find((l) => l.textContent === STRINGS.worktreeView.label);
    expect(label).toBeDefined();
    // 061: the select alone shows the active worktree: its branch and path.
    const trigger = container.querySelector('button.select__trigger');
    expect(trigger?.textContent).toContain('main');
    expect(trigger?.textContent).toContain(SESSION_ROOT);
  });

  it('shows the chosen worktree with its branch and path in the select', async () => {
    await render(LINKED);
    const trigger = container.querySelector('button.select__trigger');
    expect(trigger?.textContent).toContain('feature/x');
    expect(trigger?.textContent).toContain(LINKED);
  });

  it('reports a chosen worktree that the list no longer holds, so the owner resets the view', async () => {
    list = [entry({})];
    const onWorktreeVanished = vi.fn();
    await render('/work/gone', vi.fn(), { onWorktreeVanished });
    expect(onWorktreeVanished).toHaveBeenCalledTimes(1);
  });

  it('shows the "Worktree not available" alert while the owner keeps the notice', async () => {
    await render(null, vi.fn(), { vanishedNotice: true });
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(STRINGS.worktreeView.notAvailable);
  });

  it('shows no alert without the notice', async () => {
    await render(null);
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });
});

describe('the held list of the select (137)', () => {
  const api = (): { list(...args: unknown[]): Promise<unknown> } => (window as unknown as { seh: { worktrees: { list(...args: unknown[]): Promise<unknown> } } }).seh.worktrees;

  it('is enabled at once and draws no "gone" from what is held: a newer worktree stays chosen until a fresh read lacks it', async () => {
    await render(null);
    act(() => root?.unmount());
    let answer!: (res: unknown) => void;
    api().list = () => new Promise((resolve) => (answer = resolve));
    const vanished = vi.fn();
    // Created after the list was held.
    await render('/work/app-new', vi.fn(), { onWorktreeVanished: vanished });
    const select = container.querySelector<HTMLButtonElement>('.worktree-select button.select__trigger');
    expect(select?.disabled).toBe(false);
    expect(vanished).not.toHaveBeenCalled();
    await act(async () => answer({ state: 'ok', message: null, entries: list }));
    expect(vanished).toHaveBeenCalledTimes(1);
  });
});
