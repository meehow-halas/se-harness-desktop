// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { UnpricedNote } from '../../src/renderer/projects/CostSection';

// The note is read and operated in the DOM: the count text, and a button that opens the Prices section.
let container: HTMLDivElement | null = null;

afterEach(() => {
  container?.remove();
  container = null;
});

async function render(records: number): Promise<HTMLElement> {
  container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(createElement(UnpricedNote, { records }));
  });
  return container;
}

describe('records without a price under the cost summary (015 D10)', () => {
  it('says how many, with a button to Settings > Prices', async () => {
    expect((await render(1)).textContent).toContain('1 record has no price.');
    expect((await render(7)).textContent).toContain('7 records have no price.');
    expect(container?.querySelector('button')?.textContent).toBe('Settings > Prices');
  });

  it('opens the Prices section', async () => {
    window.location.hash = '#projects';
    await render(2);
    const button = container?.querySelector<HTMLButtonElement>('button');
    await act(async () => button?.click());
    expect(window.location.hash).toBe('#settings/prices');
  });
});
