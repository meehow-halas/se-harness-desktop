// @vitest-environment jsdom
import { act, createElement, useRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useKeptFocus } from '../../src/renderer/ui/useKeptFocus';

// 137 D7: where focus goes when refreshed contents no longer hold the focused element.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

interface Shown {
  rows: string[];
  search: boolean;
  refresh: boolean;
}

function Pane({ rows, search, refresh }: Shown) {
  const pane = useRef<HTMLDivElement>(null);
  useKeptFocus(pane);
  return createElement(
    'div',
    { className: 'side-pane' },
    createElement('button', { role: 'tab', 'aria-selected': true, id: 'tab' }, 'Files'),
    createElement(
      'div',
      { ref: pane },
      search ? createElement('div', { className: 'list-toolbar' }, createElement('input', { id: 'search' })) : null,
      refresh ? createElement('button', { 'aria-label': 'Refresh files', id: 'refresh' }) : null,
      createElement(
        'div',
        { role: 'tree' },
        rows.map((name, i) => createElement('div', { key: name, id: name, role: 'treeitem', tabIndex: i === 0 ? 0 : -1 }, name)),
      ),
    ),
  );
}

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const show = (shown: Shown): void => act(() => root.render(createElement(Pane, shown)));
const focus = (id: string): void => act(() => document.getElementById(id)?.focus());
const focused = (): string => document.activeElement?.id ?? '';

describe('kept focus', () => {
  it.each([
    ['the list tab stop', { rows: ['other'], search: true, refresh: true }, 'other'],
    ['the search field', { rows: [], search: true, refresh: true }, 'search'],
    ['Refresh', { rows: [], search: false, refresh: true }, 'refresh'],
    ['the selected side-pane tab', { rows: [], search: false, refresh: false }, 'tab'],
  ])('moves to %s', (_name, after, expected) => {
    show({ rows: ['gone', 'other'], search: true, refresh: true });
    focus('gone');
    show(after);
    expect(focused()).toBe(expected);
  });

  it('takes no focus after the pointer left the pane', () => {
    show({ rows: ['gone', 'other'], search: true, refresh: true });
    focus('gone');
    act(() => {
      (document.activeElement as HTMLElement).blur();
      document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    });
    show({ rows: ['other'], search: true, refresh: true });
    expect(focused()).toBe('');
  });
});
