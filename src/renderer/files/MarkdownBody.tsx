import { useMemo, type MouseEvent } from 'react';
import type { FrontMatterLinks } from './frontMatterLinks';
import { renderMarkdown } from './markdownPreview';

// The formatted text of a Markdown document. With `links` (121) the entries of its front matter are followed here.
export function MarkdownBody({ text, links }: { text: string; links?: FrontMatterLinks }) {
  const resolve = links?.resolve;
  const html = useMemo(() => renderMarkdown(text, resolve), [text, resolve]);
  // The same object for the same text, so a render leaves the DOM, its focus and its selection alone.
  const inner = useMemo(() => ({ __html: html }), [html]);
  const follow = (e: MouseEvent<HTMLDivElement>): void => {
    const link = (e.target as Element).closest('a.md-entry');
    if (link === null) return;
    // Never a navigation of the window, whatever the button.
    e.preventDefault();
    if (e.button === 0) links?.follow(link.getAttribute('data-entry') ?? '');
  };
  return <div className="files-preview__markdown-body" data-find-text="" onClick={follow} onAuxClick={follow} dangerouslySetInnerHTML={inner} />;
}
