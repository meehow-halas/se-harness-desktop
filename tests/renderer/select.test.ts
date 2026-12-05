import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Select } from '../../src/renderer/ui/Select';

describe('Select', () => {
  it('keeps a native select with every prop, inside the wrapper that draws the chevron', () => {
    const html = renderToStaticMarkup(
      createElement(Select, { id: 'status', disabled: true, 'aria-describedby': 'hint', defaultValue: 'a' }, createElement('option', { value: 'a' }, 'A')),
    );
    expect(html).toMatch(/^<span class="select"><select id="status" disabled="" aria-describedby="hint"><option value="a" selected="">A<\/option><\/select><\/span>$/);
  });
});
