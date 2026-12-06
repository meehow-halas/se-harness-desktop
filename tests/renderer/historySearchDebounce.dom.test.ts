// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HistorySearchPanel, SEARCH_DEBOUNCE_MS } from '../../src/renderer/sessions/HistorySearchPanel';

// History search runs 300 ms after the last keystroke; Enter runs it at once and cancels the pending one.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLDivElement;
let search: ReturnType<typeof vi.fn>;

const emptyResult = { matches: [], truncated: false };

beforeEach(() => {
  vi.useFakeTimers();
  search = vi.fn(async () => emptyResult);
  (globalThis as unknown as { seh: unknown }).seh = { sessions: { search, jump: vi.fn() } };
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  vi.useRealTimers();
});

function typeText(text: string): void {
  const input = container.querySelector<HTMLInputElement>('#history-query');
  if (!input) throw new Error('no query field');
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, text);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

function pressEnter(): void {
  const form = container.querySelector('form');
  act(() => {
    form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}

async function advance(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe('history search debounce (300 ms)', () => {
  it('searches once, 300 ms after the typing stops', async () => {
    root = createRoot(container);
    await act(async () => root?.render(createElement(HistorySearchPanel, { sessionId: 's1', onClose: vi.fn(), onJumped: vi.fn() })));
    typeText('err');
    await advance(SEARCH_DEBOUNCE_MS - 1);
    expect(search).not.toHaveBeenCalled();
    typeText('error');
    await advance(SEARCH_DEBOUNCE_MS - 1);
    expect(search).not.toHaveBeenCalled();
    await advance(1);
    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith('s1', 'error');
  });

  it('Enter runs the search at once and the pending debounced one does not run again', async () => {
    root = createRoot(container);
    await act(async () => root?.render(createElement(HistorySearchPanel, { sessionId: 's1', onClose: vi.fn(), onJumped: vi.fn() })));
    typeText('build');
    pressEnter();
    expect(search).toHaveBeenCalledTimes(1);
    await advance(SEARCH_DEBOUNCE_MS * 2);
    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith('s1', 'build');
  });
});
