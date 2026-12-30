// @vitest-environment jsdom
import { act, createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetPaneOrder } from '../../src/renderer/shells/paneOrderStore';
import { SidePane } from '../../src/renderer/shells/SidePane';
import type { PaneKind } from '../../src/renderer/shells/sessionLayout';
import { ToastProvider } from '../../src/renderer/ui/Toasts';

// 126: the hide / Back button of the side pane's bar is an icon button next to the view button.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KINDS: readonly PaneKind[] = ['shell', 'changes', 'files'];
const LABELS: Partial<Record<PaneKind, string>> = { shell: 'Hide shell', changes: 'Hide changes', files: 'Hide files' };

let root: Root;
let container: HTMLDivElement;
let hidden: number;

beforeEach(() => {
  resetPaneOrder();
  hidden = 0;
  Object.assign(window, { seh: { settings: { get: vi.fn(async () => null), set: vi.fn(async () => undefined) } } });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function Pane({ session }: { session: boolean }) {
  const [kind, setKind] = useState<PaneKind>('shell');
  return createElement(
    SidePane,
    {
      kind,
      kinds: KINDS,
      name: 'one',
      hideLabel: session ? (LABELS[kind] as string) : 'Back',
      split: session ? { isSplit: true, onToggle: () => undefined } : undefined,
      onHide: () => {
        hidden += 1;
      },
      onKindChange: setKind,
    },
    createElement('textarea', { 'aria-label': 'content' }),
  );
}

async function render(session: boolean): Promise<void> {
  await act(async () => root.render(createElement(ToastProvider, null, createElement(Pane, { session }))));
}

const actions = (): HTMLButtonElement[] => [...container.querySelectorAll<HTMLButtonElement>('.side-pane__actions button')];
const last = (): HTMLButtonElement => actions().at(-1) as HTMLButtonElement;
const icon = (button: HTMLButtonElement): string | null | undefined => button.querySelector('[data-icon]')?.getAttribute('data-icon');
const tooltip = (): string | null | undefined => document.querySelector('[role="tooltip"]')?.textContent;

async function focusByKeyboard(button: HTMLButtonElement): Promise<void> {
  await act(async () => {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    button.focus();
  });
}

async function key(button: HTMLButtonElement, name: string): Promise<void> {
  await act(async () => {
    button.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
    button.dispatchEvent(new KeyboardEvent('keyup', { key: name, bubbles: true, cancelable: true }));
  });
}

describe('session pane', () => {
  it('shows the view button and then an icon-only hide button, outside the tab list', async () => {
    await render(true);
    expect(actions()).toHaveLength(2);
    expect(actions()[0].getAttribute('aria-label')).toContain('Switch to full view');
    expect(last().textContent).toBe('');
    expect(icon(last())).toBe('pane-hide');
    expect(last().className).toContain('icon-button');
    expect(last().className).toContain('compact');
    expect(container.querySelector('[role="tablist"] .side-pane__actions')).toBeNull();
  });

  it('names the button and its tooltip after the shown tab', async () => {
    await render(true);
    expect(last().getAttribute('aria-label')).toBe('Hide shell');
    const changes = [...container.querySelectorAll<HTMLElement>('[role="tab"]')].find((t) => t.textContent === 'Changes') as HTMLElement;
    await act(async () => changes.click());
    expect(last().getAttribute('aria-label')).toBe('Hide changes');
    await focusByKeyboard(last());
    expect(tooltip()).toBe('Hide changes');
  });

  it('hides the pane by click, Enter and Space', async () => {
    await render(true);
    await act(async () => last().click());
    await key(last(), 'Enter');
    await key(last(), ' ');
    expect(hidden).toBe(3);
  });
});

describe('full-body pane', () => {
  it('has one icon-only Back button with the back arrow', async () => {
    await render(false);
    expect(actions()).toHaveLength(1);
    expect(last().getAttribute('aria-label')).toBe('Back');
    expect(last().textContent).toBe('');
    expect(icon(last())).toBe('back');
    await focusByKeyboard(last());
    expect(tooltip()).toBe('Back');
    await act(async () => last().click());
    expect(hidden).toBe(1);
  });
});
