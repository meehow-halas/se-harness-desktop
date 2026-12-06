// @vitest-environment jsdom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommandPalette } from '../../src/renderer/projects/CommandPalette';
import type { PaletteItem } from '../../src/renderer/projects/shortcutTargets';

// 025 B1 rows: a shared context is a sub-heading, "Show all sessions" lists the rest in place with focus kept in the field.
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

const items: PaletteItem[] = [1, 2, 3, 4, 5, 6, 7].map((n) => ({
  id: `session:s${n}`,
  group: 'Sessions',
  name: `session ${n}`,
  context: 'Shop / Main',
  status: 'working',
  sessionId: `s${n}`,
  recency: n,
}));

async function renderPalette(): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(CommandPalette, { items, status: 'ready', onRetry: vi.fn(), onRun: vi.fn(), onClose: vi.fn() }));
  });
}

const field = (): HTMLInputElement => {
  const el = container.querySelector<HTMLInputElement>('input[role="combobox"]');
  if (!el) throw new Error('no field');
  return el;
};

describe('empty-query palette rows (025)', () => {
  it('shows a shared context once as a sub-heading and keeps it in each accessible name', async () => {
    await renderPalette();
    const subheadings = [...container.querySelectorAll('.palette__subgroup')].map((h) => h.textContent);
    expect(subheadings).toEqual(['Shop / Main']);
    const rows = [...container.querySelectorAll<HTMLElement>('[role="option"]')];
    // Most recent first: session 7 leads the recent group.
    expect(rows.find((r) => r.querySelector('.palette__name')?.textContent === 'session 7')?.getAttribute('aria-label')).toBe(
      'session 7, Shop / Main, Working',
    );
    // The run shows its context once, so no row repeats it visibly.
    expect(container.querySelector('.palette__context')).toBeNull();
  });

  it('a Show all row with the rest counted in its name, and Enter expands it keeping focus in the field', async () => {
    await renderPalette();
    const showAll = [...container.querySelectorAll<HTMLElement>('[role="option"]')].find((r) => r.textContent?.includes('Show all sessions'));
    expect(showAll?.getAttribute('aria-label')).toBe('Show all sessions, 2 more');
    field().focus();
    await act(async () => {
      showAll?.click();
    });
    const groups = [...container.querySelectorAll('[role="group"]')].map((g) => g.getAttribute('aria-label'));
    expect(groups).toEqual(['Sessions']);
    expect(container.querySelectorAll('[role="option"]').length).toBe(7);
    expect(container.querySelector('[role="status"]')?.textContent).toBe('2 more sessions shown');
    expect(document.activeElement).toBe(field());
  });

  it('typing collapses the expanded list back to the recent group', async () => {
    await renderPalette();
    const showAll = [...container.querySelectorAll<HTMLElement>('[role="option"]')].find((r) => r.textContent?.includes('Show all sessions'));
    await act(async () => {
      showAll?.click();
    });
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(field(), 'session');
      field().dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect([...container.querySelectorAll('[role="group"]')].map((g) => g.getAttribute('aria-label'))).toEqual(['Sessions']);
    expect(container.querySelector('[role="status"]')?.textContent).toBe('');
  });
});
