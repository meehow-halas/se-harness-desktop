// @vitest-environment jsdom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GeneralView } from '../../src/renderer/settings/GeneralView';

// 038 R5, D2–D4: Settings > General > Side pane card with the default side-pane mode.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Stored = Record<string, unknown>;
let root: Root | null = null;
let container: HTMLDivElement;
let writes: [string, unknown][];
let failWrites: boolean;
let releaseReads: (() => void) | null;

function install(stored: Stored, holdReads = false): void {
  const gate = holdReads ? new Promise<void>((resolve) => (releaseReads = resolve)) : Promise.resolve();
  (window as { seh?: unknown }).seh = {
    settings: {
      get: (key: string, fallback?: unknown) => gate.then(() => (key in stored ? stored[key] : fallback)),
      set: (key: string, value: unknown) => {
        writes.push([key, value]);
        return failWrites ? Promise.reject(new Error('disk full')) : Promise.resolve();
      },
    },
    app: { accessibilityEnabled: () => Promise.resolve(false), keepAwakeState: () => Promise.resolve('idle') },
  };
}

async function render(): Promise<void> {
  root = createRoot(container);
  await act(async () => root?.render(createElement(GeneralView)));
}

function card(): HTMLElement | null {
  return document.getElementById('side-pane-heading')?.closest('section') ?? null;
}

function option(label: string): HTMLElement {
  const found = Array.from(card()?.querySelectorAll<HTMLElement>('[role="radio"], button') ?? []).find((el) => el.textContent === label);
  if (!found) throw new Error(`no option ${label}`);
  return found;
}

function selected(): string | null {
  const el = Array.from(card()?.querySelectorAll<HTMLElement>('[role="radio"], button') ?? []).find(
    (b) => b.getAttribute('aria-checked') === 'true' || b.getAttribute('aria-pressed') === 'true',
  );
  return el?.textContent ?? null;
}

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  writes = [];
  failWrites = false;
  releaseReads = null;
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  delete (window as { seh?: unknown }).seh;
});

describe('Side pane settings card (038)', () => {
  it('shows split view on a fresh install, after the Terminal and Tool activity cards, with its description', async () => {
    install({});
    await render();
    expect(card()).not.toBeNull();
    expect(selected()).toBe('Split view');
    const headings = Array.from(container.querySelectorAll('h3')).map((h) => h.textContent);
    expect(headings.indexOf('Side pane')).toBe(headings.indexOf('Terminal') + 2);
    const group = card()?.querySelector('[aria-label="Default side-pane mode"]');
    expect(group?.getAttribute('aria-describedby')).toBe('side-pane-help');
    expect(document.getElementById('side-pane-help')?.textContent).toBe('Used by sessions that have not changed their own mode.');
  });

  it('shows the stored value and is not shown before the settings are read', async () => {
    install({ 'sidePane.defaultMode': 'replace' }, true);
    await render();
    expect(card()).toBeNull();
    await act(async () => releaseReads?.());
    expect(selected()).toBe('Full view');
  });

  it('saves a change at once', async () => {
    install({});
    await render();
    await act(async () => option('Full view').click());
    expect(writes).toContainEqual(['sidePane.defaultMode', 'replace']);
    expect(selected()).toBe('Full view');
  });

  it('reverts and shows the error when the save fails', async () => {
    install({});
    failWrites = true;
    await render();
    await act(async () => option('Full view').click());
    expect(selected()).toBe('Split view');
    expect(container.textContent).toContain('Could not save this setting. Try again.');
  });
});
