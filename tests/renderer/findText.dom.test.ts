// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { findMatches } from '../../src/renderer/find/findText';

const root = (html: string): HTMLElement => {
  const el = document.createElement('div');
  el.innerHTML = html;
  return el;
};
const texts = (html: string, query: string): string[] => findMatches([root(html)], query).map((m) => m.range.toString());

describe('findMatches (120)', () => {
  it('is case-insensitive, crosses colour spans, not paragraphs, cells or line breaks', () => {
    expect(texts('<pre><span>Con</span><span>ST</span> const</pre>', 'const')).toEqual(['ConST', 'const']);
    expect(texts('<p>fo</p><p>o</p><table><tbody><tr><td>fo</td><td>o</td></tr></tbody></table>fo<br>o', 'foo')).toEqual([]);
    expect(texts('<p>aaaa</p>', 'aa')).toEqual(['aa', 'aa']);
  });

  it('keeps offsets after a character whose lower case is longer, and skips what is marked', () => {
    expect(texts('<p>İx Key</p>', 'key')).toEqual(['Key']);
    expect(texts('<p>key<span data-find-skip="">key</span></p>', 'key')).toEqual(['key']);
  });

  it('gives the same text at the same place the same key after a re-render, and equal lines different keys', () => {
    const keys = (): string[] => findMatches([root('<p>x</p><p>x</p>')], 'x').map((m) => m.key);
    expect(keys()).toEqual(keys());
    expect(new Set(keys()).size).toBe(2);
  });
});
