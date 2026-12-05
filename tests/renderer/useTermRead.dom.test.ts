// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTermRead, type ReadToken } from '../../src/renderer/sessions/useTermRead';

// 023: the token reader behind tile previews follows the theme, caches values and retries empty ones.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let read: ReadToken;
let values: Record<string, string>;
let lookups: number;

function Probe() {
  read = useTermRead();
  return null;
}

beforeEach(() => {
  values = {};
  lookups = 0;
  vi.spyOn(window, 'getComputedStyle').mockImplementation(
    () =>
      ({
        getPropertyValue: (token: string) => {
          lookups += 1;
          return values[token] ?? '';
        },
      }) as CSSStyleDeclaration,
  );
  document.documentElement.setAttribute('data-theme', 'light');
  root = createRoot(document.createElement('div'));
  act(() => root.render(createElement(Probe)));
});

afterEach(() => {
  act(() => root.unmount());
  document.documentElement.removeAttribute('data-theme');
  vi.restoreAllMocks();
});

describe('useTermRead', () => {
  it('reads a token once per theme and returns it trimmed', () => {
    values['--term-bg'] = ' #101010 ';
    expect(read('--term-bg')).toBe('#101010');
    expect(read('--term-bg')).toBe('#101010');
    expect(lookups).toBe(1);
  });

  it('asks again while a token is still empty', () => {
    expect(read('--term-fg')).toBe('');
    values['--term-fg'] = '#eeeeee';
    expect(read('--term-fg')).toBe('#eeeeee');
  });

  it('gives a new reader with the new values after a theme switch', async () => {
    values['--term-bg'] = '#ffffff';
    const first = read;
    expect(first('--term-bg')).toBe('#ffffff');
    values['--term-bg'] = '#000000';
    await act(async () => {
      document.documentElement.setAttribute('data-theme', 'dark');
    });
    expect(read).not.toBe(first);
    expect(read('--term-bg')).toBe('#000000');
  });
});
