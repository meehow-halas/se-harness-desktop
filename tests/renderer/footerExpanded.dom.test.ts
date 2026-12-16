// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReviewNotesBar, type ReviewNotesBarProps } from '../../src/renderer/notes/ReviewNotesBar';
import { mayOpenComposer } from '../../src/renderer/notes/editorGuard';
import { STRINGS } from '../../src/renderer/projects/strings';
import type { ReviewNote } from '../../src/shared/reviewNotes';

// DOM tests (060): the footer's expanded state is shared between mounted footers and kept in the store, and a row being
// edited is not disturbed by another row's edit.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const notes: ReviewNote[] = [
  { id: 'n1', text: 'first note', refs: [] },
  { id: 'n2', text: 'second note', refs: [] },
];

function props(overrides: Partial<ReviewNotesBarProps> = {}): ReviewNotesBarProps {
  return {
    notes,
    removed: null,
    warning: null,
    onInsert: vi.fn(),
    onEdit: vi.fn(),
    onDelete: vi.fn(),
    onClear: vi.fn(),
    onRestore: vi.fn(),
    ...overrides,
  };
}

let host: HTMLDivElement;
let roots: Root[] = [];

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
});

afterEach(() => {
  for (const r of roots) act(() => r.unmount());
  roots = [];
  host.remove();
  delete (window as { seh?: unknown }).seh;
  vi.restoreAllMocks();
});

function stubStore(get: () => Promise<unknown>, set: (key: string, value: unknown) => Promise<void>): void {
  (window as { seh?: unknown }).seh = { uiState: { get, set } };
}

function mountBar(into: HTMLElement = host): Root {
  const root = createRoot(into);
  roots.push(root);
  return root;
}

