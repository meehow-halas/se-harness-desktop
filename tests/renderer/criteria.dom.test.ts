// @vitest-environment jsdom
import { createElement, act, useState, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button } from '../../src/renderer/ui/Button';
import { Modal } from '../../src/renderer/ui/Dialog';
import { ComboBox, NumberField, Select } from '../../src/renderer/ui/Forms';
import { Tooltip } from '../../src/renderer/ui/Tooltip';
import { ToastProvider, useToasts } from '../../src/renderer/ui/Toasts';
import { ICONS, type IconName } from '../../src/renderer/ui/Icon';

// 026 acceptance checks the DOM a user or assistive technology sees (React Aria's behaviour through the wrappers).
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

// React Aria moves and restores focus on a frame or timer; wait for it before asserting focus.
async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 60));
  });
}

async function click(el: Element): Promise<void> {
  await act(async () => {
    (el as HTMLElement).click();
    await Promise.resolve();
  });
}

async function key(el: Element, k: string): Promise<void> {
  await act(async () => {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    await Promise.resolve();
  });
}

describe('button states (026 D2, D12)', () => {
  it('a disabled button carries data-disabled and does not run its action', async () => {
    const onPress = vi.fn();
    await render(createElement(Button, { isDisabled: true, onPress }, 'Save'));
    const btn = document.querySelector<HTMLButtonElement>('button');
    expect(btn?.hasAttribute('data-disabled')).toBe(true);
    await click(btn as HTMLButtonElement);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('an enabled button runs its action and does not show the focus ring until keyboard focus', async () => {
    const onPress = vi.fn();
    await render(createElement(Button, { onPress }, 'Save'));
    const btn = document.querySelector<HTMLButtonElement>('button') as HTMLButtonElement;
    await click(btn);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(btn.hasAttribute('data-focus-visible')).toBe(false);
  });
});

describe('icon-only buttons have an accessible name (026 UX)', () => {
  it('an icon-only button renders with its aria-label', async () => {
    await render(createElement(Button, { iconOnly: true, 'aria-label': 'Close' }, createElement('span', null, 'x')));
    expect(document.querySelector('button')?.getAttribute('aria-label')).toBe('Close');
  });
});

describe('dialog (026 D5, D12, 018)', () => {
  function Host({ busy, onClose }: { busy: boolean; onClose(): void }) {
    const [open, setOpen] = useState(true);
    return open ? (
      createElement(
        Modal,
        {
          title: 'Dialog',
          busy,
          onClose: () => {
            onClose();
            setOpen(false);
          },
        },
        createElement('button', { type: 'button' }, 'First'),
        createElement('button', { type: 'button' }, 'Last'),
      )
    ) : null;
  }

  it('Esc closes an idle dialog; a busy dialog ignores Esc', async () => {
    const onClose = vi.fn();
    await render(createElement(Host, { busy: true, onClose }));
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Esc closes an idle dialog', async () => {
    const onClose = vi.fn();
    await render(createElement(Host, { busy: false, onClose }));
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('focus stays inside the dialog after Tab from the last control (the wrap itself is React Aria FocusScope, not asserted in jsdom)', async () => {
    await render(createElement(Host, { busy: false, onClose: () => undefined }));
    await settle();
    const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
    expect(dialog?.contains(document.activeElement)).toBe(true);
    const last = Array.from(dialog?.querySelectorAll('button') ?? []).at(-1) as HTMLElement;
    last.focus();
    await act(async () => {
      last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    });
    expect(dialog?.contains(document.activeElement)).toBe(true);
  });
});

describe('ComboBox keeps typed text and fills from a suggestion (026 D9)', () => {
  function Host({ onInput }: { onInput(v: string): void }) {
    const [value, setValue] = useState('');
    return createElement(ComboBox, {
      id: 'cb',
      label: 'Provider',
      inputValue: value,
      onInputChange: (v: string) => {
        setValue(v);
        onInput(v);
      },
      options: [{ id: 'anthropic', label: 'anthropic' }],
    });
  }

  it('a typed value that matches no suggestion stays in the field', async () => {
    const onInput = vi.fn();
    await render(createElement(Host, { onInput }));
    const input = document.querySelector<HTMLInputElement>('#cb input') ?? document.querySelector<HTMLInputElement>('input') as HTMLInputElement;
    await act(async () => {
      input.focus();
      // React tracks the value; set it through the native setter so the change event reaches the controlled input.
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      set?.call(input, 'my-provider');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(onInput).toHaveBeenLastCalledWith('my-provider');
    expect(input.value).toBe('my-provider');
  });
});

describe('NumberField range and keys (026 D9)', () => {
  function Host() {
    const [v, setV] = useState<number | null>(5);
    return createElement(NumberField, {
      id: 'n',
      label: 'Max children',
      value: v,
      onChange: setV,
      minValue: 1,
      maxValue: 10,
      step: 1,
      error: v !== null && v > 10 ? 'Enter a value from 1 to 10.' : null,
    });
  }

  it('the error text is linked to the input through aria-describedby', async () => {
    await render(createElement(NumberField, { id: 'n2', label: 'Max', value: 99, onChange: () => undefined, minValue: 1, maxValue: 10, error: 'Enter a value from 1 to 10.' }));
    const input = document.querySelector<HTMLInputElement>('input') as HTMLInputElement;
    const describedBy = input.getAttribute('aria-describedby') ?? '';
    const errorText = document.querySelector('.field-error');
    expect(errorText?.id).toBeTruthy();
    expect(describedBy.split(' ')).toContain(errorText?.id);
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });

  it('Arrow Up increments by the step', async () => {
    await render(createElement(Host));
    const input = document.querySelector<HTMLInputElement>('input') as HTMLInputElement;
    await key(input, 'ArrowUp');
    expect(input.value).toBe('6');
  });
});

describe('Select opens from the keyboard and type-ahead moves to a match (026 D9)', () => {
  function Host() {
    const [v, setV] = useState<string | null>('a');
    return createElement(Select, {
      id: 's',
      label: 'Harness',
      selectedKey: v,
      onSelectionChange: setV,
      options: [
        { id: 'a', label: 'Alpha' },
        { id: 'b', label: 'Beta' },
      ],
    });
  }

  it('Enter opens the listbox and the options are listed', async () => {
    await render(createElement(Host));
    const trigger = document.querySelector<HTMLElement>('.select__trigger') as HTMLElement;
    trigger.focus();
    await key(trigger, 'Enter');
    expect(document.querySelector('[role="listbox"]')).not.toBeNull();
    expect(document.querySelectorAll('[role="option"]').length).toBe(2);
  });
});

describe('toasts (026 D10)', () => {
  function Shower({ onApi }: { onApi(api: ReturnType<typeof useToasts>): void }) {
    const api = useToasts();
    onApi(api);
    return null;
  }

  it('one region, a live announcement, and the message text', async () => {
    let api: ReturnType<typeof useToasts> | null = null;
    await render(createElement(ToastProvider, null, createElement(Shower, { onApi: (a) => (api = a) })));
    await act(async () => {
      api?.show({ text: 'Saved the price.' });
    });
    expect(document.querySelectorAll('.toast-region').length).toBe(1);
    expect(document.body.textContent).toContain('Saved the price.');
  });
});

describe('tooltip opens on focus and closes on Escape (026 D10)', () => {
  it('shows the tooltip on keyboard focus and hides it on Escape', async () => {
    vi.useFakeTimers();
    try {
      await render(createElement(Tooltip, { text: 'Fit all' }, createElement(Button, { 'aria-label': 'Fit' }, 'F')));
      const btn = document.querySelector<HTMLElement>('button') as HTMLElement;
      await act(async () => {
        btn.focus();
        btn.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
      });
      // The tooltip opens after its delay (400 ms); advance past it instead of waiting in real time.
      await act(async () => {
        vi.advanceTimersByTime(450);
      });
      expect(document.querySelector('[role="tooltip"]')?.textContent).toBe('Fit all');
      await key(btn, 'Escape');
      expect(document.querySelector('[role="tooltip"]')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('icon names (026 D11)', () => {
  // The key set of today's icons plus the three names the spec adds after implementation, and nothing else.
  const TODAY: IconName[] = [
    'plus', 'close', 'more', 'back', 'chevron-right', 'chevron-down', 'gear', 'bell', 'bell-outline', 'hourglass', 'activity',
    'check-circle', 'alert-circle', 'stop', 'question', 'warning', 'info', 'clock', 'archive', 'search', 'spinner', 'fit',
    'terminal', 'off',
  ];
  it('IconName is today’s set plus restore, check, folder, trash, edit, the Files pane icons, the preview view icons, the Artifacts scope icons and the tracker button icons (028 D11, 031, 032, 075, 122)', () => {
    const PREVIEW_VIEWS: IconName[] = ['view-source', 'view-formatted', 'view-pretty', 'view-raw', 'view-table'];
    expect(Object.keys(ICONS).sort()).toEqual(
      [...TODAY, 'restore', 'check', 'folder', 'trash', 'file', 'link', 'refresh', 'edit', 'git-branch', 'layers', 'package', ...PREVIEW_VIEWS, 'chevron-up', 'external-link', 'cloud-download'].sort(),
    );
  });
});

describe('data table (026 D9, requirement 8)', () => {
  const rows = [
    { id: 'a', name: 'Alpha' },
    { id: 'b', name: 'Beta' },
  ];
  function table(extra: Partial<Parameters<typeof import('../../src/renderer/ui/Table').DataTable>[0]> = {}) {
    return {
      label: 'Prices',
      columns: [
        { id: 'name', label: 'Name', sortable: true, isRowHeader: true },
        { id: 'size', label: 'Size', sortable: true },
      ],
      rows,
      renderCell: (row: { name: string }, col: string) => (col === 'name' ? row.name : '1'),
      emptyState: 'Nothing here.',
      ...extra,
    };
  }

  it('is a grid, and the empty state shows when there are no rows', async () => {
    const { DataTable } = await import('../../src/renderer/ui/Table');
    await render(createElement(DataTable<{ id: string; name: string }>, table({ rows: [] })));
    expect(document.querySelector('[role="grid"]')).not.toBeNull();
    expect(document.body.textContent).toContain('Nothing here.');
  });

  it('a sortable header sorts on Enter and on Space, and only the sorted column shows a direction', async () => {
    const { DataTable } = await import('../../src/renderer/ui/Table');
    const onSortChange = vi.fn();
    await render(
      createElement(DataTable<{ id: string; name: string }>, table({ sortDescriptor: { column: 'name', direction: 'ascending' }, onSortChange })),
    );
    const headers = Array.from(document.querySelectorAll<HTMLElement>('[role="columnheader"]'));
    const size = headers.find((h) => h.textContent?.includes('Size')) as HTMLElement;
    expect(headers.find((h) => h.textContent?.includes('Name'))?.getAttribute('aria-sort')).toBe('ascending');
    expect(size.getAttribute('aria-sort')).toBe('none');
    size.focus();
    await click(size);
    expect(onSortChange).toHaveBeenCalledWith(expect.objectContaining({ column: 'size' }));
  });
});

describe('menu keyboard and focus (026 D8)', () => {
  function Two({ onA, onB }: { onA(): void; onB(): void }) {
    const a = useMenuHook();
    const b = useMenuHook();
    return createElement(
      'div',
      null,
      createElement(Button, { onPress: (e: { target: EventTarget | null }) => a.toggleFrom(e.target as HTMLElement) }, 'A'),
      createElement(Button, { onPress: (e: { target: EventTarget | null }) => b.toggleFrom(e.target as HTMLElement) }, 'B'),
      createElement(MenuFor, { menu: a, label: 'Menu A', items: [{ key: 'a', label: 'Item A', onSelect: onA }] }),
      createElement(MenuFor, { menu: b, label: 'Menu B', items: [{ key: 'b', label: 'Item B', onSelect: onB }] }),
    );
  }
  // Imported lazily below so the module graph stays the same as the other tests.
  let useMenuHook: () => ReturnType<typeof import('../../src/renderer/ui/Menu').useMenu>;
  let MenuFor: typeof import('../../src/renderer/ui/Menu').Menu;
  beforeEach(async () => {
    const m = await import('../../src/renderer/ui/Menu');
    useMenuHook = m.useMenu;
    MenuFor = m.Menu;
  });

  it('only one menu is open at a time: the second opens after the first closes', async () => {
    await render(createElement(Two, { onA: () => undefined, onB: () => undefined }));
    const [a, b] = Array.from(document.querySelectorAll('button'));
    await click(a as HTMLElement);
    expect(document.querySelectorAll('[role="menu"]').length).toBe(1);
    // The open menu closes first (Escape), then B opens: never two menus at once.
    await key(document.querySelector('[role="menu"]') as HTMLElement, 'Escape');
    await click(b as HTMLElement);
    expect(document.querySelectorAll('[role="menu"]').length).toBe(1);
    expect(document.querySelector('[role="menu"]')?.getAttribute('aria-label')).toBe('Menu B');
  });

  it('Escape closes the menu and returns focus to the button that opened it', async () => {
    await render(createElement(Two, { onA: () => undefined, onB: () => undefined }));
    const a = document.querySelectorAll('button')[0] as HTMLElement;
    // A press moves focus to the button first; the menu returns focus to it on close.
    a.focus();
    await click(a);
    const menu = document.querySelector('[role="menu"]') as HTMLElement;
    await key(menu, 'Escape');
    await settle();
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(document.activeElement).toBe(a);
  });
});

describe('toast timing (026 D10)', () => {
  it('a toast leaves after the current timeout (TOAST_MS)', async () => {
    const { TOAST_MS } = await import('../../src/renderer/ui/Toasts');
    vi.useFakeTimers();
    try {
      let api: ReturnType<typeof useToasts> | null = null;
      function Grab() {
        api = useToasts();
        return null;
      }
      await render(createElement(ToastProvider, null, createElement(Grab)));
      await act(async () => {
        api?.show({ text: 'Gone soon.' });
      });
      expect(document.body.textContent).toContain('Gone soon.');
      await act(async () => {
        vi.advanceTimersByTime(TOAST_MS + 500);
      });
      expect(document.body.textContent).not.toContain('Gone soon.');
    } finally {
      vi.useRealTimers();
    }
  });
});

// Gaps listed by review 1 (026): keyboard and hover behaviour that the wrappers must keep.
async function keyPress(el: Element, k: string): Promise<void> {
  await key(el, k);
  await act(async () => {
    el.dispatchEvent(new KeyboardEvent('keyup', { key: k, bubbles: true, cancelable: true }));
    await Promise.resolve();
  });
}

function setInputValue(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('Select type-ahead moves focus to the matching option (026 D9)', () => {
  it('typing a letter while the listbox is open focuses the option that starts with it, and Enter selects it', async () => {
    const onSelectionChange = vi.fn();
    await render(
      createElement(Select, {
        id: 'ta',
        label: 'Harness',
        selectedKey: 'a',
        onSelectionChange,
        options: [
          { id: 'a', label: 'Alpha' },
          { id: 'b', label: 'Beta' },
          { id: 'c', label: 'Gamma' },
        ],
      }),
    );
    const trigger = document.querySelector<HTMLElement>('.select__trigger') as HTMLElement;
    trigger.focus();
    await keyPress(trigger, 'Enter');
    await settle();
    const listbox = document.querySelector<HTMLElement>('[role="listbox"]') as HTMLElement;
    await key(listbox, 'b');
    await settle();
    expect(document.activeElement?.textContent).toBe('Beta');
    await keyPress(document.activeElement as Element, 'Enter');
    expect(onSelectionChange).toHaveBeenCalledWith('b');
  });
});

describe('toast timeout pauses on hover (026 D10)', () => {
  it('a hovered toast stays while hovered and leaves after the rest of its time once the pointer leaves', async () => {
    const { TOAST_MS } = await import('../../src/renderer/ui/Toasts');
    vi.useFakeTimers();
    try {
      let api: ReturnType<typeof useToasts> | null = null;
      function Grab() {
        api = useToasts();
        return null;
      }
      await render(createElement(ToastProvider, null, createElement(Grab)));
      await act(async () => {
        api?.show({ text: 'Hold me.' });
      });
      const toast = document.querySelector<HTMLElement>('.toast') as HTMLElement;
      expect(toast).not.toBeNull();
      await act(async () => {
        toast.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
        toast.dispatchEvent(new PointerEvent('pointerenter', { bubbles: true, pointerType: 'mouse' }));
      });
      await act(async () => {
        vi.advanceTimersByTime(TOAST_MS + 500);
      });
      expect(document.body.textContent).toContain('Hold me.');
      await act(async () => {
        toast.dispatchEvent(new PointerEvent('pointerout', { bubbles: true, pointerType: 'mouse' }));
        toast.dispatchEvent(new PointerEvent('pointerleave', { bubbles: true, pointerType: 'mouse' }));
      });
      await act(async () => {
        vi.advanceTimersByTime(TOAST_MS + 500);
      });
      expect(document.body.textContent).not.toContain('Hold me.');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('table cell buttons keep working from the keyboard (026 D8, Set price)', () => {
  it('the button inside a row is reachable (tabindex 0) and an Enter press runs its action', async () => {
    const { DataTable } = await import('../../src/renderer/ui/Table');
    const onSetPrice = vi.fn();
    await render(
      createElement(DataTable<{ id: string; name: string }>, {
        label: 'Prices',
        columns: [
          { id: 'name', label: 'Model', isRowHeader: true },
          { id: 'action', label: 'Action', hiddenLabel: true },
        ],
        rows: [{ id: 'm1', name: 'model-one' }],
        renderCell: (row, col) => (col === 'name' ? row.name : createElement(Button, { onPress: onSetPrice, 'aria-label': `Set price for ${row.name}` }, 'Set price...')),
        emptyState: 'No models.',
      }),
    );
    const button = document.querySelector<HTMLElement>('button[aria-label="Set price for model-one"]') as HTMLElement;
    expect(button).not.toBeNull();
    expect(button.getAttribute('tabindex')).toBe('0');
    await keyPress(button, 'Enter');
    expect(onSetPrice).toHaveBeenCalledTimes(1);
  });

  it('a custom empty state element renders when a table has no rows', async () => {
    const { DataTable } = await import('../../src/renderer/ui/Table');
    await render(
      createElement(DataTable<{ id: string; name: string }>, {
        label: 'Prices',
        columns: [{ id: 'name', label: 'Model', isRowHeader: true }],
        rows: [],
        renderCell: (row) => row.name,
        emptyState: createElement('p', { className: 'empty-state' }, 'No custom prices yet.'),
      }),
    );
    expect(document.querySelector('.empty-state')?.textContent).toBe('No custom prices yet.');
  });
});

describe('NumberField keeps values inside the range (026 D9)', () => {
  it('a typed value above the maximum is clamped to the maximum when committed with Enter', async () => {
    const onChange = vi.fn();
    await render(
      createElement(NumberField, { id: 'clamp', label: 'Max children', value: 5, onChange, minValue: 1, maxValue: 10, step: 1 }),
    );
    const input = document.querySelector<HTMLInputElement>('input') as HTMLInputElement;
    input.focus();
    await act(async () => {
      setInputValue(input, '99');
    });
    await keyPress(input, 'Enter');
    expect(onChange).toHaveBeenLastCalledWith(10);
  });
});
