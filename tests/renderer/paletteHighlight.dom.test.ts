// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommandPalette } from '../../src/renderer/projects/CommandPalette';
import type { PaletteItem } from '../../src/renderer/projects/shortcutTargets';

// 095: which row an empty query preselects, and that rows arriving late never move the highlight.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLDivElement;
let onRun: ReturnType<typeof vi.fn>;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  onRun = vi.fn();
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
});

const session = (id: string, recency: number, group: 'Sessions' | 'Needs input' = 'Sessions'): PaletteItem => ({
  id: `${group === 'Sessions' ? 'session' : 'needs'}:${id}`,
  group,
  name: `task ${id}`,
  context: 'Shop / Main',
  sessionId: id,
  recency,
});
const newSession: PaletteItem = { id: 'action:newSession', group: 'Actions', name: 'New session', context: '', forSession: true };
const settings: PaletteItem = { id: 'action:settings', group: 'Actions', name: 'Settings', context: '' };

type Props = Partial<Parameters<typeof CommandPalette>[0]>;

async function render(items: PaletteItem[], props: Props = {}): Promise<void> {
  root = root ?? createRoot(container);
  await act(async () => {
    root?.render(createElement(CommandPalette, { items, status: 'ready', onRetry: vi.fn(), onRun, onClose: vi.fn(), ...props }));
  });
}

const field = (): HTMLInputElement => {
  const el = container.querySelector<HTMLInputElement>('input[role="combobox"]');
  if (el === null) throw new Error('no field');
  return el;
};
const highlighted = (): string | undefined => container.querySelector('[aria-selected="true"] .palette__name')?.textContent ?? undefined;

async function press(key: string): Promise<void> {
  await act(async () => {
    field().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

async function type(text: string): Promise<void> {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(field(), text);
    field().dispatchEvent(new Event('input', { bubbles: true }));
  });
}

describe('empty-query preselection (095)', () => {
  it('takes the first Needs input row that is not the open session', async () => {
    await render([newSession, session('a', 9, 'Needs input'), session('b', 8, 'Needs input'), session('c', 10)], { openSessionId: 'a' });
    expect(highlighted()).toBe('task b');
  });

  it('else the first recent session that is not the open one, below the session actions', async () => {
    await render([newSession, session('a', 9), session('b', 8)], { openSessionId: 'a' });
    expect(highlighted()).toBe('task b');
  });

  it('else the open session, so Enter never creates one', async () => {
    await render([newSession, session('a', 9)], { openSessionId: 'a' });
    await press('Enter');
    expect(onRun).toHaveBeenCalledWith(expect.objectContaining({ id: 'session:a' }));
  });

  it.each(['loading', 'error'] as const)('highlights nothing while sessions are %s, and Enter does nothing', async (status) => {
    await render([newSession, settings], { status });
    expect(highlighted()).toBeUndefined();
    await press('Enter');
    expect(onRun).not.toHaveBeenCalled();
    await press('ArrowUp');
    expect(highlighted()).toBe('Settings');
  });

  it('preselects when the sessions arrive, unless the highlight was moved first', async () => {
    await render([newSession, settings], { status: 'loading' });
    await render([newSession, settings, session('b', 1)]);
    expect(highlighted()).toBe('task b');
    act(() => root?.unmount());
    root = null;
    await render([newSession, settings], { status: 'loading' });
    await press('ArrowDown');
    await render([newSession, settings, session('b', 1)]);
    expect(highlighted()).toBe('New session');
  });
});

const worktree: PaletteItem = { id: 'worktree:/r/x', group: 'Worktrees', name: 'set-up', matchName: 'set-up', context: 'x', chips: ['current'] };

describe('late rows and the worktree read (095)', () => {
  it('keeps the highlighted row when a better-ranked row arrives', async () => {
    await render([settings], { worktreesStatus: 'loading' });
    await type('set');
    expect(highlighted()).toBe('Settings');
    await render([worktree, settings]);
    expect(highlighted()).toBe('Settings');
  });

  it('shows loading rows, not "No results", while nothing else matches', async () => {
    await render([settings], { worktreesStatus: 'loading' });
    await type('zzz');
    expect(container.querySelector('.palette__skeleton')).not.toBeNull();
    expect(container.textContent).not.toContain('No results');
  });

  it('puts a session before a worktree and a worktree before an action on a tie', async () => {
    await render([settings, worktree, { ...session('set', 1), name: 'set task' }]);
    await type('set');
    expect([...container.querySelectorAll('[role="group"]')].map((g) => g.getAttribute('aria-label'))).toEqual(['Sessions', 'Worktrees', 'Actions']);
  });
});

describe('the highlighted row stays in view (095)', () => {
  it('is scrolled to on open and when the highlight moves', async () => {
    const seen: (string | null | undefined)[] = [];
    HTMLElement.prototype.scrollIntoView = function (this: HTMLElement) {
      seen.push(this.querySelector('.palette__name')?.textContent);
    };
    try {
      await render([newSession, session('a', 9), session('b', 8)], { openSessionId: 'a' });
      await press('ArrowDown');
      expect(seen).toEqual(['task b', 'New session']);
    } finally {
      delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
    }
  });
});
