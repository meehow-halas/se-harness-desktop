// @vitest-environment jsdom
import { createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LifecycleBanners, RESTORED_NOTICE_MS } from '../../src/renderer/app/LifecycleBanners';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import type { StartupReportDto } from '../../src/shared/lifecycle';

// DOM tests (020, 026 D10): the one toast region of the app shows the lifecycle notices, with their actions; the restore
// notice leaves on its own after RESTORED_NOTICE_MS and the startup report is dismissed with it.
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
  const el = document.querySelector<HTMLElement>('.toast-region');
  if (!el) throw new Error('no toast region');
  return el;
}

function toastButton(label: string): HTMLButtonElement | undefined {
  return [...region().querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === label);
}

describe('the toast region of the app (026)', () => {
  it('exists once, and the restore notice shows its text and a Dismiss action', async () => {
    const { dismiss } = fakeBridge({ restored: { restored: 2, ended: 1 }, unreachable: null } as unknown as StartupReportDto);
    await render(createElement(ToastProvider, null, createElement(LifecycleBanners)));
    expect(document.querySelectorAll('.toast-region')).toHaveLength(1);
    expect(region().textContent).toContain('Restored 2 sessions. 1 ended while the app was closed.');
    await act(async () => toastButton('Dismiss')?.click());
    expect(dismiss).toHaveBeenCalledTimes(1);
  });

  it('a failed background check offers Retry', async () => {
    const { retry } = fakeBridge({ restored: null, unreachable: 'tmux not found' } as unknown as StartupReportDto);
    await render(createElement(ToastProvider, null, createElement(LifecycleBanners)));
    expect(region().textContent).toContain('Could not check background sessions. tmux not found');
    await act(async () => toastButton('Retry')?.click());
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('the restore notice leaves after its timeout', async () => {
    vi.useFakeTimers();
    fakeBridge({ restored: { restored: 1, ended: 0 }, unreachable: null } as unknown as StartupReportDto);
    await render(createElement(ToastProvider, null, createElement(LifecycleBanners)));
    expect(region().textContent).toContain('Restored 1 session.');
    await act(async () => {
      vi.advanceTimersByTime(RESTORED_NOTICE_MS + 1000);
    });
    // The region is empty once the notice has left (React Aria renders no region without toasts).
    expect(document.querySelector('.toast-region')?.textContent ?? '').not.toContain('Restored 1 session.');
  });
});
