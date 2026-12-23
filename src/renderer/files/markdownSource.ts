// Markdown source with token classes (103). highlight.js colours the inline syntax, but its Markdown grammar does not
// know front matter and lets an unclosed `_` or `*` run over the following blocks, headings included. So the blocks come
// from the parser of the formatted view, and highlight.js sees one block at a time. The text itself never changes.

import { escapeHtml, highlightAs } from './codeHighlight';
import { markdown, splitFrontMatter } from './markdownPreview';

const LINE = /[^\r\n]*(?:\r\n|\r|\n)|[^\r\n]+/g;
const FRONT_MATTER_RULE = '<span class="hljs-meta">---</span>';

// Characters highlight.js would misread: `_` inside a word (not emphasis), and an indent or `#` at a line start (code and
// headings are known from the parser). They are swapped for a noncharacter and put back in the same order.
const MASK = '\uffff';
const MISREAD = /(?<=[\p{L}\p{N}])_+(?=[\p{L}\p{N}])|^[ \t#]+|\uffff/gmu;

function highlightInline(text: string): string {
  const indent = /^[ \t]*/.exec(text)?.[0] ?? '';
  const masked: string[] = [];
  const safe = text.slice(indent.length).replace(MISREAD, (found) => {
    masked.push(...found);
    return MASK.repeat(found.length);
  });
  let next = 0;
  return indent + highlightAs(safe, 'markdown').replaceAll(MASK, () => masked[next++]);
}

const inSpan = (className: string, html: string): string => `<span class="${className}">${html}</span>`;

function highlightBody(source: string): string {
  const lines = source.match(LINE) ?? [];
  const quoted = new Set<number>();
  let html = '';
  let line = 0;
  const add = (end: number, render: (text: string) => string): void => {
    const block = render(lines.slice(line, end).join(''));
    html += quoted.has(line) ? inSpan('hljs-quote', block) : block;
    line = end;
  };
  const addSingleLinesTo = (end: number): void => {
    while (line < end) add(line + 1, highlightInline);
  };

  for (const { type, map } of markdown.parse(source, {})) {
    if (map === null) continue;
    const [start, end] = map;
    if (type === 'blockquote_open') for (let i = start; i < end; i += 1) quoted.add(i);
    // The text of a heading or a table cell: its lines are already done.
    if (start < line) continue;
    if (type === 'fence' || type === 'code_block') {
      addSingleLinesTo(start);
      add(end, (text) => inSpan('hljs-code', escapeHtml(text)));
    } else if (type === 'heading_open') {
      addSingleLinesTo(start);
      add(end, (text) => inSpan('hljs-section', highlightInline(text)));
    } else if (type === 'inline') {
      addSingleLinesTo(start);
      add(end, highlightInline);
    }
  }
  addSingleLinesTo(lines.length);
  return html;
}

export function highlightMarkdownSource(source: string): string {
  const { block, rest } = splitFrontMatter(source);
  const front = block === '' ? '' : FRONT_MATTER_RULE + highlightAs(block.slice(3, -3), 'yaml') + FRONT_MATTER_RULE;
  // An HTML parser turns a bare carriage return into a line break; as a reference it stays what it is.
  return `${front}<span class="md-source">${highlightBody(rest)}</span>`.replaceAll('\r', '&#13;');
}
