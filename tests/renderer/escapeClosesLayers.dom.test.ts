// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Modal } from '../../src/renderer/projects/dialogs';
import { CommandPalette } from '../../src/renderer/projects/CommandPalette';

// Esc closes the topmost dialog and the palette even when focus is not inside them (on the body).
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

function pressEscapeOnBody(): void {
  (document.activeElement as HTMLElement | null)?.blur();
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
}

describe('Esc closes layers without focus inside them (025 follow-up)', () => {
  it('a Modal closes on Esc when the focus is on the body', async () => {
    const onClose = vi.fn();
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement(Modal, { title: 'Keyboard shortcuts', onClose }, createElement('p', null, 'text')));
    });
    pressEscapeOnBody();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('a busy Modal ignores Esc', async () => {
    const onClose = vi.fn();
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement(Modal, { title: 'Saving', onClose, busy: true }, createElement('p', null, 'text')));
    });
    pressEscapeOnBody();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('the command palette closes on Esc when the focus is on the body', async () => {
    const onClose = vi.fn();
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement(CommandPalette, { items: [], status: 'ready', onRetry: vi.fn(), onRun: vi.fn(), onClose }));
    });
    pressEscapeOnBody();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
