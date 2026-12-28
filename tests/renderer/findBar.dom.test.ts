// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FilesSplit } from '../../src/renderer/files/FilesSplit';
import { FIND_EVENT, inFindField, inSearchField } from '../../src/renderer/find/FindBar';

// 120: the find field of a shown document. jsdom has no layout or highlights: the count, keys and focus are checked.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  (window as { seh?: unknown }).seh = { settings: { get: async (_k: string, fallback: unknown) => fallback, set: async () => undefined } };
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  delete (window as { seh?: unknown }).seh;
  vi.unstubAllGlobals();
});

const wait = (): Promise<void> => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const column = (): HTMLElement => container.querySelector('.files-split__preview') as HTMLElement;
const bar = (): Element | null => container.querySelector('.find-bar');
const input = (): HTMLInputElement => container.querySelector('.find-bar input') as HTMLInputElement;
const count = (): string => container.querySelector('.find-bar__count')?.textContent ?? '';

async function show(documentKey: string, text: string): Promise<void> {
  await act(async () =>
    root.render(
      createElement(FilesSplit, {
        documentKey,
        tree: null,
        preview: createElement(
          'div',
          { className: 'files-preview__content', tabIndex: 0 },
          createElement('pre', { 'data-find-text': '' }, text),
        ),
      }),
    ),
  );
  await wait();
}

async function chord(): Promise<void> {
  await act(async () => void column().dispatchEvent(new CustomEvent(FIND_EVENT)));
  await wait();
}

async function type(value: string): Promise<void> {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input(), value);
    input().dispatchEvent(new Event('input', { bubbles: true }));
  });
  await wait();
}

async function key(name: string, shiftKey = false): Promise<void> {
  await act(async () => void input().dispatchEvent(new KeyboardEvent('keydown', { key: name, shiftKey, bubbles: true, cancelable: true })));
  await wait();
}

describe('find in a document (120)', () => {
  it('opens focused, counts, steps both ways with wrapping, and Esc returns to the document', async () => {
    await show('a', 'one two one');
    expect(bar()).toBeNull();
    await chord();
    expect(document.activeElement).toBe(input());
    expect(input().labels?.[0]?.textContent).toBe('Find in document');
    expect(inFindField() && inSearchField()).toBe(true);
    expect(count()).toBe('');
    await type('ONE');
    expect(count()).toBe('1 of 2');
    await key('Enter');
    expect(count()).toBe('2 of 2');
    await key('Enter');
    expect(count()).toBe('1 of 2');
    await key('Enter', true);
    expect(count()).toBe('2 of 2');
    await type('nothing');
    expect(count()).toBe('No matches');
    expect(container.querySelector('[aria-label="Next match (Enter)"]')?.getAttribute('aria-disabled')).toBe('true');
    await key('Escape');
    expect(bar()).toBeNull();
    expect(document.activeElement).toBe(container.querySelector('.files-preview__content'));
  });

  it('searches again when the shown text changes, and closes for another document', async () => {
    await show('a', 'one');
    await chord();
    await type('one');
    await show('a', 'one one one');
    await wait();
    expect(count()).toBe('1 of 3');
    expect(input().value).toBe('one');
    await show('b', 'one');
    expect(bar()).toBeNull();
  });
});
