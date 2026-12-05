// @vitest-environment jsdom
import { createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LifecycleBanners, RESTORED_NOTICE_MS } from '../../src/renderer/app/LifecycleBanners';
import { ToastScope, useToastPause, useToastTarget } from '../../src/renderer/ui/ToastRegion';
import { createPortal } from 'react-dom';
import type { StartupReportDto } from '../../src/shared/lifecycle';

// DOM tests (020 task 3): toasts render in the one top-right region of the scope, the auto-dismiss pauses while the
// pointer or focus is on a toast (hover and focus tracked apart), and a replaced toast starts unpaused.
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
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function fakeBridge(report: StartupReportDto): { retry: ReturnType<typeof vi.fn>; dismiss: ReturnType<typeof vi.fn> } {
  const retry = vi.fn(async () => undefined);
  const dismiss = vi.fn(async () => undefined);
  (window as { seh?: unknown }).seh = {
    app: {
      startupReport: async () => report,
      onStartupReportChanged: () => () => undefined,
      dismissStartupReport: dismiss,
      retryStartupReport: retry,
    },
  };
  return { retry, dismiss };
}

async function render(element: ReactElement): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(element);
  });
  await act(async () => {
    await Promise.resolve();
  });
}

function region(): HTMLElement {
  const el = container.querySelector<HTMLElement>('.toast-region');
  if (!el) throw new Error('no toast region');
  return el;
}

describe('toast region', () => {
  it('renders the restored notice as a toast inside the region, with Dismiss', async () => {
    fakeBridge({ unreachable: null, restored: { restored: 2, ended: 0 } } as unknown as StartupReportDto);
    await render(createElement(ToastScope, null, createElement(LifecycleBanners)));
    const toast = region().querySelector('.toast');
    expect(toast?.textContent).toContain('Restored 2 sessions.');
    expect(toast?.querySelector('button')?.textContent).toBe('Dismiss');
  });

  it('stacks two notices in the same region', async () => {
    fakeBridge({ unreachable: 'tmux is not running', restored: { restored: 1, ended: 0 } } as unknown as StartupReportDto);
    await render(createElement(ToastScope, null, createElement(LifecycleBanners)));
    const toasts = region().querySelectorAll('.toast');
    expect(toasts).toHaveLength(2);
    expect(region().querySelector('.toast button')?.textContent).toBe('Retry');
  });

  it('keeps the Retry action working on the could-not-check toast', async () => {
    const { retry } = fakeBridge({ unreachable: 'tmux is not running', restored: null } as unknown as StartupReportDto);
    await render(createElement(ToastScope, null, createElement(LifecycleBanners)));
    const button = region().querySelector<HTMLButtonElement>('.toast button');
    // The could-not-check notice is an error: role alert (spec, Requirement 5).
    expect(button?.closest('.toast')?.getAttribute('role')).toBe('alert');
    await act(async () => {
      button?.click();
    });
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('pauses the auto-dismiss while focus is on the toast and resumes when it leaves', async () => {
    vi.useFakeTimers();
    const { dismiss } = fakeBridge({ unreachable: null, restored: { restored: 2, ended: 0 } } as unknown as StartupReportDto);
    await render(createElement(ToastScope, null, createElement(LifecycleBanners)));
    const button = region().querySelector<HTMLButtonElement>('.toast button');
    await act(async () => button?.focus());
    await act(async () => {
      vi.advanceTimersByTime(RESTORED_NOTICE_MS * 2);
    });
    expect(dismiss).not.toHaveBeenCalled();
    await act(async () => button?.blur());
    await act(async () => {
      vi.advanceTimersByTime(RESTORED_NOTICE_MS);
    });
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it('pauses the auto-dismiss while the pointer is over the toast', async () => {
    vi.useFakeTimers();
    const { dismiss } = fakeBridge({ unreachable: null, restored: { restored: 2, ended: 0 } } as unknown as StartupReportDto);
    await render(createElement(ToastScope, null, createElement(LifecycleBanners)));
    const toast = region().querySelector('.toast');
    await act(async () => {
      toast?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });
    await act(async () => {
      vi.advanceTimersByTime(RESTORED_NOTICE_MS * 2);
    });
    expect(dismiss).not.toHaveBeenCalled();
  });
});

// A pause probe: the flags the toast owner keeps. `shown` null is no toast (the element is gone).
function PauseProbe({ shown }: { shown: object | null }) {
  const pause = useToastPause(shown !== null);
  const target = useToastTarget();
  if (!shown || !target) return null;
  return createPortal(createElement('span', { id: 'probe', 'data-paused': String(pause.paused), ...pause.bind }), target);
}

describe('toast pause state', () => {
  it('does not stay paused after the toast it was on is closed', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement(ToastScope, null, createElement(PauseProbe, { shown: {} })));
    });
    const probe = (): HTMLElement | null => container.querySelector<HTMLElement>('#probe');
    await act(async () => {
      probe()?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });
    expect(probe()?.dataset.paused).toBe('true');
    // The toast is closed while the pointer is on it (no mouseleave fires); the next toast starts unpaused.
    await act(async () => {
      root?.render(createElement(ToastScope, null, createElement(PauseProbe, { shown: null })));
    });
    await act(async () => {
      root?.render(createElement(ToastScope, null, createElement(PauseProbe, { shown: {} })));
    });
    expect(probe()?.dataset.paused).toBe('false');
  });

  it('keeps the pause when a toast is replaced on the same element under the pointer', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement(ToastScope, null, createElement(PauseProbe, { shown: {} })));
    });
    const probe = (): HTMLElement | null => container.querySelector<HTMLElement>('#probe');
    await act(async () => {
      probe()?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    });
    await act(async () => {
      root?.render(createElement(ToastScope, null, createElement(PauseProbe, { shown: {} })));
    });
    expect(probe()?.dataset.paused).toBe('true');
  });

  it('stays paused while hover and focus are not both released', async () => {
    const shown = {};
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement(ToastScope, null, createElement(PauseProbe, { shown })));
    });
    const probe = container.querySelector<HTMLElement>('#probe');
    await act(async () => {
      probe?.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      probe?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    });
    await act(async () => {
      probe?.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    });
    expect(probe?.dataset.paused).toBe('true');
  });
});
