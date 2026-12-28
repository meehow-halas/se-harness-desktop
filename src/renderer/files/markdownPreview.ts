// Markdown for the Files previewer (032 D11). Parses with markdown-it (raw HTML off), then sanitises with DOMPurify.
// Images are not rendered (no remote load); links keep their text, with the target in a tooltip, and do not navigate.

import DOMPurify from 'dompurify';
import MarkdownIt from 'markdown-it';
import { highlightAs } from './codeHighlight';
import { linkFrontMatter, type FrontMatterResolver } from './frontMatterLinks';

// A fence with a known language gets token classes; no language or an unknown one stays plain text. The source view reads its blocks from the same parser.
export const markdown = new MarkdownIt({ html: false, linkify: false, typographer: false, highlight: highlightAs });

markdown.renderer.rules.image = (tokens, index) => {
  const alt = tokens[index].content;
  return markdown.utils.escapeHtml(alt === '' ? '[image]' : `[image: ${alt}]`);
};
markdown.renderer.rules.link_open = (tokens, index) => {
  const target = String(tokens[index].attrGet('href') ?? '');
  return `<span class="md-link" title="${markdown.utils.escapeHtml(target)}">`;
};
markdown.renderer.rules.link_close = () => '</span>';

// Block elements carry their source lines (059): data-src-start is 1-based, data-src-end the line after the block's last
// line (markdown-it token.map is 0-based, end exclusive). A review note on formatted Markdown uses these.
const renderTokenDefault = markdown.renderer.renderToken.bind(markdown.renderer);
markdown.renderer.renderToken = (tokens, index, options) => {
  const token = tokens[index];
  if (token.block && token.nesting === 1 && token.map !== null) {
    token.attrSet('data-src-start', String(token.map[0] + 1));
    token.attrSet('data-src-end', String(token.map[1]));
  }
  return renderTokenDefault(tokens, index, options);
};

// A leading YAML block (---, lines, ---) is shown as its own preformatted block, one key per line. Its lines are blanked
// for the Markdown parse, so the line numbers of the rest (review notes) do not move.
const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---(?=\r?\n|$)/;

// The leading YAML block with its `---` lines ('' when there is none) and the text after it.
export function splitFrontMatter(source: string): { block: string; rest: string } {
  const block = FRONTMATTER.exec(source)?.[0] ?? '';
  return { block, rest: source.slice(block.length) };
}

// `resolve` (121, the Tasks tab only) makes entries of the front matter links; without it the output is as for every caller.
export function renderMarkdown(source: string, resolve?: FrontMatterResolver): string {
  const { block, rest } = splitFrontMatter(source);
  let head = '';
  let body = source;
  if (block !== '') {
    const inner = block.slice(block.indexOf('\n') + 1, block.lastIndexOf('\n'));
    head = `<pre class="md-frontmatter">${highlightAs(inner.replace(/\r/g, ''), 'yaml')}</pre>`;
    body = '\n'.repeat(block.split('\n').length - 1) + rest;
  }
  const html = DOMPurify.sanitize(head + markdown.render(body), {
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'img', 'form', 'input', 'svg', 'math'],
    FORBID_ATTR: ['style'],
  });
  return resolve === undefined || head === '' ? html : linkFrontMatter(html, resolve);
}
