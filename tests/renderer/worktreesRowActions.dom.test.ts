// @vitest-environment jsdom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorktreesPanel } from '../../src/renderer/worktrees/WorktreesPanel';
import { STRINGS } from '../../src/renderer/projects/strings';
import type { ShellScopeDto } from '../../src/shared/api';
import type { WorktreeEntryDto } from '../../src/shared/worktrees';
import { requestViewSelectFocus, takeViewSelectFocus } from '../../src/renderer/worktrees/viewKey';
import { itemKeys, itemText } from './menuItemText';

// DOM test (061): a Worktrees row's Files and Changes actions pass the row to the owner, and a missing row's actions are
// disabled with their reason in the accessible description.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SCOPE: ShellScopeDto = { kind: 'session', id: 'row-1' };
const MAIN: WorktreeEntryDto = {
  path: '/work/app',
  branch: 'main',
  head: 'aaaaaaaaaaaa1111',
  detached: false,
  locked: false,
  prunable: false,
  main: true,
  current: true,
};
const LINKED: WorktreeEntryDto = { ...MAIN, path: '/work/app-feature', branch: 'feature/x', main: false, current: false };
const MISSING: WorktreeEntryDto = { ...LINKED, path: '/work/app-gone', branch: 'feature/gone', prunable: true };

let root: Root | null = null;
let container: HTMLDivElement;

