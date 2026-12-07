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

export function renderMarkdown(source: string): string {
  return DOMPurify.sanitize(markdown.render(source), {
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'img', 'form', 'input', 'svg', 'math'],
    FORBID_ATTR: ['style'],
  });
}
