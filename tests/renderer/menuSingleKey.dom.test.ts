// @vitest-environment jsdom
import { act, createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Menu, useMenu, type MenuItem } from '../../src/renderer/ui/Menu';
import { projectMenuItems, workspaceMenuItems } from '../../src/renderer/projects/objectMenus';
import { menuActionsFor, sessionMenuItems } from '../../src/renderer/sessions/sessionMenu';
import { HarnessRow } from '../../src/renderer/settings/HarnessesView';
import { PricesView } from '../../src/renderer/settings/PricesView';
import type { HarnessProfileDto } from '../../src/shared/api';
import { itemKeys } from './menuItemText';

// 097: one key press runs a menu item.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = '';
});

async function render(element: ReactElement): Promise<void> {
  await act(async () => root.render(element));
}

function Host({ items }: { items: MenuItem[] }): ReactElement {
  const menu = useMenu();
  return createElement(
    'div',
    null,
    createElement('button', { id: 'opener', onClick: (e: { currentTarget: HTMLElement }) => menu.openAtElement(e.currentTarget) }, 'open'),
    createElement(Menu, { menu, label: 'Test', items }),
  );
}

async function open(items: MenuItem[]): Promise<void> {
  await render(createElement(Host, { items }));
  await click();
}

// The menu takes focus a moment after it mounts.
async function click(): Promise<void> {
  await act(async () => document.getElementById('opener')?.click());
  for (let i = 0; i < 50 && !document.querySelector('[role="menu"]')?.contains(document.activeElement); i++) {
    await act(async () => new Promise((r) => setTimeout(r, 10)));
  }
  expect(document.querySelector('[role="menu"]')?.contains(document.activeElement)).toBe(true);
}

async function press(code: string, key: string, init: KeyboardEventInit = {}, target: Element | null = document.activeElement): Promise<KeyboardEvent> {
  const event = new KeyboardEvent('keydown', { code, key, bubbles: true, cancelable: true, ...init });
  await act(async () => {
    target?.dispatchEvent(event);
  });
  return event;
}

const release = (code: string): boolean => window.dispatchEvent(new KeyboardEvent('keyup', { code }));
const isOpen = (): boolean => document.querySelector('[role="menu"]') !== null;
const focused = (): string => document.activeElement?.textContent ?? '';

const spies = () => ({ alpha: vi.fn(), rename: vi.fn(), off: vi.fn(), soft: vi.fn() });
const items = (s: ReturnType<typeof spies>): MenuItem[] => [
  { key: 'alpha', label: 'Alpha', onSelect: s.alpha },
  { key: 'rename', label: 'Rename', menuKey: 'R', onSelect: s.rename },
  { key: 'off', label: 'Off', menuKey: 'S', disabled: true, onSelect: s.off },
  { key: 'soft', label: 'Soft', menuKey: 'E', disabled: true, softDisabled: true, onSelect: s.soft },
  { key: 'tail', label: 'Tail', onSelect: () => undefined },
];

