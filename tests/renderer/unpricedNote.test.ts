import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnpricedNote } from '../../src/renderer/projects/CostSection';

function buttonOf(node: ReactNode): ReactElement<{ onClick: () => void }> {
  const children = isValidElement<{ children?: ReactNode }>(node) ? [node.props.children].flat() : [];
  const found = children.find((c) => isValidElement(c) && c.type === 'button');
  if (!found) throw new Error('no button');
  return found as ReactElement<{ onClick: () => void }>;
}

describe('records without a price under the cost summary (015 D10)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('says how many, with a button to Settings > Prices', () => {
    expect(renderToStaticMarkup(createElement(UnpricedNote, { records: 1 }))).toContain('1 record has no price.');
    const markup = renderToStaticMarkup(createElement(UnpricedNote, { records: 7 }));
    expect(markup).toContain('7 records have no price.');
    expect(markup).toMatch(/<button type="button">Settings &gt; Prices<\/button>/);
  });

  it('opens the Prices section', () => {
    const location = { hash: '#projects' };
    vi.stubGlobal('window', { location });
    buttonOf(UnpricedNote({ records: 2 })).props.onClick();
    expect(location.hash).toBe('#settings/prices');
  });
});
