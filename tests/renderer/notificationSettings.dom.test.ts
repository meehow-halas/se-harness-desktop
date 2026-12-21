// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ALL_OFF, NotificationSettings } from '../../src/renderer/settings/NotificationSettings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const COMMAND = 'sudo apt install libnotify-bin';
const INDICATOR = 'No tray icon? On GNOME, turn on the AppIndicator extension.';

let root: Root | null = null;
let container: HTMLDivElement;

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  delete (window as { seh?: unknown }).seh;
  delete (navigator as { clipboard?: unknown }).clipboard;
});

async function render(isMac: boolean, { failed = false, get = async (): Promise<unknown> => true } = {}) {
  const openSystemSettings = vi.fn(async () => undefined);
  (window as { seh?: unknown }).seh = {
    settings: { get, set: async () => undefined },
    notifications: {
      state: async () => ({ failed }),
      onStateChanged: () => () => undefined,
      test: async () => ({ ok: true }),
      openSystemSettings,
    },
  };
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root?.render(createElement(NotificationSettings, { isMac })));
  return { openSystemSettings };
}

const text = () => container.textContent ?? '';
const banner = () => container.querySelector('[role="status"] .banner');
const button = (label: string) => [...container.querySelectorAll('button')].find((b) => b.textContent === label);
const click = (label: string) => act(async () => button(label)?.click());

function clipboard(writeText: () => Promise<void>) {
  const spy = vi.fn(writeText);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: spy } });
  return spy;
}

describe('Settings > Notifications on Linux (012, 065)', () => {
  it('shows the libnotify banner when delivery failed, with the command once, and copies it', async () => {
    const write = clipboard(async () => undefined);
    await render(false, { failed: true });
    expect(banner()?.querySelector('p')?.textContent).toBe(
      'Desktop notifications are not available. Install libnotify and a notification daemon.',
    );
    expect(banner()?.querySelectorAll('p')[1].textContent).toBe(`Install: ${COMMAND} Copy`);
    expect(banner()?.querySelector('code')?.textContent).toBe(COMMAND);
    expect(text().split(COMMAND)).toHaveLength(2);
    expect(banner()?.classList.contains('banner--error')).toBe(false);
    await click('Copy');
    expect(write).toHaveBeenCalledWith(COMMAND);
    expect(button('Copied')).toBeDefined();
  });

  it('keeps "Copy" when the clipboard refuses', async () => {
    const write = clipboard(async () => Promise.reject(new Error('denied')));
    await render(false, { failed: true });
    await click('Copy');
    // An unhandled rejection would fail the run.
    expect(write).toHaveBeenCalled();
    expect(button('Copy')).toBeDefined();
    expect(button('Copied')).toBeUndefined();
  });

  it('has no banner when delivery works', async () => {
    await render(false);
    expect(banner()).toBeNull();
    expect(text()).not.toContain('libnotify');
  });

  it('shows the AppIndicator line as help text when ready', async () => {
    await render(false);
    const line = [...container.querySelectorAll('p.help')].find((p) => p.textContent === INDICATOR);
    expect(line?.closest('.card, .banner')).toBeNull();
  });

  it('shows the AppIndicator line while loading', async () => {
    await render(false, { get: () => new Promise(() => undefined) });
    expect(container.querySelector('fieldset')?.getAttribute('aria-busy')).toBe('true');
    expect(text()).toContain(INDICATOR);
  });

  it('hides the AppIndicator line when the settings cannot be read', async () => {
    await render(false, { get: async () => Promise.reject(new Error('boom')) });
    expect(text()).toContain('Could not load notification settings.');
    expect(text()).not.toContain(INDICATOR);
  });

  it('names nothing from macOS, also with everything off', async () => {
    await render(false, { failed: true, get: async () => false });
    expect(text()).toContain(ALL_OFF);
    expect(text()).not.toMatch(/macOS|System Settings|dock/i);
  });
});

describe('Settings > Notifications on macOS (012)', () => {
  it('keeps its banner and button and shows nothing from Linux', async () => {
    const { openSystemSettings } = await render(true, { failed: true, get: async () => false });
    expect(banner()?.textContent).toContain('macOS is not allowing notifications from SE Harness.');
    await click('Open System Settings');
    expect(openSystemSettings).toHaveBeenCalled();
    expect(text()).not.toMatch(/libnotify|tray menu|AppIndicator/);
    expect(button('Copy')).toBeUndefined();
  });
});
