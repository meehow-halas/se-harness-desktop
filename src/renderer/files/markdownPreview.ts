// Markdown for the Files previewer (032 D11). Parses with markdown-it (raw HTML off), then sanitises with DOMPurify.
// Images are not rendered (no remote load); links keep their text, with the target in a tooltip, and do not navigate.

import DOMPurify from 'dompurify';
import MarkdownIt from 'markdown-it';

const markdown = new MarkdownIt({ html: false, linkify: false, typographer: false });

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

export function renderMarkdown(source: string): string {
  return DOMPurify.sanitize(markdown.render(source), {
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'img', 'form', 'input', 'svg', 'math'],
    FORBID_ATTR: ['style'],
  });
}
