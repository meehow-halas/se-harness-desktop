import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CostValue } from '../../src/renderer/cost/CostValue';
import { NO_USAGE } from '../../src/renderer/cost/costFormat';

const render = (props: Partial<Parameters<typeof CostValue>[0]>) =>
  renderToStaticMarkup(createElement(CostValue, { className: 'slot', agg: NO_USAGE, descId: 'd', ...props }));

describe('CostValue without usage', () => {
  it('shows the dash by default', () => {
    expect(render({})).toContain('>—</span>');
  });

  it('shows nothing when asked to, and keeps the description', () => {
    const html = render({ blankWhenNone: true });
    expect(html).not.toContain('—');
    expect(html).toContain('id="d">No usage recorded yet</span>');
  });

  it('still shows the dash for an error', () => {
    expect(render({ blankWhenNone: true, error: true })).toContain('>—</span>');
  });
});
