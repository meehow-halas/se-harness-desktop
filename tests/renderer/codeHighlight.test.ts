import { describe, expect, it } from 'vitest';
import { highlightCode } from '../../src/renderer/files/codeHighlight';

describe('highlightCode', () => {
  it('marks keywords, strings and comments with token classes', () => {
    const html = highlightCode('const s = "x"; // note', 'app.ts');
    expect(html).toContain('hljs-keyword');
    expect(html).toContain('hljs-string');
    expect(html).toContain('hljs-comment');
  });

  it('colours Kotlin (.kt) like the other code extensions', () => {
    expect(highlightCode('fun main() { val s = "x" }', 'Main.kt')).toContain('hljs-keyword');
  });

  it('colours JSON keys and values', () => {
    const html = highlightCode('{"name": "x", "n": 3, "ok": true}', 'data.json');
    expect(html).toContain('hljs-attr');
    expect(html).toContain('hljs-string');
    expect(html).toContain('hljs-number');
  });

  it('escapes the text and adds no token class for an unknown extension', () => {
    expect(highlightCode('<a href="x">&</a>', 'notes.txt')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;');
  });

  it('keeps the code text intact (no tags lost, only added spans)', () => {
    const source = 'def f(x):\n    return x + 1\n';
    const html = highlightCode(source, 'mod.py');
    expect(html.replace(/<[^>]+>/g, '')).toBe(source);
  });
});
