// @vitest-environment jsdom
import { createElement, act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Modal } from '../../src/renderer/ui/Dialog';

// The shared Modal (026 D5) renders in a portal, so the DOM is read from the document body.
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
});

async function render(busy: boolean, children: ReactNode = 'body'): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(Modal, { title: 'Any', onClose: () => undefined, busy }, children));
  });
}

function close(): HTMLButtonElement | null {
  return document.body.querySelector<HTMLButtonElement>('button[aria-label="Close"]');
}

describe('the close button of a dialog (017)', () => {
  it('is there, named, and enabled while the dialog is idle', async () => {
    await render(false);
    expect(close()).not.toBeNull();
    expect(close()?.disabled).toBe(false);
  });

  it('is disabled while the dialog is busy, as Cancel and Esc are', async () => {
    await render(true);
    expect(close()?.disabled).toBe(true);
  });
});

describe('the dialog panel can take focus when it has no control (018 Esc)', () => {
  it('is a modal dialog with a heading name, so Esc reaches it in a dialog with only text', async () => {
    await render(false, createElement('p', null, 'text'));
    const dialog = document.body.querySelector('[role="dialog"]');
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(dialog?.getAttribute('aria-labelledby')).toBeTruthy();
  });
});
