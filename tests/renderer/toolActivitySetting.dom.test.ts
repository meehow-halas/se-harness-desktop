// @vitest-environment jsdom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '../../src/renderer/App';
import { GeneralView } from '../../src/renderer/settings/GeneralView';
import { SessionsView } from '../../src/renderer/settings/SessionsView';
import { ToolActivitySetting } from '../../src/renderer/settings/ToolActivitySetting';

// 088, 094: Settings > Sessions > Tool activity card.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const OMP_KEY = 'terminal.toolActivity';
const CLAUDE_KEY = 'terminal.claudeToolActivity';
const SAVE_ERROR = 'Could not save this setting. Try again.';
// Literals on purpose: the spec fixes the wording (code marks dropped).
const INTRO = 'How much new and resumed sessions show. Running sessions keep their current view.';
const DESCRIPTIONS: Record<string, string[][]> = {
  omp: [
    ['Detailed', 'Your own omp display settings apply.', 'Sets: nothing.'],
    [
      'Concise (default)',
      'One row per tool call; thinking is hidden. Ctrl+O shows or hides tool details; Ctrl+T shows thinking.',
      'Sets: display.toolActivity: concise, hideThinkingBlock: true',
    ],
    [
      'Hidden',
      'No tool rows; thinking is hidden. Ctrl+O does not show tool rows; Ctrl+T shows thinking.',
      'Sets: display.toolActivity: hidden, hideThinkingBlock: true',
    ],
  ],
  'Claude Code': [
    ['Detailed', 'Your own view settings apply, including a saved /focus.', 'Sets: no viewMode.'],
    [
      'Concise (default)',
      'Normal view with shortened tool output, also if you saved /focus or verbose. Ctrl+O opens the full transcript and back.',
      'Sets: viewMode: "default"',
    ],
    [
      'Hidden',
      'Focus view: each prompt, a one-line summary of tool calls with edit counts, and the final response. Ctrl+O opens the full transcript and back.',
      'Sets: viewMode: "focus"',
    ],
  ],
};

let root: Root | null = null;
let container: HTMLDivElement;
let stored: Record<string, unknown>;
let writes: [string, unknown][];
let saves: { ok(): void; fail(): void }[];
let readFailures: Record<string, number>;
let holdReads: boolean;

function install(): void {
  (window as { seh?: unknown }).seh = {
    settings: {
      get: (key: string, fallback?: unknown) => {
        if (holdReads && (key === OMP_KEY || key === CLAUDE_KEY)) return new Promise(() => {});
        if ((readFailures[key] ?? 0) > 0) {
          readFailures[key] -= 1;
          return Promise.reject(new Error('locked'));
        }
        return Promise.resolve(key in stored ? stored[key] : fallback);
      },
      set: (key: string, value: unknown) => {
        writes.push([key, value]);
        return new Promise<void>((resolve, reject) => saves.push({ ok: () => resolve(), fail: () => reject(new Error('disk full')) }));
      },
    },
    app: {
      accessibilityEnabled: () => Promise.resolve(false),
      keepAwakeState: () => Promise.resolve('idle'),
      // App shell subscriptions, for the tab test.
      onOpenRequest: () => () => undefined,
      onCloseHint: () => () => undefined,
      onQuitRequest: () => () => undefined,
      pendingQuit: () => Promise.resolve(null),
    },
  };
}

async function render(view: () => ReturnType<typeof createElement> | null = () => createElement(ToolActivitySetting)): Promise<void> {
  install();
  root = createRoot(container);
  await act(async () => root?.render(view()));
}

const headings = (): (string | null)[] => Array.from(container.querySelectorAll('h3')).map((h) => h.textContent);
const group = (name: string): HTMLElement => container.querySelector<HTMLElement>(`[aria-label="Tool activity for ${name}"]`)!;
const options = (name: string): HTMLButtonElement[] => Array.from(group(name).querySelectorAll('button'));
const selected = (name: string): (string | null)[] =>
  options(name)
    .filter((b) => b.getAttribute('aria-checked') === 'true' || b.getAttribute('aria-pressed') === 'true')
    .map((b) => b.textContent);
const click = (name: string, label: string) => act(async () => options(name).find((b) => b.textContent === label)?.click());
const described = (name: string): string[][] =>
  Array.from(group(name).parentElement!.querySelectorAll('dl > div')).map((div) => Array.from(div.children, (c) => c.textContent ?? ''));

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  stored = {};
  writes = [];
  saves = [];
  readFailures = {};
  holdReads = false;
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  delete (window as { seh?: unknown }).seh;
  window.location.hash = '';
});

