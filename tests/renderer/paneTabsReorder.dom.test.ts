// @vitest-environment jsdom
import { act, createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PANE_ORDER_KEY } from '../../src/renderer/shells/paneOrder';
import { resetPaneOrder } from '../../src/renderer/shells/paneOrderStore';
import { SidePane } from '../../src/renderer/shells/SidePane';
import type { PaneKind } from '../../src/renderer/shells/sessionLayout';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { Tabs } from '../../src/renderer/ui/Tabs';

// 118: side pane tabs are reordered by dragging and from their menu. jsdom has no layout: every tab is 100px wide.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SESSION: readonly PaneKind[] = ['shell', 'changes', 'files', 'worktrees', 'artifacts'];
const TAB = 100;

let root: Root;
let container: HTMLDivElement;
let get: ReturnType<typeof vi.fn<(key: string) => Promise<unknown>>>;
let set: ReturnType<typeof vi.fn<(key: string, value: unknown) => Promise<void>>>;
let opened: string[];
let pressed: string[];
let listWidth: number;

const box = (left: number, width: number): DOMRect => ({ left, width, right: left + width, top: 0, bottom: 30, height: 30, x: left, y: 0, toJSON: () => ({}) });

beforeEach(() => {
  resetPaneOrder();
  opened = [];
  pressed = [];
  listWidth = 500;
  get = vi.fn(async () => null);
  set = vi.fn(async () => undefined);
  Object.assign(window, { seh: { settings: { get, set } } });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    if (this.getAttribute('role') === 'tab') {
      const all = [...(this.parentElement?.querySelectorAll('[role="tab"]') ?? [])];
      return box(all.indexOf(this) * TAB - (this.parentElement?.scrollLeft ?? 0), TAB);
    }
    return box(0, listWidth);
  });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

function Pane({ kinds, first }: { kinds: readonly PaneKind[]; first: PaneKind }) {
  const [kind, setKind] = useState<PaneKind>(first);
  return createElement(
    SidePane,
    {
      kind,
      kinds,
      name: 'one',
      hideLabel: 'Hide',
      onHide: () => undefined,
      onKindChange: (next: PaneKind) => {
        opened.push(next);
        setKind(next);
      },
      onKindPress: (next: PaneKind) => pressed.push(next),
    },
    createElement('textarea', { 'aria-label': 'content' }),
  );
}

async function render(kinds: readonly PaneKind[] = SESSION, first: PaneKind = 'shell'): Promise<void> {
  await act(async () => root.render(createElement(ToastProvider, null, createElement(Pane, { kinds, first }))));
}

const tabs = (): HTMLElement[] => [...container.querySelectorAll<HTMLElement>('[role="tab"]')];
const names = (): string[] => tabs().map((tab) => tab.textContent ?? '');
const tab = (name: string): HTMLElement => tabs().find((t) => t.textContent === name) as HTMLElement;
const line = (): HTMLElement | null => container.querySelector<HTMLElement>('.tabs__drop');
const frame = () => act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));

function pointer(target: EventTarget, type: string, x: number, init: Partial<PointerEventInit> = {}): void {
  act(() => {
    target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1, ...init }));
  });
}
const down = (name: string, x: number, init?: Partial<PointerEventInit>) => pointer(tab(name).querySelector('.tabs__label') as Element, 'pointerdown', x, init);
const move = (x: number) => pointer(window, 'pointermove', x);
const up = (x: number) => pointer(window, 'pointerup', x);
const click = (name: string) => act(() => void tab(name).dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 })));
const key = (target: Element, name: string, init: KeyboardEventInit = {}) =>
  act(() => void target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init })));

async function drag(name: string, to: number): Promise<void> {
  const from = names().indexOf(name) * TAB + TAB / 2;
  down(name, from);
  move(to);
  up(to);
  await frame();
}

const menuItem = (label: string): HTMLElement =>
  [...document.querySelectorAll<HTMLElement>('[role="menuitem"]')].find((item) => item.textContent === label) as HTMLElement;

async function choose(label: string): Promise<void> {
  await act(async () => void menuItem(label).click());
  await frame();
  await frame();
}

const START = ['Terminal', 'Changes', 'Files', 'Worktrees', 'Artifacts'];
const FILES_FIRST = ['Terminal', 'Files', 'Changes', 'Worktrees', 'Artifacts'];