beforeEach(() => {
  (window as { seh?: unknown }).seh = {
    worktrees: {
      list: async () => ({ state: 'ok', message: null, entries: [MAIN, LINKED, MISSING] }),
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

async function render(onOpenView: (kind: 'files' | 'changes', entry: WorktreeEntryDto) => void, onOpenInTerminal = vi.fn(), onChoose = vi.fn()): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(WorktreesPanel, { scope: SCOPE, onChoose, onOpenInTerminal, onOpenView }));
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function trigger(branch: string): HTMLElement | undefined {
  return Array.from(container.querySelectorAll('button[aria-haspopup="menu"]')).find(
    (b) => b.getAttribute('aria-label') === `${STRINGS.worktreeView.rowMenu}: ${branch}`,
  ) as HTMLElement | undefined;
}

function rowButton(branch: string): HTMLElement | undefined {
  return Array.from(container.querySelectorAll('button.record__main')).find((b) => b.textContent?.includes(branch)) as HTMLElement | undefined;
}

// Opens the row's menu through its "..." trigger (a press: Enter on the focused trigger).
async function openMenuOf(branch: string): Promise<void> {
  await act(async () => {
    trigger(branch)?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    trigger(branch)?.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
  });
}

function menuItems(): HTMLElement[] {
  return Array.from(document.querySelectorAll('[role="menuitem"]')) as HTMLElement[];
}

function pressItem(label: string): Promise<void> {
  const item = menuItems().find((i) => itemText(i) === label);
  return act(async () => {
    item?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  });
}

describe('Worktrees row (061)', () => {
  it('the row is one line: the record button and a "..." trigger, no action buttons below', async () => {
    await render(vi.fn());
    const row = rowButton('feature/x');
    expect(row?.parentElement?.classList.contains('record')).toBe(true);
    expect(trigger('feature/x')?.parentElement).toBe(row?.parentElement);
    expect(Array.from(container.querySelectorAll('button')).some((b) => b.textContent === STRINGS.worktreeView.rowFiles)).toBe(false);
  });

  it('the "..." menu holds Files, Changes and Open in terminal; choosing Files and Changes passes the row', async () => {
    const onOpenView = vi.fn();
    await render(onOpenView);
    await openMenuOf('feature/x');
    expect(itemKeys().map(([, key]) => key)).toEqual(['F', 'C', 'T']);
    expect(menuItems().map(itemText)).toEqual([
      STRINGS.worktreeView.rowFiles,
      STRINGS.worktreeView.rowChanges,
      STRINGS.worktreeView.openInTerminal,
    ]);
    await pressItem(STRINGS.worktreeView.rowFiles);
    await openMenuOf('feature/x');
    await pressItem(STRINGS.worktreeView.rowChanges);
    expect(onOpenView).toHaveBeenNthCalledWith(1, 'files', LINKED);
    expect(onOpenView).toHaveBeenNthCalledWith(2, 'changes', LINKED);
  });

  it('the row click chooses its worktree; Open in terminal in the menu opens the terminal there', async () => {
    const onOpenInTerminal = vi.fn();
    const onChoose = vi.fn();
    await render(vi.fn(), onOpenInTerminal, onChoose);
    await act(async () => {
      rowButton('feature/x')?.click();
    });
    expect(onChoose).toHaveBeenCalledTimes(1);
    expect(onChoose.mock.calls[0][0].path).toBe(LINKED.path);
    expect(onOpenInTerminal).not.toHaveBeenCalled();
    await openMenuOf('feature/x');
    await pressItem(STRINGS.worktreeView.openInTerminal);
    expect(onOpenInTerminal).toHaveBeenLastCalledWith(LINKED.path);
  });

  it('a missing row: the trigger stays enabled, every menu item is disabled with the reason, and the record does nothing', async () => {
    const onOpenView = vi.fn();
    const onOpenInTerminal = vi.fn();
    await render(onOpenView, onOpenInTerminal);
    expect(trigger('feature/gone')?.getAttribute('aria-disabled')).not.toBe('true');
    await openMenuOf('feature/gone');
    const items = menuItems();
    expect(items.length).toBe(3);
    for (const item of items) {
      expect(item.getAttribute('aria-disabled')).toBe('true');
      // The reason is the label's title (the tooltip). The shared Menu's aria-description is not exposed by React Aria: open item.
      expect(item.querySelector('[title]')?.getAttribute('title')).toBe(STRINGS.worktreeView.rowMissingReason);
    }
    await pressItem(STRINGS.worktreeView.openInTerminal);
    expect(onOpenInTerminal).not.toHaveBeenCalled();
    await act(async () => {
      rowButton('feature/gone')?.click();
    });
    expect(onOpenInTerminal).not.toHaveBeenCalled();
    expect(onOpenView).not.toHaveBeenCalled();
  });

  it('right-click on a linked row opens the same menu', async () => {
    await render(vi.fn());
    await act(async () => {
      rowButton('feature/x')?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
    });
    expect(menuItems().length).toBe(3);
  });

  it('the menu key on a focused row opens the same menu', async () => {
    await render(vi.fn());
    await act(async () => {
      rowButton('feature/x')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true }));
    });
    expect(menuItems().length).toBe(3);
  });

  it('the trigger reports its menu state: expanded while open, collapsed after Escape', async () => {
    await render(vi.fn());
    expect(trigger('feature/x')?.getAttribute('aria-expanded')).toBe('false');
    await openMenuOf('feature/x');
    expect(trigger('feature/x')?.getAttribute('aria-expanded')).toBe('true');
    await act(async () => {
      menuItems()[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(trigger('feature/x')?.getAttribute('aria-expanded')).toBe('false');
  });

  it('a focus request for the select is taken exactly once', () => {
    requestViewSelectFocus('row-focus');
    expect(takeViewSelectFocus('row-focus')).toBe(true);
    expect(takeViewSelectFocus('row-focus')).toBe(false);
  });
});

describe('held worktree list (137)', () => {
  const api = (): { list(scope: ShellScopeDto): Promise<unknown> } => (window as unknown as { seh: { worktrees: { list(scope: ShellScopeDto): Promise<unknown> } } }).seh.worktrees;
  const leave = (): void => {
    act(() => root?.unmount());
    root = null;
  };
  const mount = async (scope: ShellScopeDto = SCOPE): Promise<void> => {
    root = createRoot(container);
    await act(async () => root?.render(createElement(WorktreesPanel, { scope, onChoose: vi.fn(), onOpenInTerminal: vi.fn() })));
  };

  it('shows the last list at once with Refresh not busy, and keeps it under the error of a failed read', async () => {
    await render(vi.fn());
    leave();
    let reject!: (error: Error) => void;
    api().list = () => new Promise((_resolve, fail) => (reject = fail));
    await mount();
    expect(rowButton('feature/x')).not.toBeUndefined();
    expect(container.textContent).not.toContain(STRINGS.worktrees.loading);
    expect(container.querySelector(`[aria-label="${STRINGS.worktrees.refresh}"]`)?.getAttribute('aria-busy')).toBe('false');
    await act(async () => reject(new Error('locked')));
    expect(container.textContent).toContain(STRINGS.worktrees.readError);
    leave();
    api().list = () => new Promise(() => undefined);
    await mount();
    expect(rowButton('feature/x')).not.toBeUndefined();
    expect(container.textContent).not.toContain(STRINGS.worktrees.readError);
  });

  it('moves focus to a remaining row when the fresh list no longer holds the focused one', async () => {
    await render(vi.fn());
    leave();
    let answer!: (res: unknown) => void;
    api().list = () => new Promise((resolve) => (answer = resolve));
    await mount();
    act(() => rowButton('feature/x')?.focus());
    await act(async () => answer({ state: 'ok', message: null, entries: [MAIN] }));
    expect(document.activeElement).toBe(rowButton('main'));
  });

  it('shows the loading state for a view with nothing held, never the list of another session', async () => {
    await render(vi.fn());
    leave();
    api().list = () => new Promise(() => undefined);
    await mount({ kind: 'session', id: 'row-2' });
    expect(container.textContent).toContain(STRINGS.worktrees.loading);
    expect(rowButton('feature/x')).toBeUndefined();
    leave();
    // Nor that of the same session's other seh project.
    await mount({ ...SCOPE, project: 'billing' });
    expect(rowButton('feature/x')).toBeUndefined();
  });
});
