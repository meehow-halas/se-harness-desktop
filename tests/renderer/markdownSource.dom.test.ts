// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { highlightMarkdownSource } from '../../src/renderer/files/markdownSource';

function show(source: string): HTMLPreElement {
  const pre = document.createElement('pre');
  pre.innerHTML = highlightMarkdownSource(source);
  return pre;
}
const texts = (root: ParentNode, selector: string): string[] => [...root.querySelectorAll(selector)].map((el) => (el.textContent ?? '').trim());

describe('highlightMarkdownSource (103)', () => {
  it('marks headings, bullets, strong, emphasis, code, links and quotes', () => {
    const pre = show('# Head\n\n- **b** *i* `c`\n- [t](http://u)\n\n> said\n');
    expect(texts(pre, '.hljs-section')).toEqual(['# Head']);
    expect(texts(pre, '.hljs-bullet')).toEqual(['-', '-']);
    expect(texts(pre, '.hljs-strong')).toEqual(['**b**']);
    expect(texts(pre, '.hljs-emphasis')).toEqual(['*i*']);
    expect(texts(pre, '.hljs-code')).toEqual(['`c`']);
    expect(texts(pre, '.hljs-string')).toEqual(['t']);
    expect(texts(pre, '.hljs-link')).toEqual(['http://u']);
    expect(texts(pre, '.hljs-quote')).toContain('> said');
  });

  it('colours the front matter as YAML: no line of it is a heading, a bullet of Markdown or a quote', () => {
    const pre = show('---\nid: one\n# note\ntitle: "open\nlist:\n  - a\n---\n\n# Head\n');
    expect(texts(pre, '.hljs-attr')).toContain('id:');
    expect(texts(pre, '.hljs-string')).toContain('one');
    expect(texts(pre, '.hljs-meta')).toEqual(['---', '---']);
    // The body starts after the closing line: only there do the Markdown rules apply.
    expect(texts(pre, '.hljs-section')).toEqual(['# Head']);
    expect(pre.querySelector('.md-source .hljs-attr, .md-source .hljs-meta')).toBeNull();
  });

  it.each(['```ts', '```', '~~~yaml', '````md'])('shows a whole %s fence as one colour, its fence lines included', (open) => {
    const fence = `${open}\n# const a = "x";\n- **b** \`c\`\n${/^\W+/.exec(open)?.[0]}`;
    const pre = show(`before\n\n${fence}\n\n# After\n`);
    expect(texts(pre, '.hljs-code')).toEqual([fence]);
    expect(pre.querySelector('.hljs-code *')).toBeNull();
    expect(texts(pre, '.hljs-section')).toEqual(['# After']);
  });

  it('an unclosed marker or a name with underscores does not run into the next block', () => {
    const pre = show('a_b and *open\n\n# Head\n\n- foo_bar\n- baz_qux\n');
    expect(texts(pre, '.hljs-section')).toEqual(['# Head']);
    expect(texts(pre, '.hljs-emphasis')).toEqual(['*open']);
    expect(texts(pre, '.hljs-bullet')).toEqual(['-', '-']);
  });

  it('follows the parser: "#12" in a text is no heading, an underlined heading is one, an indented list text is no code', () => {
    const pre = show('see\n#12 there\n\nTitle\n---\n\n10. item\n    more\n');
    expect(texts(pre, '.hljs-section')).toContain('Title\n---');
    expect(pre.textContent).toContain('#12 there');
    expect(texts(pre, '.hljs-section').join()).not.toContain('#12');
    expect(pre.querySelector('.hljs-code')).toBeNull();
  });

  it.each([
    ['CRLF with front matter', '---\r\na: 1\r\n---\r\n# H\r\n\r\ntext\r\n'],
    ['no final line break', '# H\n\nlast'],
    ['leading and trailing blank lines', '\n\n# H\n\n\n'],
    ['an unclosed fence', 'x\n\n```ts\nconst'],
    ['a table and nested lists', '| a_b | c |\n|---|---|\n| `d` | e |\n\n1. x\n   - y_z\n\n     > q\n'],
    ['a noncharacter and a lone carriage return', 'a_b \uffff c_d\rnext'],
    ['HTML and entities', '<img src=x onerror="boom()"> &amp; <script>x</script>\n\n```\n</pre><b>\n```\n'],
    ['an empty text', ''],
  ])('keeps the text: %s', (_name, source) => {
    const pre = show(source);
    expect(pre.textContent).toBe(source);
    expect(pre.querySelector(':not(span)')).toBeNull();
  });
});