describe('dragging side pane tabs (118)', () => {
  it('moves a tab between two others, saves the order and opens only the dragged tab', async () => {
    await render();
    await drag('Files', 120);
    expect(names()).toEqual(FILES_FIRST);
    expect(set).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledWith(PANE_ORDER_KEY, ['shell', 'files', 'changes', 'worktrees', 'artifacts', 'tasks']);
    expect(opened).toEqual(['files']);
  });

  it('drops before the first and after the last tab, also from outside the strip', async () => {
    await render();
    await drag('Files', -300);
    expect(names()[0]).toBe('Files');
    await drag('Files', 900);
    expect(names()[4]).toBe('Files');
  });

  it('marks the landing gap, dims the dragged tab and shows no tooltip', async () => {
    await render();
    down('Files', 250);
    move(120);
    expect(line()?.style.left).toBe('99px');
    expect(tab('Files').classList.contains('tabs__tab--dragged')).toBe(true);
    expect(container.querySelector('.tabs__label[title]')).toBeNull();
    expect(document.body.classList.contains('tab-dragging')).toBe(true);
    move(-50);
    expect(line()?.style.left).toBe('0px');
    move(900);
    expect(line()?.style.left).toBe('498px');
    // Either side of the dragged tab changes nothing.
    move(210);
    expect(line()).toBeNull();
    move(340);
    expect(line()).toBeNull();
    up(340);
    expect(line()).toBeNull();
    expect(document.body.classList.contains('tab-dragging')).toBe(false);
    expect(set).not.toHaveBeenCalled();
    expect(names()).toEqual(START);
  });

  it('takes a press with less than 4px of movement as a click', async () => {
    await render();
    down('Files', 250);
    move(253);
    expect(line()).toBeNull();
    up(253);
    click('Files');
    expect(pressed).toEqual(['files']);
    expect(set).not.toHaveBeenCalled();
  });

  it('does not take the release after a drag as a click, and takes the next one', async () => {
    await render();
    await drag('Files', 120);
    click('Files');
    expect(pressed).toEqual([]);
    down('Files', 150);
    up(150);
    click('Files');
    expect(pressed).toEqual(['files']);
  });

  it('drags with the primary button only, and leaves a Ctrl+click on macOS to the menu', async () => {
    vi.spyOn(window.navigator, 'userAgent', 'get').mockReturnValue('Macintosh');
    await render();
    down('Files', 250, { button: 2 });
    move(20);
    expect(line()).toBeNull();
    down('Files', 250, { ctrlKey: true });
    move(20);
    expect(line()).toBeNull();
    expect(opened).toEqual([]);
  });

  it('ends without a change on Escape, which reaches nothing else', async () => {
    await render();
    const heard = vi.fn();
    const content = container.querySelector('textarea') as HTMLTextAreaElement;
    content.addEventListener('keydown', heard);
    down('Files', 250);
    move(20);
    content.focus();
    key(content, 'Escape', { code: 'Escape' });
    // Held down: its repeats reach nothing either.
    key(content, 'Escape', { code: 'Escape', repeat: true });
    expect(heard).not.toHaveBeenCalled();
    expect(line()).toBeNull();
    up(20);
    expect(set).not.toHaveBeenCalled();
    expect(names()).toEqual(START);
    act(() => void content.dispatchEvent(new KeyboardEvent('keyup', { key: 'Escape', code: 'Escape', bubbles: true })));
    key(content, 'Escape', { code: 'Escape' });
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['a cancelled pointer', () => pointer(window, 'pointercancel', 20)],
    ['a window losing focus', () => act(() => void window.dispatchEvent(new Event('blur')))],
  ])('ends without a change on %s', async (_name, end) => {
    await render();
    down('Files', 250);
    move(20);
    end();
    expect(line()).toBeNull();
    up(20);
    expect(set).not.toHaveBeenCalled();
    expect(names()).toEqual(START);
  });

  it('scrolls a narrow strip while the pointer is held near its edge', async () => {
    listWidth = 200;
    await render();
    const list = container.querySelector('[role="tablist"]') as HTMLElement;
    let left = 0;
    Object.defineProperty(list, 'scrollLeft', { get: () => left, set: (value: number) => (left = Math.max(0, Math.min(300, value))) });
    vi.useFakeTimers();
    down('Terminal', 50);
    move(190);
    act(() => void vi.advanceTimersByTime(1000));
    expect(left).toBe(300);
    up(190);
    vi.useRealTimers();
    expect(names()[4]).toBe('Terminal');
  });

  it('leaves focus in the content that had it', async () => {
    await render();
    const content = () => container.querySelector('textarea') as HTMLTextAreaElement;
    down('Files', 250);
    content().focus();
    move(20);
    up(20);
    await frame();
    expect(document.activeElement).toBe(content());
  });

  it('follows the new order with arrow keys, Home and End', async () => {
    await render();
    await drag('Files', 20);
    for (const [from, pressedKey, to] of [
      ['Files', 'ArrowRight', 'Terminal'],
      ['Terminal', 'End', 'Artifacts'],
      ['Artifacts', 'Home', 'Files'],
    ]) {
      act(() => tab(from).focus());
      key(tab(from), pressedKey);
      expect(document.activeElement).toBe(tab(to));
    }
  });

  it('shows no label before the stored order is read, then the stored order', async () => {
    let answer: (value: unknown) => void = () => undefined;
    get.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await render(['shell', 'files']);
    const list = () => container.querySelector('[role="tablist"]') as HTMLElement;
    expect(list().classList.contains('tabs__list--pending')).toBe(true);
    for (const event of [
      new MouseEvent('contextmenu', { bubbles: true, cancelable: true }),
      new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true }),
    ]) {
      act(() => void tab('Terminal').dispatchEvent(event));
      expect(event.defaultPrevented).toBe(false);
    }
    expect(document.querySelector('[role="menu"]')).toBeNull();
    await act(async () => answer(['files']));
    expect(list().classList.contains('tabs__list--pending')).toBe(false);
    expect(names()).toEqual(['Files', 'Terminal']);
  });

  it('goes back and names the failure when the order cannot be saved', async () => {
    set.mockRejectedValue(new Error('disk full.'));
    await render();
    act(() => tab('Terminal').focus());
    key(tab('Terminal'), 'F10', { shiftKey: true });
    await choose('Move right');
    expect(names()).toEqual(START);
    expect(document.body.textContent).toContain('Could not save the tab order: disk full');
    expect([...document.querySelectorAll('button')].some((button) => button.textContent === 'Retry')).toBe(false);
    expect(document.activeElement).toBe(tab('Terminal'));
  });
});

