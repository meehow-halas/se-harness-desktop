// @vitest-environment jsdom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CommandPalette } from '../../src/renderer/projects/CommandPalette';
import type { PaletteItem } from '../../src/renderer/projects/shortcutTargets';

// 022: session rows show the 011 status badge with text and the unread marker; archived rows show their final status.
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

const items: PaletteItem[] = [
  { id: 'session:a', group: 'Sessions', name: 'api-refactor', context: 'Shop / Backend', status: 'maybe_needs_input', unread: true },
  { id: 'session:b', group: 'Sessions', name: 'api tests', context: 'Shop / Backend', status: 'error' },
  { id: 'workspace:w', group: 'Workspaces', name: 'api gateway', context: 'Shop' },
  { id: 'archived:z', group: 'Archived sessions', name: 'api spike', context: 'Lab / Main', finalStatus: 'Lost' },
];

async function renderPalette(): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(CommandPalette, { items, status: 'ready', onRetry: vi.fn(), onRun: vi.fn(), onClose: vi.fn() }));
  });
}

async function type(text: string): Promise<void> {
  const field = container.querySelector<HTMLInputElement>('input[role="combobox"]');
  if (!field) throw new Error('no field');
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(field, text);
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

const option = (name: string): HTMLElement | undefined =>
  [...container.querySelectorAll<HTMLElement>('[role="option"]')].find((o) => o.querySelector('.palette__name')?.textContent === name);

describe('palette rows (022)', () => {
  it('a session row shows its status as text and its unread marker, and names both', async () => {
    await renderPalette();
    await type('api');
    const row = option('api-refactor');
    expect(row?.querySelector('.status-badge__text')?.textContent).toBe('Maybe needs input');
    expect(row?.querySelector('.unread-dot')).not.toBeNull();
    expect(row?.getAttribute('aria-label')).toBe('api-refactor, Shop / Backend, Maybe needs input, unread');
    const other = option('api tests');
    expect(other?.querySelector('.status-badge__text')?.textContent).toBe('Error');
    expect(other?.querySelector('.unread-dot')).toBeNull();
  });

  it('a workspace row has no badge and its accessible name keeps its context (025)', async () => {
    await renderPalette();
    await type('gateway');
    const row = option('api gateway');
    expect(row?.querySelector('.status-badge, .badge')).toBeNull();
    expect(row?.getAttribute('aria-label')).toBe('api gateway, Shop');
  });

  it('an archived row sits in the last group with its final status as a neutral badge', async () => {
    await renderPalette();
    await type('api');
    const groups = [...container.querySelectorAll('[role="group"]')].map((g) => g.getAttribute('aria-label'));
    expect(groups.at(-1)).toBe('Archived sessions');
    const row = option('api spike');
    expect(row?.querySelector('.badge')?.textContent).toBe('Lost');
    expect(row?.querySelector('.status-badge')).toBeNull();
    expect(row?.querySelector('[data-icon="archive"]')).not.toBeNull();
  });

  it('with an empty query no archived row shows', async () => {
    await renderPalette();
    expect(option('api spike')).toBeUndefined();
    expect(option('api-refactor')).toBeDefined();
  });
});
