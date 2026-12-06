// @vitest-environment jsdom
import { createElement, act, useState, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SegmentedControl } from '../../src/renderer/ui/Forms';
import { Icon } from '../../src/renderer/ui/Icon';
import { DataTable } from '../../src/renderer/ui/Table';
import { Menu, useMenu } from '../../src/renderer/ui/Menu';
import { Button } from '../../src/renderer/ui/Button';

// The shared controls (026) render into the document; each test reads the DOM a user would see.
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

async function render(node: ReactNode): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(node);
  });
}

async function click(el: HTMLElement): Promise<void> {
  await act(async () => {
    el.click();
    await Promise.resolve();
  });
}

describe('segmented control (026 D9)', () => {
  it('reports the chosen item and marks only the selected one', async () => {
    const onChange = vi.fn();
    await render(
      createElement(SegmentedControl<'light' | 'dark'>, {
        label: 'Theme',
        value: 'light',
        onChange,
        items: [
          { id: 'light', label: 'Light' },
          { id: 'dark', label: 'Dark' },
        ],
      }),
    );
    const items = Array.from(document.querySelectorAll<HTMLElement>('.segmented__item'));
    expect(items.map((el) => el.hasAttribute('data-selected'))).toEqual([true, false]);
    await click(items[1]);
    expect(onChange).toHaveBeenCalledWith('dark');
  });
});

describe('icon (026 D3)', () => {
  it('draws the mapped glyph at 16 px with a 1.5 stroke, hidden from assistive technology', async () => {
    await render(createElement(Icon, { name: 'chevron-down' }));
    const svg = document.querySelector('svg[data-icon]');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('width')).toBe('16');
    // absoluteStrokeWidth: 1.5 px drawn on the 16 px box means 1.5 * 24 / 16 in the 24-unit icon grid.
    expect(svg?.getAttribute('stroke-width')).toBe('2.25');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('data table (026 D9, sortable headers)', () => {
  const rows = [
    { id: 'a', name: 'Alpha' },
    { id: 'b', name: 'Beta' },
  ];

  it('marks the sorted column with aria-sort and reports a header press as a new sort', async () => {
    const onSortChange = vi.fn();
    await render(
      createElement(DataTable<(typeof rows)[number]>, {
        label: 'Prices',
        columns: [
          { id: 'name', label: 'Name', sortable: true, isRowHeader: true },
          { id: 'size', label: 'Size', sortable: true },
        ],
        rows,
        renderCell: (row, col) => (col === 'name' ? row.name : '1'),
        sortDescriptor: { column: 'name', direction: 'descending' },
        onSortChange,
        emptyState: 'none',
      }),
    );
    const headers = Array.from(document.querySelectorAll<HTMLElement>('[role="columnheader"]'));
    expect(headers.find((h) => h.textContent?.includes('Name'))?.getAttribute('aria-sort')).toBe('descending');
    expect(headers.find((h) => h.textContent?.includes('Size'))?.getAttribute('aria-sort')).toBe('none');
    await click(headers.find((h) => h.textContent?.includes('Size')) as HTMLElement);
    expect(onSortChange).toHaveBeenCalledWith(expect.objectContaining({ column: 'size' }));
  });
});

describe('menu (026 D8)', () => {
  function Harness({ onEdit }: { onEdit: () => void }) {
    const menu = useMenu();
    const [, setTick] = useState(0);
    return createElement(
      'div',
      null,
      createElement(Button, { type: 'button', onPress: (e: { target: EventTarget | null }) => { menu.toggleFrom(e.target as HTMLElement); setTick((n) => n + 1); } }, 'Actions'),
      createElement(Menu, { menu, label: 'Actions', items: [{ key: 'edit', label: 'Edit', onSelect: onEdit }] }),
    );
  }

  it('opens from its button, lists the items as menu items, and runs the chosen item once', async () => {
    const onEdit = vi.fn();
    await render(createElement(Harness, { onEdit }));
    expect(document.querySelector('[role="menu"]')).toBeNull();
    await click(document.querySelector('button') as HTMLElement);
    const item = document.querySelector<HTMLElement>('[role="menuitem"]');
    expect(item?.textContent).toContain('Edit');
    await click(item as HTMLElement);
    expect(onEdit).toHaveBeenCalledTimes(1);
  });
});
