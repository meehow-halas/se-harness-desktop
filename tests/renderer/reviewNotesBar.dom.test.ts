// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReviewNotesBar, type ReviewNotesBarProps } from '../../src/renderer/notes/ReviewNotesBar';
import type { ReviewNote } from '../../src/shared/reviewNotes';

// DOM test (058): the list bar shows the notes, its messages, and the actions the user presses. The callbacks are
// spies: the insertion gate and the stores are tested elsewhere.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const note = (id: string, text: string): ReviewNote => ({
  id,
  text,
  refs: [
    {
      path: 'src/lib/parser.ts',
      absolutePath: '/work/repo/src/lib/parser.ts',
      startLine: 7,
      endLine: 9,
      side: 'new',
      quote: [{ type: 'add', text: 'parse(input);' }],
      codeChanged: false,
    },
  ],
});

let root: Root | null = null;
let container: HTMLDivElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  vi.restoreAllMocks();
});

function spies(): Omit<ReviewNotesBarProps, 'notes' | 'removed' | 'warning'> {
  return {
    onInsert: vi.fn(),
    onEdit: vi.fn(),
    onDelete: vi.fn(),
    onClear: vi.fn(),
    onRestore: vi.fn(),
  };
}

async function render(props: ReviewNotesBarProps): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(ReviewNotesBar, props));
  });
}

function button(label: string): HTMLButtonElement | undefined {
  return Array.from(container.querySelectorAll('button')).find(
    (b) => b.textContent?.trim() === label || b.getAttribute('aria-label') === label,
  );
}

describe('review notes bar', () => {
  it('is absent when there are no notes and nothing to restore', async () => {
    await render({ notes: [], removed: null, warning: null, ...spies() });
    expect(container.querySelector('[aria-label="Review notes"]')).toBeNull();
  });

  it('shows the count and inserts all notes when nothing is selected', async () => {
    const actions = spies();
    await render({ notes: [note('a', 'one'), note('b', 'two')], removed: null, warning: null, ...actions });
    expect(container.textContent).toContain('2 notes');
    await act(async () => {
      button('Insert')?.click();
    });
    expect(actions.onInsert).toHaveBeenCalledWith(null);
  });

  it('ctrl-click selects a row, so Insert and Delete act on the selection only', async () => {
    const actions = spies();
    await render({ notes: [note('a', 'one'), note('b', 'two')], removed: null, warning: null, ...actions });
    await act(async () => {
      button('Insert')?.click();
    });
    // Expand the list, then select the second row.
    await act(async () => {
      button('Show notes')?.click();
    });
    const rows = container.querySelectorAll('[role="row"]');
    expect(rows).toHaveLength(2);
    await act(async () => {
      (rows[1] as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }));
    });
    expect(button('Insert selected (1)')).toBeDefined();
    await act(async () => {
      button('Insert selected (1)')?.click();
    });
    expect(actions.onInsert).toHaveBeenLastCalledWith(['b']);
    expect(button('Delete selected (1)')).toBeDefined();
  });

  it('names the deleted count in the singular and offers Restore', async () => {
    const actions = spies();
    await render({ notes: [note('a', 'one')], removed: { kind: 'deleted', count: 1 }, warning: null, ...actions });
    const status = container.querySelector('[role="status"]');
    expect(status?.textContent).toBe('Deleted 1 note');
    await act(async () => {
      button('Restore')?.click();
    });
    expect(actions.onRestore).toHaveBeenCalledOnce();
  });

  it('shows the blocked reason in the status area and keeps the notes', async () => {
    const actions = spies();
    await render({
      notes: [note('a', 'one')],
      removed: null,
      warning: { text: 'Answer the agent first', tone: 'blocked' },
      ...actions,
    });
    expect(container.querySelector('[role="status"]')?.textContent).toBe('Answer the agent first');
    expect(container.textContent).toContain('1 note');
  });

  it('deletes one note by its trash button, without a confirmation step', async () => {
    const actions = spies();
    await render({ notes: [note('a', 'one'), note('b', 'two')], removed: null, warning: null, ...actions });
    await act(async () => {
      button('Show notes')?.click();
    });
    await act(async () => {
      button('Delete note 2')?.click();
    });
    expect(actions.onDelete).toHaveBeenCalledWith(['b']);
  });
});
