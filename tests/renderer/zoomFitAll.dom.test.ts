// @vitest-environment jsdom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ZoomControl } from '../../src/renderer/projects/ZoomControl';

// 025 B3 button: an icon button "Fit all" left of the zoom button, running the same action as the menu item.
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

describe('zoom toolbar Fit all (025)', () => {
  it('has a Fit all icon button left of the zoom button and runs onFitAll', async () => {
    const onFitAll = vi.fn();
    root = createRoot(container);
    await act(async () => {
      root?.render(
        createElement(ZoomControl, { zoom: 100, min: 25, max: 200, onZoomIn: vi.fn(), onZoomOut: vi.fn(), onReset: vi.fn(), onFitAll }),
      );
    });
    const buttons = [...container.querySelectorAll<HTMLButtonElement>('.zoom-toolbar > button')];
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Fit all', 'Zoom 100%']);
    const fit = buttons[0];
    fit?.focus();
    await act(async () => undefined);
    expect(document.body.querySelector('[role="tooltip"]')?.textContent).toBe('Fit all');
    expect(fit?.classList.contains('icon-button')).toBe(true);
    fit?.focus();
    await act(async () => {
      fit?.click();
    });
    expect(onFitAll).toHaveBeenCalledTimes(1);
    // Focus stays on the button after use (025).
    expect(document.activeElement).toBe(fit);
  });
});