describe('the tab menu (118)', () => {
  const status = () => [...container.querySelectorAll('[role="status"]')].map((el) => el.textContent).join('');

  it('moves the tab by one place from the keyboard, keeps focus and announces the position', async () => {
    await render(SESSION, 'files');
    act(() => tab('Files').focus());
    key(tab('Files'), 'ContextMenu');
    expect(document.querySelector('[role="menu"]')?.getAttribute('aria-label')).toBe('Files tab options');
    await choose('Move left');
    expect(names()).toEqual(FILES_FIRST);
    expect(document.activeElement).toBe(tab('Files'));
    expect(status()).toBe('Files tab moved, position 2 of 5');
    expect(opened).toEqual([]);
  });

  it('gives focus back to a tab that loses it when the tabs move', async () => {
    let fail: (reason: Error) => void = () => undefined;
    set.mockImplementation(() => new Promise((_resolve, reject) => (fail = reject)));
    await render();
    act(() => tab('Terminal').focus());
    key(tab('Terminal'), 'F10', { shiftKey: true });
    await choose('Move right');
    // As a browser does when it moves the focused element: the move back drops its focus.
    const list = container.querySelector('[role="tablist"]') as HTMLElement;
    const observer = new MutationObserver(() => (document.activeElement as HTMLElement).blur());
    observer.observe(list, { childList: true });
    await act(async () => fail(new Error('no')));
    await frame();
    observer.disconnect();
    expect(names()).toEqual(START);
    expect(document.activeElement).toBe(tab('Terminal'));
  });

  it('opens on right-click without opening the tab', async () => {
    await render();
    act(() => void tab('Artifacts').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 450 })));
    expect(menuItem('Move right').getAttribute('aria-disabled')).toBe('true');
    expect(menuItem('Move left').getAttribute('aria-disabled')).toBeNull();
    await choose('Move left');
    expect(names()).toEqual(['Terminal', 'Changes', 'Files', 'Artifacts', 'Worktrees']);
    expect(tab('Terminal').getAttribute('aria-selected')).toBe('true');
    expect(opened).toEqual([]);
  });

  it('disables Move left on the first tab', async () => {
    await render();
    act(() => tab('Terminal').focus());
    key(tab('Terminal'), 'F10', { shiftKey: true });
    expect(menuItem('Move left').getAttribute('aria-disabled')).toBe('true');
  });
});

describe('other tab strips (118)', () => {
  it('neither drag nor offer a menu', async () => {
    await act(async () =>
      root.render(
        createElement(Tabs, { label: 'Other', items: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], selectedId: 'a', onSelectionChange: () => undefined }),
      ),
    );
    down('A', 50);
    move(190);
    expect(line()).toBeNull();
    up(190);
    const menu = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    act(() => void tab('A').dispatchEvent(menu));
    expect(menu.defaultPrevented).toBe(false);
    expect(names()).toEqual(['A', 'B']);
  });
});