async function render(root: Root, p: ReviewNotesBarProps): Promise<void> {
  await act(async () => {
    root.render(createElement(ReviewNotesBar, p));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function toggle(scope: HTMLElement): HTMLButtonElement | null {
  return scope.querySelector<HTMLButtonElement>('.review-bar__line button');
}

describe('footer expanded state (060)', () => {
  it('a footer expanded in one place is expanded in another mounted footer, and the value is stored', async () => {
    const setSpy = vi.fn(async () => undefined);
    stubStore(async () => false, setSpy);
    const hostA = document.createElement('div');
    const hostB = document.createElement('div');
    document.body.append(hostA, hostB);
    const a = mountBar(hostA);
    const b = mountBar(hostB);
    await render(a, props());
    await render(b, props());
    await act(async () => {
      toggle(hostA)?.click();
    });
    expect(toggle(hostB)?.getAttribute('aria-expanded')).toBe('true');
    expect(setSpy).toHaveBeenCalledWith('review.footerExpanded', true);
    hostA.remove();
    hostB.remove();
  });

  it('a store that rejects or is missing keeps the footer collapsed without throwing', async () => {
    stubStore(
      async () => {
        throw new Error('store down');
      },
      async () => {
        throw new Error('store down');
      },
    );
    const root = mountBar();
    await render(root, props());
    expect(toggle(host)?.getAttribute('aria-expanded')).toBe('false');
    await act(async () => {
      toggle(host)?.click();
    });
    expect(toggle(host)?.getAttribute('aria-expanded')).toBe('true');
  });

  it('with no store at all the footer still opens and closes', async () => {
    delete (window as { seh?: unknown }).seh;
    const root = mountBar();
    await render(root, props());
    expect(toggle(host)?.getAttribute('aria-expanded')).toBe('false');
    await act(async () => {
      toggle(host)?.click();
    });
    expect(toggle(host)?.getAttribute('aria-expanded')).toBe('true');
  });
});

describe('footer Edit while another row is in edit (060)', () => {
  it('the Edit button of a second row takes over the edit; the first row is not saved behind its back', async () => {
    stubStore(
      async () => undefined,
      async () => undefined,
    );
    const onEdit = vi.fn();
    const root = mountBar();
    await render(root, props({ onEdit }));
    await act(async () => {
      toggle(host)?.click();
    });
    const editButtons = Array.from(host.querySelectorAll<HTMLButtonElement>('button')).filter(
      (b) => b.getAttribute('aria-label') === STRINGS.review.editOne(1) || b.getAttribute('aria-label') === STRINGS.review.editOne(2),
    );
    await act(async () => {
      editButtons[0]?.click();
    });
    await act(async () => {
      editButtons[1]?.click();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    const fields = host.querySelectorAll<HTMLTextAreaElement>('textarea');
    expect(fields).toHaveLength(1);
    expect(fields[0].getAttribute('aria-label')).toBe(STRINGS.review.editorField(2));
    expect(document.activeElement).toBe(fields[0]);
    expect(onEdit).not.toHaveBeenCalledWith('n2', expect.anything());
  });
});

// 060 D1-D10: the note editor is a popover outside the rows; one at a time; Save, Cancel, Escape; no save on blur.
describe('note editor popover (060 D1-D10)', () => {
  const editorOf = (): HTMLElement | null => document.body.querySelector<HTMLElement>('[role="dialog"]');
  const field = (): HTMLTextAreaElement | null => document.body.querySelector<HTMLTextAreaElement>(`textarea[aria-label="${STRINGS.review.editorField(1)}"]`);
  const row = (): HTMLElement | null => host.querySelector<HTMLElement>('[role="row"]');

  async function expandedBar(p: ReviewNotesBarProps): Promise<Root> {
    stubStoreMissing();
    const root = mountBar();
    await render(root, p);
    await act(async () => {
      toggle(host)?.click();
    });
    return root;
  }

  function stubStoreMissing(): void {
    delete (window as { seh?: unknown }).seh;
  }

  function editButton(index: number): HTMLButtonElement | undefined {
    return Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.getAttribute('aria-label') === STRINGS.review.editOne(index));
  }

  it('the row has no in-row field while the editor is open, and the editor opens outside the rows', async () => {
    const p = props();
    await expandedBar(p);
    await act(async () => {
      editButton(1)?.click();
    });
    expect(editorOf()).not.toBeNull();
    expect(row()?.querySelector('textarea')).toBeNull();
    expect(row()?.classList.contains('review-bar__row--editing')).toBe(true);
    expect(host.querySelector('.review-bar__edit')).toBeNull();
    expect(editButton(1)?.getAttribute('aria-expanded')).toBe('true');
    expect(editButton(1)?.getAttribute('aria-haspopup')).toBe('dialog');
  });

  it('focus goes into the field on open', async () => {
    await expandedBar(props());
    await act(async () => {
      editButton(1)?.click();
    });
    expect(document.activeElement).toBe(field());
  });

  function typeInto(text: string): void {
    const area = field();
    if (area === null) throw new Error('the editor field is not rendered');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(area, text);
    area.dispatchEvent(new Event('input', { bubbles: true }));
  }

  function buttonNamed(label: string): HTMLButtonElement | undefined {
    return Array.from(document.body.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === label);
  }

  it('Save with changed text calls onEdit with the new text and closes the editor', async () => {
    const onEdit = vi.fn();
    await expandedBar(props({ onEdit }));
    await act(async () => {
      editButton(1)?.click();
    });
    await act(async () => {
      typeInto('changed');
    });
    await act(async () => {
      buttonNamed(STRINGS.review.save)?.click();
    });
    expect(onEdit).toHaveBeenCalledWith('n1', 'changed');
    expect(editorOf()).toBeNull();
  });

  it('Cancel closes the editor and saves nothing', async () => {
    const onEdit = vi.fn();
    await expandedBar(props({ onEdit }));
    await act(async () => {
      editButton(1)?.click();
    });
    await act(async () => {
      typeInto('changed');
    });
    await act(async () => {
      buttonNamed(STRINGS.changes.cancel)?.click();
    });
    expect(onEdit).not.toHaveBeenCalled();
    expect(editorOf()).toBeNull();
  });

  it('Escape in the editor closes only the editor and does not reach the grid', async () => {
    const onEscape = vi.fn();
    await expandedBar(props({ onEscape }));
    await act(async () => {
      editButton(1)?.click();
    });
    const dialog = editorOf();
    await act(async () => {
      dialog?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(editorOf()).toBeNull();
    expect(onEscape).not.toHaveBeenCalled();
  });

  it('a blur of the field neither saves nor closes the editor', async () => {
    const onEdit = vi.fn();
    await expandedBar(props({ onEdit }));
    await act(async () => {
      editButton(1)?.click();
    });
    await act(async () => {
      field()?.blur();
    });
    expect(onEdit).not.toHaveBeenCalled();
    expect(editorOf()).not.toBeNull();
  });

  it('an empty text cannot be saved: Save is aria-disabled and Enter does nothing', async () => {
    const onEdit = vi.fn();
    await expandedBar(props({ onEdit }));
    await act(async () => {
      editButton(1)?.click();
    });
    const area = field();
    await act(async () => {
      if (area !== null) {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(area, '   ');
        area.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    await act(async () => {
      area?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    });
    expect(onEdit).not.toHaveBeenCalled();
    const save = Array.from(document.body.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.textContent === STRINGS.review.save);
    expect(save?.getAttribute('aria-disabled')).toBe('true');
  });

  it('while an edit has changed text, another note cannot replace it: the first editor stays with a notice', async () => {
    await expandedBar(props());
    await act(async () => {
      editButton(1)?.click();
    });
    await act(async () => {
      const area = field();
      if (area !== null) {
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set?.call(area, 'changed');
        area.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    await act(async () => {
      editButton(2)?.click();
    });
    expect(document.body.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(field()?.value).toBe('changed');
    expect(host.textContent).toContain(STRINGS.review.editorBusy);
  });

  it('an edit whose note disappears closes without saving', async () => {
    const onEdit = vi.fn();
    const p = props({ onEdit });
    const root = await expandedBar(p);
    await act(async () => {
      editButton(1)?.click();
    });
    await render(root, props({ onEdit, notes: [notes[1]] }));
    expect(editorOf()).toBeNull();
    expect(onEdit).not.toHaveBeenCalled();
  });

  function keyOn(el: HTMLElement | null, init: KeyboardEventInit): void {
    if (el === null) throw new Error('the element for the key is not rendered');
    act(() => {
      el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
    });
  }

  it('Enter and Cmd/Ctrl+Enter save; Shift+Enter neither saves nor closes', async () => {
    const onEdit = vi.fn();
    await expandedBar(props({ onEdit }));
    await act(async () => {
      editButton(1)?.click();
    });
    await act(async () => {
      typeInto('one');
    });
    keyOn(field(), { key: 'Enter', shiftKey: true });
    expect(onEdit).not.toHaveBeenCalled();
    expect(editorOf()).not.toBeNull();
    keyOn(field(), { key: 'Enter', metaKey: true });
    expect(onEdit).toHaveBeenCalledWith('n1', 'one');
  });

  it('Enter saves when the text is not empty', async () => {
    const onEdit = vi.fn();
    await expandedBar(props({ onEdit }));
    await act(async () => {
      editButton(1)?.click();
    });
    await act(async () => {
      typeInto('two');
    });
    keyOn(field(), { key: 'Enter' });
    expect(onEdit).toHaveBeenCalledWith('n1', 'two');
    expect(editorOf()).toBeNull();
  });

  it('Save clicked with empty text does nothing', async () => {
    const onEdit = vi.fn();
    await expandedBar(props({ onEdit }));
    await act(async () => {
      editButton(1)?.click();
    });
    await act(async () => {
      typeInto('   ');
    });
    await act(async () => {
      buttonNamed(STRINGS.review.save)?.click();
    });
    expect(onEdit).not.toHaveBeenCalled();
    expect(editorOf()).not.toBeNull();
  });

  it('after Save or Cancel the focus goes back to the Edit button that opened the editor', async () => {
    await expandedBar(props());
    await act(async () => {
      editButton(1)?.click();
    });
    await act(async () => {
      buttonNamed(STRINGS.changes.cancel)?.click();
      // The focus returns in the next animation frame.
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(document.activeElement).toBe(editButton(1));
  });

  it('a second Edit on the same note keeps the typed text', async () => {
    await expandedBar(props());
    await act(async () => {
      editButton(1)?.click();
    });
    await act(async () => {
      typeInto('kept');
    });
    await act(async () => {
      editButton(1)?.click();
    });
    expect(field()?.value).toBe('kept');
  });

  it('the editor opens with the note text and its number in the field name', async () => {
    await expandedBar(props());
    await act(async () => {
      editButton(2)?.click();
    });
    const area = document.body.querySelector<HTMLTextAreaElement>(`textarea[aria-label="${STRINGS.review.editorField(2)}"]`);
    expect(area?.value).toBe('second note');
    expect(editorOf()?.getAttribute('aria-label')).toBe(STRINGS.review.editorLabel(2));
  });

  it('the composer may not open over an edit with changed text; an unchanged edit closes and lets it open (D7)', async () => {
    await expandedBar(props());
    await act(async () => {
      editButton(1)?.click();
    });
    await act(async () => {
      typeInto('changed');
    });
    expect(mayOpenComposer()).toBe(false);
    expect(editorOf()).not.toBeNull();
    expect(document.activeElement).toBe(field());
    await act(async () => {
      typeInto(notes[0].text);
    });
    await act(async () => {
      expect(mayOpenComposer()).toBe(true);
    });
    expect(editorOf()).toBeNull();
  });
});