describe('menu item keys (097)', () => {
  it.each([
    ['plain', 'r', {}],
    ['with Shift', 'R', { shiftKey: true }],
    ['with Caps Lock', 'R', { modifierCapsLock: true }],
    ['on a non-Latin layout', 'к', {}],
  ])('runs the item on its physical key, %s', async (_name, key, init) => {
    const s = spies();
    let focusAtRun: Element | null = null;
    s.rename.mockImplementation(() => (focusAtRun = document.activeElement));
    // What Enter does is the reference: same focus at the moment of the choice and after it.
    await open(items(s));
    await press('ArrowDown', 'ArrowDown');
    await press('Enter', 'Enter');
    const [enterAtRun, enterAfter] = [focusAtRun, document.activeElement];
    await click();
    const event = await press('KeyR', key, init);
    release('KeyR');
    expect(s.rename).toHaveBeenCalledTimes(2);
    expect(event.defaultPrevented).toBe(true);
    expect(isOpen()).toBe(false);
    expect((focusAtRun as Element | null)?.tagName).toBe((enterAtRun as Element | null)?.tagName);
    expect(document.activeElement).toBe(enterAfter);
    expect(document.activeElement).toBe(document.getElementById('opener'));
  });

  it('a held key does not reach what the action opened, until it is released', async () => {
    const s = spies();
    const field = document.createElement('input');
    document.body.appendChild(field);
    s.rename.mockImplementation(() => field.focus());
    await open(items(s));
    await press('KeyR', 'r');
    expect((await press('KeyR', 'r', { repeat: true })).defaultPrevented).toBe(true);
    release('KeyR');
    expect((await press('KeyR', 'r')).defaultPrevented).toBe(false);
    expect(s.rename).toHaveBeenCalledTimes(1);
  });

  it('a repeat of a key pressed before the menu opened runs nothing', async () => {
    const s = spies();
    await open(items(s));
    await press('KeyR', 'r', { repeat: true });
    expect(s.rename).not.toHaveBeenCalled();
    expect(isOpen()).toBe(true);
  });

  it.each([{ metaKey: true }, { ctrlKey: true }, { altKey: true }])('a key with %o is not a menu key', async (init) => {
    const s = spies();
    await open(items(s));
    await press('KeyR', 'r', init);
    expect(s.rename).not.toHaveBeenCalled();
    expect(isOpen()).toBe(true);
  });

  it.each([
    ['a letter of no item', 'KeyT', 't'],
    ['the first letter of an item without a key', 'KeyA', 'a'],
    ['the key of a disabled item', 'KeyS', 's'],
    ['the key of a soft-disabled item', 'KeyE', 'e'],
  ])('%s leaves the menu open and focus where it was', async (_name, code, key) => {
    const s = spies();
    await open(items(s));
    await press('End', 'End');
    const before = focused();
    expect(before).toBe('Tail');
    await press(code, key);
    expect(isOpen()).toBe(true);
    expect(focused()).toBe(before);
    expect(Object.values(s).every((spy) => spy.mock.calls.length === 0)).toBe(true);
  });

  it('arrows and Escape work as before', async () => {
    await open(items(spies()));
    await press('ArrowDown', 'ArrowDown');
    expect(focused()).toBe('RenameR');
    await press('Escape', 'Escape');
    expect(isOpen()).toBe(false);
  });

  it('a menu without keys keeps type-to-focus', async () => {
    await open([
      { key: 'a', label: 'Alpha', onSelect: () => undefined },
      { key: 't', label: 'Tail', onSelect: () => undefined },
    ]);
    await press('KeyT', 't');
    expect(focused()).toBe('Tail');
  });

  it('shows the keycap apart from the chord and keeps it out of the accessible name', async () => {
    await open([{ key: 'search', label: 'Search history', shortcut: 'Cmd+F', menuKey: 'F', onSelect: () => undefined }]);
    const item = document.querySelector('[role="menuitem"]') as HTMLElement;
    expect(item.getAttribute('aria-keyshortcuts')).toBe('F');
    expect(item.querySelector('.menu__chord')?.textContent).toBe('Cmd+F');
    const keycap = item.querySelector('kbd.menu__key') as HTMLElement;
    expect(keycap.textContent).toBe('F');
    expect(keycap.getAttribute('aria-hidden')).toBe('true');
  });
});

// The spec's table: the keys, and no other item has one. The panel menus are asserted in their own tests.
describe('keys of each menu (097)', () => {
  const keyed = (list: MenuItem[]): Record<string, string> => Object.fromEntries(list.filter((i) => i.menuKey !== undefined).map((i) => [i.key, i.menuKey as string]));

  it('session, in every state: keys never move to another item', () => {
    const run = () => undefined;
    const all = { search: 'F', shell: 'S', rename: 'R', delete: 'A' };
    expect(keyed(sessionMenuItems(menuActionsFor('running', 2, false, true), run))).toEqual(all);
    expect(keyed(sessionMenuItems(menuActionsFor('killed', 0, true), run))).toEqual(all);
  });

  it('project and workspace', () => {
    const run = () => undefined;
    expect(keyed(projectMenuItems(run))).toEqual({ newWorkspace: 'N', edit: 'E', shell: 'S', files: 'F' });
    expect(keyed(workspaceMenuItems(run))).toEqual({ newSession: 'N', shell: 'S', files: 'F', edit: 'E' });
  });

  async function openRow(name: string): Promise<void> {
    await act(async () => {
      const trigger = document.querySelector<HTMLElement>(`button[aria-label="Actions for ${name}"]`);
      trigger?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      trigger?.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
    });
  }

  it('harness profile: E only', async () => {
    const onEdit = vi.fn();
    const profile: HarnessProfileDto = { id: 'x', name: 'Mine', command: 'my-cli', resolvedPath: null, status: { level: 'ready', reason: null } };
    await render(createElement(HarnessRow, { profile, onEdit, onDelete: () => undefined }));
    await openRow('Mine');
    expect(itemKeys()).toEqual([['Edit', 'E'], ['Set as default', null], ['Delete', null]]);
    await press('KeyE', 'e');
    release('KeyE');
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it('price row: E only', async () => {
    const price = { provider: 'p', model: 'm1', input: 1, cacheWrite5m: null, cacheWrite1h: null, cacheRead: null, output: 2 };
    (window as unknown as { seh: unknown }).seh = { prices: { overrides: async () => [price], unpriced: async () => [], shippedVersion: async () => '1' } };
    await render(createElement(PricesView));
    await openRow('m1');
    expect(itemKeys()).toEqual([['Edit', 'E'], ['Remove…', null]]);
  });
});
