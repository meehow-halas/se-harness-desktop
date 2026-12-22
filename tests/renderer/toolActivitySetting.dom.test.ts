// @vitest-environment jsdom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GeneralView } from '../../src/renderer/settings/GeneralView';
import { ToolActivitySetting } from '../../src/renderer/settings/ToolActivitySetting';

// 088: Settings > General > Tool activity card.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KEY = 'terminal.toolActivity';
const SAVE_ERROR = 'Could not save this setting. Try again.';
// A literal on purpose: the spec fixes the wording.
const HELP =
  "Applies to omp sessions only. Detailed leaves omp's own display settings as they are. Concise shows one row per tool call, and hides thinking; Ctrl+O shows or hides the tool details. Hidden shows no tool rows and hides thinking; Ctrl+O does not show them. In both, Ctrl+T shows thinking. A change applies to new and resumed sessions; running sessions keep their current view.";

let root: Root | null = null;
let container: HTMLDivElement;
let stored: Record<string, unknown>;
let writes: [string, unknown][];
let saves: { ok(): void; fail(): void }[];
let readFailures: number;
let holdReads: boolean;

function install(): void {
  (window as { seh?: unknown }).seh = {
    settings: {
      get: (key: string, fallback?: unknown) => {
        if (holdReads) return new Promise(() => {});
        if (key === KEY && readFailures > 0) {
          readFailures -= 1;
          return Promise.reject(new Error('locked'));
        }
        return Promise.resolve(key in stored ? stored[key] : fallback);
      },
      set: (key: string, value: unknown) => {
        writes.push([key, value]);
        return new Promise<void>((resolve, reject) => saves.push({ ok: () => resolve(), fail: () => reject(new Error('disk full')) }));
      },
    },
    app: { accessibilityEnabled: () => Promise.resolve(false), keepAwakeState: () => Promise.resolve('idle') },
  };
}

async function render(view: typeof GeneralView | typeof ToolActivitySetting = ToolActivitySetting): Promise<void> {
  install();
  root = createRoot(container);
  await act(async () => root?.render(createElement(view)));
}

const group = (): HTMLElement => container.querySelector<HTMLElement>('[aria-label="Tool activity display"]')!;
const options = (): HTMLButtonElement[] => Array.from(group().querySelectorAll('button'));
const option = (label: string): HTMLButtonElement => options().find((b) => b.textContent === label)!;
const selected = (): (string | null)[] =>
  options().filter((b) => b.getAttribute('aria-checked') === 'true' || b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent);
const click = (label: string) => act(async () => option(label).click());

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  stored = {};
  writes = [];
  saves = [];
  readFailures = 0;
  holdReads = false;
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  delete (window as { seh?: unknown }).seh;
});

describe('Tool activity settings card (088)', () => {
  it('sits between Terminal and Side pane, with the items in order, Concise selected and the help text', async () => {
    await render(GeneralView);
    const headings = Array.from(container.querySelectorAll('h3')).map((h) => h.textContent);
    const at = headings.indexOf('Tool activity');
    expect(headings.slice(at - 1, at + 2)).toEqual(['Terminal', 'Tool activity', 'Side pane']);
    expect(options().map((b) => b.textContent)).toEqual(['Detailed', 'Concise', 'Hidden']);
    expect(selected()).toEqual(['Concise']);
    expect(group().getAttribute('aria-describedby')).toBe('tool-activity-help');
    expect(document.getElementById('tool-activity-help')?.textContent).toBe(HELP);
  });

  it.each([
    ['detailed', 'Detailed'],
    ['hidden', 'Hidden'],
    ['bogus', 'Concise'],
  ])('stored %s shows %s', async (value, label) => {
    stored[KEY] = value;
    await render();
    expect(selected()).toEqual([label]);
  });

  it('is disabled and shows Concise while loading', async () => {
    holdReads = true;
    await render();
    expect(selected()).toEqual(['Concise']);
    expect(options().every((b) => b.disabled)).toBe(true);
  });

  it('a failed read shows the message in the card, and Retry reads again', async () => {
    stored[KEY] = 'hidden';
    readFailures = 1;
    await render();
    expect(container.querySelector('section')?.textContent).toContain('Could not read this setting. locked');
    expect(options().every((b) => b.disabled)).toBe(true);
    await act(async () => Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Retry')?.click());
    expect(selected()).toEqual(['Hidden']);
    expect(container.textContent).not.toContain('Could not read');
  });

  it('saves a pick at once', async () => {
    await render();
    await click('Hidden');
    expect(writes).toEqual([[KEY, 'hidden']]);
    expect(selected()).toEqual(['Hidden']);
  });

  it('a failed save restores the previous value and shows the error in the card', async () => {
    stored[KEY] = 'detailed';
    await render();
    await click('Hidden');
    await act(async () => saves[0].fail());
    expect(selected()).toEqual(['Detailed']);
    const error = document.getElementById('tool-activity-error');
    expect(error?.textContent).toBe(SAVE_ERROR);
    expect(error?.getAttribute('role')).toBe('alert');
    expect(group().getAttribute('aria-describedby')).toBe('tool-activity-help tool-activity-error');
  });

  it('a late failure of an older pick changes nothing', async () => {
    await render();
    await click('Hidden');
    await click('Detailed');
    await act(async () => saves[1].ok());
    await act(async () => saves[0].fail());
    expect(selected()).toEqual(['Detailed']);
    expect(document.getElementById('tool-activity-error')).toBeNull();
  });

  it('a success of an older pick does not replace the newer saved value', async () => {
    await render();
    await click('Hidden');
    await click('Detailed');
    await act(async () => saves[1].ok());
    await act(async () => saves[0].ok());
    await click('Concise');
    await act(async () => saves[2].fail());
    expect(selected()).toEqual(['Detailed']);
  });
});
