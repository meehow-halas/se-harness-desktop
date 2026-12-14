// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NoteComposer, type ComposerProps } from '../../src/renderer/notes/NoteComposer';

// DOM test (058): the note field's keys. Enter adds, Cmd/Ctrl+Enter adds and inserts, Shift+Enter is a newline, Esc
// cancels, and an empty note is valid (the hint says it adds the reference only).
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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

function props(overrides: Partial<ComposerProps> = {}): ComposerProps {
  return {
    references: ['src/a.ts:10-12'],
    position: { left: 0, top: 0 },
    value: 'Why?',
    shortcutHint: 'Enter add · Cmd/Ctrl+Enter add and insert',
    onChange: vi.fn(),
    onAdd: vi.fn(),
    onCancel: vi.fn(),
    ...overrides,
  };
}

async function render(p: ComposerProps): Promise<HTMLTextAreaElement> {
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(NoteComposer, p));
  });
  const area = container.querySelector('textarea');
  if (area === null) throw new Error('the note field is not rendered');
  return area;
}

function press(area: HTMLTextAreaElement, init: KeyboardEventInit): void {
  act(() => {
    area.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));
  });
}

describe('note field keys', () => {
  it('Enter adds the note without inserting it', async () => {
    const p = props();
    const area = await render(p);
    press(area, { key: 'Enter' });
    expect(p.onAdd).toHaveBeenCalledExactlyOnceWith(false);
  });

  it('Cmd/Ctrl+Enter adds the note and asks for the insertion', async () => {
    const p = props();
    const area = await render(p);
    press(area, { key: 'Enter', metaKey: true });
    press(area, { key: 'Enter', ctrlKey: true });
    expect(p.onAdd).toHaveBeenNthCalledWith(1, true);
    expect(p.onAdd).toHaveBeenNthCalledWith(2, true);
  });

  it('Shift+Enter is a newline: it neither adds nor cancels', async () => {
    const p = props();
    const area = await render(p);
    press(area, { key: 'Enter', shiftKey: true });
    expect(p.onAdd).not.toHaveBeenCalled();
    expect(p.onCancel).not.toHaveBeenCalled();
  });

  it('an Enter that confirms an IME composition neither adds nor cancels', async () => {
    const p = props();
    const area = await render(p);
    act(() => {
      area.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true }));
    });
    expect(p.onAdd).not.toHaveBeenCalled();
  });

  it('Esc cancels', async () => {
    const p = props();
    const area = await render(p);
    press(area, { key: 'Escape' });
    expect(p.onCancel).toHaveBeenCalledOnce();
    expect(p.onAdd).not.toHaveBeenCalled();
  });

  it('an empty note is valid: Enter adds the reference only, and the hint says so', async () => {
    const p = props({ value: '   ' });
    const area = await render(p);
    press(area, { key: 'Enter' });
    expect(p.onAdd).toHaveBeenCalledExactlyOnceWith(false);
    expect(container.textContent).toContain('Empty note adds the reference only');
  });

  it('names the field "Review note" and lists the references', async () => {
    const area = await render(props({ references: ['a.ts:1-2', 'b.ts:9'] }));
    expect(area.getAttribute('aria-label')).toBe('Review note');
    expect(container.textContent).toContain('a.ts:1-2');
    expect(container.textContent).toContain('b.ts:9');
  });
});
