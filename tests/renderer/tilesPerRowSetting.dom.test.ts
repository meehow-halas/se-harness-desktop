// @vitest-environment jsdom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GeneralView } from '../../src/renderer/settings/GeneralView';

// 047: Settings > General > Canvas card with the "Session tiles per row" field.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Stored = Record<string, unknown>;
let root: Root | null = null;
let container: HTMLDivElement;
let writes: [string, unknown][];
let failWrites: boolean;

function install(stored: Stored): void {
  (window as { seh?: unknown }).seh = {
    settings: {
      get: (key: string, fallback?: unknown) => Promise.resolve(key in stored ? stored[key] : fallback),
      set: (key: string, value: unknown) => {
        writes.push([key, value]);
        return failWrites ? Promise.reject(new Error('disk full')) : Promise.resolve();
      },
    },
    app: { accessibilityEnabled: () => Promise.resolve(false), keepAwakeState: () => Promise.resolve('idle') },
  };
}

async function render(): Promise<void> {
  root = createRoot(container);
  await act(async () => root?.render(createElement(GeneralView)));
}

function input(): HTMLInputElement {
  const el = document.getElementById('tiles-per-row');
  if (!(el instanceof HTMLInputElement)) throw new Error('no tiles-per-row input');
  return el;
}

// Types a value the way a user does (input and change events), then leaves the field, which saves it (blur).
async function typeAndLeave(text: string): Promise<void> {
  const el = input();
  await act(async () => {
    el.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(el, text);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    el.blur();
  });
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  writes = [];
  failWrites = false;
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  delete (window as { seh?: unknown }).seh;
});

describe('Canvas settings field (047)', () => {
  it('shows the default 3 on a fresh install, labelled, with the range and new-sessions-only hint', async () => {
    install({});
    await render();
    expect(input().value).toBe('3');
    const label = document.querySelector(`label[for="tiles-per-row"]`);
    expect(label?.textContent).toBe('Session tiles per row');
    const hint = input().closest('.field')?.querySelector('.field-hint');
    expect(hint?.textContent).toContain('1 to 6');
    expect(hint?.textContent).toContain('Applies to new sessions only.');
  });

  it('shows the stored value', async () => {
    install({ 'canvas.tilesPerRow': 4 });
    await render();
    expect(input().value).toBe('4');
  });

  it('saves a valid value on blur', async () => {
    install({ 'canvas.tilesPerRow': 3 });
    await render();
    await typeAndLeave('5');
    expect(writes).toContainEqual(['canvas.tilesPerRow', 5]);
  });

  it('refuses an out-of-range value: no save, inline error linked to the field, last saved value kept', async () => {
    install({ 'canvas.tilesPerRow': 3 });
    await render();
    await typeAndLeave('7');
    expect(writes).toEqual([]);
    const error = input().closest('.field')?.querySelector('.field-error') ?? null;
    expect(error?.textContent).toBe('Enter a whole number from 1 to 6.');
    const describedBy = input().getAttribute('aria-describedby') ?? '';
    expect(describedBy.split(' ').some((id) => document.getElementById(id) === error)).toBe(true);
  });

  it('reverts to the last saved value and shows the error when the save fails', async () => {
    install({ 'canvas.tilesPerRow': 3 });
    failWrites = true;
    await render();
    await typeAndLeave('5');
    expect(writes).toContainEqual(['canvas.tilesPerRow', 5]);
    expect(input().value).toBe('3');
    expect(container.textContent).toContain('Could not save this setting. Try again.');
  });

  it('saves on Enter in the field, once', async () => {
    install({ 'canvas.tilesPerRow': 3 });
    await render();
    const el = input();
    await act(async () => {
      el.focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(el, '4');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(writes.filter(([key]) => key === 'canvas.tilesPerRow')).toEqual([['canvas.tilesPerRow', 4]]);
  });

  it('refuses an empty value with the error, and the error clears on the next edit', async () => {
    install({ 'canvas.tilesPerRow': 3 });
    await render();
    await typeAndLeave('');
    expect(writes).toEqual([]);
    expect(input().closest('.field')?.querySelector('.field-error')?.textContent).toBe('Enter a whole number from 1 to 6.');
    await act(async () => {
      input().focus();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input(), '2');
      input().dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(input().closest('.field')?.querySelector('.field-error')).toBeNull();
  });
});
