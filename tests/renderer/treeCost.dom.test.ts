// @vitest-environment jsdom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TreeStatus } from '../../src/renderer/status/TreeStatus';
import { formatCost } from '../../src/renderer/cost/costFormat';
import { withChord } from '../../src/renderer/ui/shortcutHint';
import { primaryChord, type ShortcutAction } from '../../src/shared/shortcuts';
import type { StatusAggregateDto } from '../../src/shared/api';

// DOM and unit tests (020 task 4): the sidebar row shows no cost text; the cost is in the status icon's tooltip and in
// the row's accessible description, after the status sentence. Tooltips show "<label> (<chord>)".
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
  vi.restoreAllMocks();
});

const working: StatusAggregateDto = {
  top: 'working',
  counts: { needsInput: 0, error: 0, unread: 0, working: 2, idle: 0, unknown: 0, exited: 0 },
  attention: 0,
  summary: '2 working',
};

describe('sidebar status icon carries the cost', () => {
  it('puts the cost after the status sentence in the tooltip and the description, not as visible text', async () => {
    root = createRoot(container);
    const costText = 'Cost: $1.20 total';
    const costSummary = 'Cost $1.20 (estimated)';
    await act(async () => {
      root?.render(createElement(TreeStatus, { node: 'Alpha', sessionCount: 2, agg: working, loading: false, descId: 'd-1', costText, costSummary }));
    });
    const status = container.querySelector<HTMLElement>('.tree-status');
    const description = container.querySelector<HTMLElement>('#d-1')?.textContent ?? '';
    expect(status?.getAttribute('title')).toBe(`Alpha, 2 sessions, Working\n2 working\n${costSummary}`);
    expect(description).toBe(`Alpha, 2 sessions, Working; 2 working · ${costText}`);
    // The visible icon is aria-hidden and carries no cost text.
    expect(container.querySelector('.tree-status__visual')?.textContent).not.toContain(costText);
  });

  it('keeps the cost in the description for a node without sessions (no icon)', async () => {
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement(TreeStatus, { node: 'Empty', sessionCount: 0, agg: undefined, loading: false, descId: 'd-2', costText: 'Cost: $0.00' }));
    });
    expect(container.querySelector('.status-badge')).toBeNull();
    expect(container.querySelector('#d-2')?.textContent).toBe('Cost: $0.00');
  });

  it('announces a cost error in the description', async () => {
    root = createRoot(container);
    const error = formatCost(undefined, { error: true }).description;
    await act(async () => {
      root?.render(createElement(TreeStatus, { node: 'Alpha', sessionCount: null, agg: undefined, loading: false, descId: 'd-3', costText: error }));
    });
    expect(container.querySelector('#d-3')?.textContent).toBe('Cost unavailable. Open project details to retry.');
  });
});

describe('shortcut tooltips', () => {
  it('builds "<label> (<chord>)" from the shared table for the platform', () => {
    const action: ShortcutAction = 'settings';
    for (const platform of ['mac', 'linux'] as const) {
      const chord = primaryChord(action, platform);
      expect(chord).toBeTruthy();
      expect(withChord('Settings', chord)).toBe(`Settings (${chord})`);
    }
  });

  it('keeps the plain label when there is no chord, with no empty brackets', () => {
    expect(withChord('Fit all', undefined)).toBe('Fit all');
    expect(withChord('Fit all', undefined)).not.toContain('()');
  });
});
