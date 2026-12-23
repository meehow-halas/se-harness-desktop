// @vitest-environment jsdom
import { createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SidebarSearchButton } from '../../src/renderer/projects/SidebarSearchButton';
import { CommandPalette } from '../../src/renderer/projects/CommandPalette';
import type { PaletteItem } from '../../src/renderer/projects/shortcutTargets';
import { primaryChord } from '../../src/shared/shortcuts';

// 022: the sidebar Search button opens the palette, its tooltip shows the platform's palette chord, and the palette
// returns focus to it on close unless a picked result moved focus to its own target.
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

// An action: the empty query lists no workspace rows (095).
const items: PaletteItem[] = [{ id: 'action:settings', group: 'Actions', name: 'Settings', context: '' }];

// The sidebar button plus the palette, wired as ProjectsView does. `onRun` may move focus to a target (a frame).
function Host(props: { onRun(item: PaletteItem): void }) {
  const [open, setOpen] = useState(false);
  return createElement(
    'div',
    null,
    createElement(SidebarSearchButton, { chord: primaryChord('palette', 'mac'), onOpen: () => setOpen(true) }),
    createElement('div', { id: 'frame', tabIndex: 0 }, 'frame'),
    open
      ? createElement(CommandPalette, {
          items,
          status: 'ready',
          onRetry: vi.fn(),
          onRun: (item: PaletteItem) => {
            setOpen(false);
            props.onRun(item);
          },
          onClose: () => setOpen(false),
        })
      : null,
  );
}

async function render(onRun: (item: PaletteItem) => void = vi.fn()): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(Host, { onRun }));
  });
}

const button = (): HTMLButtonElement => {
  const b = container.querySelector<HTMLButtonElement>('button[aria-label="Search"]');
  if (!b) throw new Error('no Search button');
  return b;
};
const field = (): HTMLInputElement | null => container.querySelector<HTMLInputElement>('input[role="combobox"]');

async function press(key: string): Promise<void> {
  await act(async () => {
    field()?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

describe('sidebar Search button (022)', () => {
  it('shows the palette chord of each platform in its tooltip', async () => {
    for (const platform of ['mac', 'linux'] as const) {
      act(() => {
        root = root ?? createRoot(container);
        root.render(createElement(SidebarSearchButton, { chord: primaryChord('palette', platform), onOpen: vi.fn() }));
      });
      const expected = platform === 'mac' ? 'Search (⌘K)' : 'Search (Ctrl+Shift+K)';
      // The tooltip is a React Aria Tooltip, shown on keyboard focus (026 D10).
      button().focus();
      await act(async () => undefined);
      expect(document.body.querySelector('[role="tooltip"]')?.textContent).toBe(expected);
      expect(container.querySelector('.tree-search__tip')?.textContent).toBe(expected);
    }
  });

  it('opens the palette with focus in its field; Esc returns focus to the button', async () => {
    await render();
    await act(async () => button().click());
    expect(field()).not.toBeNull();
    expect(document.activeElement).toBe(field());
    await press('Escape');
    expect(field()).toBeNull();
    expect(document.activeElement).toBe(button());
  });

  it('a picked result that focuses its own target keeps that focus', async () => {
    const onRun = () => document.getElementById('frame')?.focus();
    await render(onRun);
    await act(async () => button().click());
    await press('Enter');
    expect(field()).toBeNull();
    expect(document.activeElement?.id).toBe('frame');
  });
});
