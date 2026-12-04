import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CostValue, costDescId } from '../../src/renderer/cost/CostValue';
import { formatCost } from '../../src/renderer/cost/costFormat';

// Rendered to static markup (no DOM needed). Checks the description id that an owner's aria-describedby points at:
// exposed once, with the slot's description text, and never empty when costs are loaded.

// React escapes these characters in text nodes; the expected text is escaped the same way.
const escapeText = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#x27;' })[c] ?? c);

// The text of the element that carries the id, or null when the id is not in the markup.
function descriptionText(markup: string, id: string): string | null {
  const match = new RegExp(`<span class="visually-hidden" id="${id}">([^<]*)</span>`).exec(markup);
  return match === null ? null : match[1];
}

describe('cost description ids (015 D5, aria-describedby targets)', () => {
  it('the id appears once, with the same description the slot gives', () => {
    const id = costDescId('tile', 'session-1');
    const markup = renderToStaticMarkup(createElement(CostValue, { className: 'slot', agg: null, error: false, descId: id }));
    expect(markup.split(`id="${id}"`).length - 1).toBe(1);
    expect(descriptionText(markup, id)).toBe(escapeText(formatCost(null, { error: false }).description));
  });

  it('while loading the id still resolves, to empty text', () => {
    const id = costDescId('frame', 'workspace-1');
    const markup = renderToStaticMarkup(createElement(CostValue, { className: 'slot', agg: undefined, descId: id }));
    expect(descriptionText(markup, id)).toBe('');
  });

  it('the same entity shown in two places gets two different ids', () => {
    const tree = costDescId('tree-workspace', 'w1');
    const frame = costDescId('frame', 'w1');
    expect(tree).not.toBe(frame);
    expect(costDescId('tile', 's1')).not.toBe(costDescId('tile', 's2'));
    const markup = renderToStaticMarkup(createElement(CostValue, { className: 'slot', agg: null, descId: frame }));
    expect(markup).not.toContain(`id="${tree}"`);
  });
});
