// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { TextField } from '../../src/renderer/ui/Forms';

// 023 requirement 6: a control whose field shows an error is marked invalid and linked to its error text (026 D10).
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLDivElement | null = null;

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container?.remove();
  container = null;
});

async function render(error: string | null, extra: { 'aria-invalid'?: boolean } = {}): Promise<HTMLInputElement> {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(TextField, { id: 'x', label: 'Name', value: '', onChange: () => undefined, error, ...extra }));
  });
  const input = container.querySelector('input');
  if (!input) throw new Error('no input');
  return input;
}

describe('TextField', () => {
  it('marks the control invalid and links the error while there is one', async () => {
    const input = await render('Enter a name.');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const errorId = container?.querySelector('.field-error')?.id;
    expect(errorId).toBeTruthy();
    expect(input.getAttribute('aria-describedby')).toContain(errorId ?? '');
    expect(container?.querySelector('label')?.getAttribute('for')).toBe(input.id);
  });

  it('adds no invalid mark without an error', async () => {
    const input = await render(null);
    expect(input.hasAttribute('aria-invalid')).toBe(false);
  });
});
