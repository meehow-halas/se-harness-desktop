// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '../../src/renderer/files/markdownPreview';

function render(source: string): HTMLDivElement {
  const host = document.createElement('div');
  host.innerHTML = renderMarkdown(source);
  return host;
}

describe('renderMarkdown (032 sanitised)', () => {
  it('renders headings, lists and code blocks', () => {
    const host = render('# Title\n\n- one\n- two\n\n```\ncode\n```\n');
    expect(host.querySelector('h1')?.textContent).toBe('Title');
    expect(host.querySelectorAll('li')).toHaveLength(2);
    expect(host.querySelector('pre code')?.textContent).toBe('code\n');
  });

  it('drops a script written as raw HTML and any event attribute', () => {
    const host = render('hi <script>window.__pwned = true</script> <b onclick="x()">b</b>');
    expect(host.querySelector('script')).toBeNull();
    // Raw HTML is off: the tags are text, so no element carries the handler.
    expect(host.querySelector('[onclick]')).toBeNull();
    expect(host.textContent).toContain('<b onclick="x()">b</b>');
  });

  it('does not load a remote image: the image becomes text', () => {
    const host = render('![logo](https://example.com/x.png)');
    expect(host.querySelector('img')).toBeNull();
    expect(host.textContent).toContain('[image: logo]');
  });

  it('shows a link as text with the target in a tooltip and no anchor', () => {
    const host = render('[docs](https://example.com/docs)');
    expect(host.querySelector('a')).toBeNull();
    const link = host.querySelector('span.md-link');
    expect(link?.textContent).toBe('docs');
    expect(link?.getAttribute('title')).toBe('https://example.com/docs');
  });
});
