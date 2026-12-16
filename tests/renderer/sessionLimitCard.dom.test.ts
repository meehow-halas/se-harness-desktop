// @vitest-environment jsdom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionLimitCard } from '../../src/renderer/settings/SessionLimitCard';
import { SESSION_LIMIT_GLOBAL_KEY } from '../../src/shared/sessionLimit';

// DOM test (045): the global limit field saves valid values, keeps an invalid one unsaved, and reverts after a failed save.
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
  delete (window as { seh?: unknown }).seh;
  vi.restoreAllMocks();
});

function field(): HTMLInputElement {
  const input = container.querySelector<HTMLInputElement>('input#session-limit');
  if (!input) throw new Error('no session limit input');
  return input;
}

// Types into the field the way a user does and leaves it (blur saves).
async function typeAndBlur(text: string): Promise<void> {
  const input = field();
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    setter?.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await act(async () => {
    input.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
    input.blur();
  });
}

async function mount(set: (key: string, value: unknown) => Promise<void>): Promise<void> {
  (window as { seh?: unknown }).seh = {
    settings: {
      get: async (_key: string, fallback: unknown) => fallback,
      set,
    },
  };
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(SessionLimitCard));
  });
  await act(async () => {
    await Promise.resolve();
  });
}

describe('global session limit field (045)', () => {
  it('shows the default 30 when nothing is stored', async () => {
    await mount(async () => undefined);
    expect(field().value).toBe('30');
  });

  it('an out-of-range value is not saved; the typed text stays and shows the error', async () => {
    const set = vi.fn(async () => undefined);
    await mount(set);
    await typeAndBlur('150');
    expect(set).not.toHaveBeenCalled();
    expect(field().value).toBe('150');
    expect(container.textContent).toContain('Enter a whole number from 0 to 100.');
  });

  it('a valid value is saved on blur, as a number under the global key', async () => {
    const set = vi.fn(async () => undefined);
    await mount(set);
    await typeAndBlur('12');
    expect(set).toHaveBeenCalledWith(SESSION_LIMIT_GLOBAL_KEY, 12);
  });

  it('Enter saves the value on the field itself, once', async () => {
    const set = vi.fn(async () => undefined);
    await mount(set);
    const input = field();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, '25');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(set).toHaveBeenCalledTimes(1);
    expect(set).toHaveBeenCalledWith(SESSION_LIMIT_GLOBAL_KEY, 25);
  });

  it('a failed save reverts the field to the last saved value and shows the banner', async () => {
    const set = vi.fn(async () => {
      throw new Error('refused');
    });
    await mount(set);
    await typeAndBlur('40');
    expect(set).toHaveBeenCalledWith(SESSION_LIMIT_GLOBAL_KEY, 40);
    expect(field().value).toBe('30');
    expect(container.textContent).toContain('The session limit could not be saved.');
  });
});
