import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TreeStatus, liveSummary, nodeStatusSentence } from '../../src/renderer/status/TreeStatus';
import type { StatusAggregateDto } from '../../src/shared/api';

const aggregate = (over: Partial<StatusAggregateDto['counts']>, top: string | null, attention: number, summary: string): StatusAggregateDto => ({
  top,
  attention,
  summary,
  counts: { needsInput: 0, error: 0, unread: 0, working: 0, idle: 0, unknown: 0, exited: 0, ...over },
});

// The text a user sees: markup without the visually hidden sentence and without tags and attributes.
const visibleText = (markup: string): string =>
  markup.replace(/<span class="visually-hidden"[^>]*>[^<]*<\/span>/g, '').replace(/<[^>]*>/g, '');

const iconsOf = (markup: string): string[] => [...markup.matchAll(/data-icon="([^"]*)"/g)].map((m) => m[1]);

const render = (agg: StatusAggregateDto | undefined, loading = false): string =>
  renderToStaticMarkup(createElement(TreeStatus, { node: 'Workspace Alpha', agg, loading, descId: 'd1' }));

describe('tree node status slot (011 aggregation)', () => {
  it('keeps the counters out of the visible slot', () => {
    const text = visibleText(render(aggregate({ unread: 34, exited: 52 }, 'exited', 0, '34 unread · 52 exited')));
    expect(text).not.toContain('unread');
    expect(text).not.toContain('52');
    expect(text).not.toContain('Exited');
    expect(text).not.toContain('0');
  });

  it('shows the attention number in the pill, beside the unread dot', () => {
    const markup = render(aggregate({ needsInput: 7, unread: 3 }, 'needs_input', 7, '7 needs input · 3 unread'));
    expect(visibleText(markup)).toBe('7');
    expect(iconsOf(markup)).toEqual(['bell']);
    expect(markup.indexOf('unread-dot')).toBeLessThan(markup.indexOf('status-badge'));
  });

  it('tells statuses apart by the icon shape, not only the colour', () => {
    // The icon's name (026: lucide glyphs replace the hand-drawn paths; the name is what tells the shapes apart).
    const shapeOf = (markup: string) => /data-icon="([^"]*)"/.exec(markup)?.[1];
    const idle = shapeOf(render(aggregate({ idle: 1 }, 'idle', 0, '1 idle')));
    const exited = shapeOf(render(aggregate({ exited: 1 }, 'exited', 0, '1 exited')));
    expect(idle).toBeDefined();
    expect(exited).toBeDefined();
    expect(idle).not.toBe(exited);
  });

  it('puts the whole sentence in the description and the tooltip', () => {
    const agg = aggregate({ needsInput: 1, error: 1, working: 2, unread: 1 }, 'needs_input', 2, '');
    // Live counts (025): 3 running (2 working, 1 error) and 1 needing input; the pill shows the needs number.
    const sentence = 'Workspace Alpha, 3 running, 1 needs input, Needs input, 2 need attention; 1 needs input, 1 error, 2 working; 1 unread';
    expect(nodeStatusSentence('Workspace Alpha', agg)).toBe(sentence);
    const markup = renderToStaticMarkup(createElement(TreeStatus, { node: 'Workspace Alpha', agg, loading: false, descId: 'd1' }));
    // The tooltip shows each part of the sentence on its own line (020 D5); the description keeps the sentence.
    expect(markup).toContain(`title="${sentence.split('; ').join('\n')}"`);
    expect(markup).toContain(`id="d1">${sentence}</span>`);
  });

  it('a project node names its live counts too', () => {
    expect(nodeStatusSentence('Project P', aggregate({ idle: 1 }, 'idle', 0, '1 idle'))).toBe('Project P, 1 running, Idle; 1 idle');
  });

  it('reserves an empty slot while loading and for a node without sessions', () => {
    for (const markup of [render(undefined, true), render(aggregate({}, null, 0, ''))]) {
      expect(markup).toContain('tree-slot-status');
      expect(visibleText(markup)).toBe('');
      expect(markup).toContain('id="d1"></span>');
    }
  });
});

// Sidebar counts (025 B6): the chip is running plus needing input; the needs number takes the pill.
describe('sidebar live counts (025)', () => {
  it('a row with 3 live sessions, 1 needing input, counts 3 and names 2 running and 1 needs input', () => {
    const agg = aggregate({ needsInput: 1, working: 2 }, 'needs_input', 1, '');
    expect(liveSummary(agg)).toEqual({ total: 3, needs: 1, text: '2 running, 1 needs input' });
  });

  it('the pill shows the needs-input number in the need colours, also beside an error session', () => {
    const markup = render(aggregate({ needsInput: 1, error: 1 }, 'error', 2, ''));
    expect(markup).toContain('status-badge--needs_input');
    expect(visibleText(markup)).toContain('1');
    expect(iconsOf(markup)).toContain('bell');
  });

  it('a row with no live session has no chip count and no text', () => {
    expect(liveSummary(aggregate({ exited: 3 }, 'exited', 0, ''))).toEqual({ total: 0, needs: 0, text: '' });
    expect(liveSummary(undefined)).toEqual({ total: 0, needs: 0, text: '' });
  });
});
