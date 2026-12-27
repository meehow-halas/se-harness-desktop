// @vitest-environment jsdom
import { createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ChangesPanel } from '../../src/renderer/changes/ChangesPanel';
import { STRINGS } from '../../src/renderer/projects/strings';
import { WorktreeSelect } from '../../src/renderer/worktrees/WorktreeSelect';
import { WorktreesPanel } from '../../src/renderer/worktrees/WorktreesPanel';
import { EMPTY_SNAPSHOT } from '../../src/shared/changes';

// 110: the repository of a seh directory is left to seh and the user; Changes and Worktrees say so and offer nothing.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOTES = {
  notes: {
    state: { notes: [], removed: null },
    add: () => undefined,
    edit: () => undefined,
    remove: () => undefined,
    clear: () => undefined,
    markInserted: () => undefined,
    restore: () => undefined,
    replaceRefs: () => undefined,
    draft: '',
    setDraft: () => undefined,
    composer: null,
    setComposer: () => undefined,
  },
  inputStatus: 'idle' as const,
  onInsertText: () => undefined,
};

let root: Root;
let container: HTMLDivElement;
let state: 'seh-dir' | 'no-repo';

beforeEach(() => {
  state = 'seh-dir';
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  (window as { seh?: unknown }).seh = {
    worktrees: { list: async () => ({ state, message: null, entries: [] }) },
    changes: { status: async () => ({ ...EMPTY_SNAPSHOT, state }) },
  };
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function show(element: ReactElement): Promise<void> {
  await act(async () => {
    root.render(element);
  });
}

const changes = (id: string): ReactElement =>
  createElement(ChangesPanel, { scope: { kind: 'session', id }, name: 's', onReveal: () => undefined, ...NOTES });
const worktrees = (): ReactElement =>
  createElement(WorktreesPanel, { scope: { kind: 'session', id: 'w' }, onChoose: () => undefined, onOpenInTerminal: () => undefined });

it('shows Changes as a status with no control of the repository', async () => {
  await show(changes('a'));
  await vi.waitFor(() => expect(container.querySelector('[role="status"].changes-panel__state')?.textContent).toBe(STRINGS.worktrees.sehDirGit));
  expect(container.querySelectorAll('button')).toHaveLength(0);
  expect(container.querySelector('.worktree-select')).toBeNull();
  expect(container.querySelector('[role="alert"]')).toBeNull();
});

it('shows Worktrees as a status with no count and no Refresh', async () => {
  await show(worktrees());
  await vi.waitFor(() => expect(container.querySelector('[role="status"]')?.textContent).toBe(STRINGS.worktrees.sehDirGit));
  expect(container.querySelectorAll('button')).toHaveLength(0);
  expect(container.querySelector('.worktrees-panel__head')).toBeNull();
});

it('keeps the text of a directory outside any repository', async () => {
  state = 'no-repo';
  await show(worktrees());
  await vi.waitFor(() => expect(container.querySelector('[role="status"]')?.textContent).toBe(STRINGS.worktrees.notRepo));
  await show(changes('b'));
  await vi.waitFor(() => expect(container.querySelector('.changes-panel__state')?.textContent).toBe(STRINGS.changes.noRepo));
});

it('returns a view of a chosen worktree to the session and shows no select', async () => {
  const onVanished = vi.fn();
  await show(createElement(WorktreeSelect, { scope: { kind: 'session', id: 'v' }, value: '/gone', onChange: () => undefined, onVanished }));
  await vi.waitFor(() => expect(onVanished).toHaveBeenCalledTimes(1));
  expect(container.querySelector('.worktree-select')).toBeNull();
});