describe('Settings Sessions page (094)', () => {
  it('holds the four session cards in order, and General none of them', async () => {
    await render(() => createElement(SessionsView));
    expect(container.querySelector('h2')?.textContent).toBe('Sessions');
    expect(headings()).toEqual(['Tool activity', 'Agent orchestration', 'Session limit', 'Terminal']);
    await act(async () => root?.render(createElement(GeneralView)));
    expect(headings()).toEqual(['Appearance', 'Keyboard', 'Power', 'Canvas', 'Side pane', 'Files']);
  });

  it('shows stored values of the moved cards', async () => {
    stored['orchestration.maxChildren'] = 4;
    stored['terminal.screenReaderMode'] = true;
    await render(() => createElement(SessionsView));
    expect(container.querySelector<HTMLInputElement>('#max-children')?.value).toBe('4');
    expect(container.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(true);
  });

  it('shows the error with Retry and no card when the page settings cannot be read', async () => {
    readFailures['terminal.screenReaderMode'] = 1;
    await render(() => createElement(SessionsView));
    expect(container.textContent).toContain('Settings could not be read. locked');
    expect(headings()).toEqual([]);
    await act(async () => Array.from(container.querySelectorAll('button')).find((b) => b.textContent === 'Retry')?.click());
    expect(headings()).toContain('Tool activity');
  });

  it('is the second tab, at #settings/sessions', async () => {
    window.location.hash = '#settings/sessions';
    await render(() => createElement(App));
    const links = Array.from(container.querySelectorAll('nav a'));
    expect(links.map((a) => a.textContent)).toEqual(['General', 'Sessions', 'Notifications', 'Harnesses', 'Prices']);
    expect(links[1]?.getAttribute('href')).toBe('#settings/sessions');
    expect(links[1]?.getAttribute('aria-current')).toBe('page');
    expect(container.querySelector('h2')?.textContent).toBe('Sessions');
  });
});

describe('Tool activity settings card (088, 094)', () => {
  it('has a block per harness, each with the three items, Concise selected and every value described', async () => {
    await render();
    expect(Array.from(container.querySelectorAll('h4'), (h) => h.textContent)).toEqual(['omp', 'Claude Code']);
    for (const name of ['omp', 'Claude Code']) {
      expect(options(name).map((b) => b.textContent)).toEqual(['Detailed', 'Concise', 'Hidden']);
      expect(selected(name)).toEqual(['Concise']);
      expect(described(name)).toEqual(DESCRIPTIONS[name]);
      expect(group(name).getAttribute('aria-describedby')).toBe('tool-activity-intro');
    }
    expect(document.getElementById('tool-activity-intro')?.textContent).toBe(INTRO);
    expect(container.textContent).toContain('the app sets CLAUDE_CODE_NO_FLICKER=1');
    expect(container.textContent).toContain('CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN keep the classic renderer');
    expect(container.textContent).toContain('This setting does not affect Cursor Agent sessions.');
    expect(container.querySelector('dl [tabindex]')).toBeNull();
  });

  it('reads each value from its own key: the value stored before 094 is the omp one', async () => {
    stored[OMP_KEY] = 'hidden';
    await render();
    expect(selected('omp')).toEqual(['Hidden']);
    expect(selected('Claude Code')).toEqual(['Concise']);
  });

  it('saves a pick under the key of its harness only', async () => {
    await render();
    await click('Claude Code', 'Hidden');
    await click('omp', 'Detailed');
    expect(writes).toEqual([
      [CLAUDE_KEY, 'hidden'],
      [OMP_KEY, 'detailed'],
    ]);
  });

  it('is disabled while loading, with the descriptions shown', async () => {
    holdReads = true;
    await render();
    for (const name of ['omp', 'Claude Code']) {
      expect(options(name).every((b) => b.disabled)).toBe(true);
      expect(described(name)).toEqual(DESCRIPTIONS[name]);
    }
  });

  it('a failed read shows in that block only, with a distinct Retry that reads again', async () => {
    stored[CLAUDE_KEY] = 'hidden';
    readFailures[CLAUDE_KEY] = 1;
    await render();
    const block = group('Claude Code').parentElement!;
    expect(block.textContent).toContain('Could not read this setting. locked');
    expect(group('omp').parentElement!.textContent).not.toContain('Could not read');
    expect(options('omp').every((b) => !b.disabled)).toBe(true);
    expect(described('Claude Code')).toEqual(DESCRIPTIONS['Claude Code']);
    const retry = block.querySelector<HTMLButtonElement>('[aria-label="Retry Tool activity for Claude Code"]')!;
    expect(retry.textContent).toBe('Retry');
    await act(async () => retry.click());
    expect(selected('Claude Code')).toEqual(['Hidden']);
    expect(container.textContent).not.toContain('Could not read');
  });

  it('a failed save restores the previous value and shows the error in that block', async () => {
    stored[CLAUDE_KEY] = 'detailed';
    await render();
    await click('Claude Code', 'Hidden');
    await act(async () => saves[0].fail());
    expect(selected('Claude Code')).toEqual(['Detailed']);
    const error = document.getElementById('tool-activity-claude-error');
    expect(error?.textContent).toBe(SAVE_ERROR);
    expect(error?.getAttribute('role')).toBe('alert');
    expect(group('Claude Code').getAttribute('aria-describedby')).toBe('tool-activity-intro tool-activity-claude-error');
    expect(group('omp').getAttribute('aria-describedby')).toBe('tool-activity-intro');
  });

  it('a late failure of an older pick changes nothing', async () => {
    await render();
    await click('omp', 'Hidden');
    await click('omp', 'Detailed');
    await act(async () => saves[1].ok());
    await act(async () => saves[0].fail());
    expect(selected('omp')).toEqual(['Detailed']);
    expect(document.getElementById('tool-activity-omp-error')).toBeNull();
  });

  it('a success of an older pick does not replace the newer saved value', async () => {
    await render();
    await click('omp', 'Hidden');
    await click('omp', 'Detailed');
    await act(async () => saves[1].ok());
    await act(async () => saves[0].ok());
    await click('omp', 'Concise');
    await act(async () => saves[2].fail());
    expect(selected('omp')).toEqual(['Detailed']);
  });
});
