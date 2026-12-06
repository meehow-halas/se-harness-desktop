import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EmptyState } from '../../src/renderer/ui/EmptyState';

// 025 empty states: one pattern, an icon that is decorative, one sentence and the one action when there is one.
describe('EmptyState (025)', () => {
  it('renders a decorative icon, the sentence and no action when none is given', () => {
    const html = renderToStaticMarkup(createElement(EmptyState, { icon: 'archive', text: 'No archived projects.' }));
    expect(html).toContain('data-icon="archive"');
    expect(html).toMatch(/<svg[^>]*aria-hidden="true"/);
    expect(html).toContain('<p>No archived projects.</p>');
    expect(html).not.toContain('empty-state__actions');
  });

  it('renders the action inside the actions row', () => {
    const html = renderToStaticMarkup(
      createElement(EmptyState, { icon: 'archive', text: 'x', action: createElement('button', { type: 'button' }, 'Show archived costs') }),
    );
    expect(html).toContain('<div class="empty-state__actions"><button type="button">Show archived costs</button></div>');
  });
});
