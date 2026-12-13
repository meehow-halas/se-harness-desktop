// @vitest-environment jsdom
import { createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TabPanelBox, Tabs, type TabItem } from '../../src/renderer/ui/Tabs';

// 055: one tab strip look. The tabs are a real tablist: selection follows aria-selected, arrow keys and Home/End move
// between tabs, the panel is labelled by its tab, and the extra controls on the strip stay outside the tablist.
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
  vi.restoreAllMocks();
});

const items: TabItem[] = [
  { id: 'terminal', label: 'Terminal', title: 'Terminal (Ctrl+`)' },
  { id: 'files', label: 'Files' },
  { id: 'changes', label: 'Changes' },
];

// A controlled strip, like the session pane: the selection lives in the parent.
function Strip({ onChange, extra }: { onChange(id: string): void; extra?: boolean }) {
  const [selected, setSelected] = useState('terminal');
  return createElement(
    Tabs,
    {
      label: 'Session kinds',
      items,
      selectedId: selected,
      compact: true,
      bar: extra ? createElement('button', { type: 'button' }, 'Hide') : undefined,
      onSelectionChange: (id: string) => {
        setSelected(id);
        onChange(id);
      },
    },
    createElement(TabPanelBox, { id: selected }, createElement('p', null, `panel ${selected}`)),
  );
}

function render(onChange: (id: string) => void, extra = false): void {
  root = createRoot(container);
  act(() => root?.render(createElement(Strip, { onChange, extra })));
}

function tabs(): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>('[role="tab"]')];
}

function press(el: HTMLElement, key: string): void {
  act(() => {
    el.focus();
    el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

describe('tab strip roles and selection (055 UX 5)', () => {
  it('renders a tablist of tabs with exactly one selected tab', () => {
    render(() => undefined);
    expect(container.querySelector('[role="tablist"]')?.getAttribute('aria-label')).toBe('Session kinds');
    expect(tabs().map((tab) => tab.textContent)).toEqual(['Terminal', 'Files', 'Changes']);
    expect(tabs().map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
  });

  it('labels the single panel by the selected tab', () => {
    render(() => undefined);
    const panel = container.querySelector('[role="tabpanel"]');
    expect(panel?.textContent).toBe('panel terminal');
    expect(panel?.getAttribute('aria-labelledby')).toBe(tabs()[0].id);
  });

  it('moves the selection with the arrow keys, Home and End', () => {
    const onChange = vi.fn();
    render(onChange);
    press(tabs()[0], 'ArrowRight');
    expect(onChange).toHaveBeenLastCalledWith('files');
    expect(tabs()[1].getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tabs()[1]);
    press(tabs()[1], 'End');
    expect(onChange).toHaveBeenLastCalledWith('changes');
    expect(document.activeElement).toBe(tabs()[2]);
    press(tabs()[2], 'Home');
    expect(onChange).toHaveBeenLastCalledWith('terminal');
    expect(document.activeElement).toBe(tabs()[0]);
  });

  it('keeps the extra controls outside the tablist', () => {
    render(() => undefined, true);
    const hide = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Hide');
    expect(hide).toBeDefined();
    expect(hide?.closest('[role="tablist"]')).toBeNull();
    expect(hide?.closest('.tabs__bar')).not.toBeNull();
  });
});
