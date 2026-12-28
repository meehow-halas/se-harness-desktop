// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { ListSearch } from '../../src/renderer/find/ListSearchRow';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('ListSearch', () => {
  it('names the field, hands ArrowDown and Enter to the list, and clears on Escape', async () => {
    const down = vi.fn();
    const enter = vi.fn();
    const change = vi.fn();
    const container = document.body.appendChild(document.createElement('div'));
    const root = createRoot(container);
    await act(async () =>
      root.render(createElement(ListSearch, { id: 'q', label: 'Search files', value: 'ab', onChange: change, onArrowDown: down, onEnter: enter })),
    );
    const input = container.querySelector('input') as HTMLInputElement;
    expect(input.labels?.[0]?.textContent ?? input.getAttribute('aria-label')).toBe('Search files');
    const press = async (key: string): Promise<boolean> => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      await act(async () => void input.dispatchEvent(event));
      return event.defaultPrevented;
    };
    expect(await press('ArrowDown')).toBe(true);
    expect(down).toHaveBeenCalledOnce();
    await press('Enter');
    expect(enter).toHaveBeenCalledOnce();
    await press('Escape');
    expect(change).toHaveBeenCalledWith('');
    act(() => root.unmount());
    container.remove();
  });
});
