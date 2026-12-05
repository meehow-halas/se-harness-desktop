import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Field } from '../../src/renderer/projects/dialogs';

// 023 requirement 6: a control whose field shows an error is marked invalid, so it gets the error outline.
const render = (error: string | null, props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(Field, { id: 'x', label: 'Name', error, children: createElement('input', { id: 'x', ...props }) }));

describe('Field', () => {
  it('marks the control invalid and links the error while there is one', () => {
    const html = render('Enter a name.');
    expect(html).toMatch(/<input[^>]*aria-invalid="true"/);
    expect(html).toMatch(/<input[^>]*aria-describedby="x-error"/);
  });

  it('adds no invalid mark without an error and keeps one the caller set', () => {
    expect(render(null)).not.toContain('aria-invalid');
    expect(render(null, { 'aria-invalid': true })).toMatch(/<input[^>]*aria-invalid="true"/);
  });
});
