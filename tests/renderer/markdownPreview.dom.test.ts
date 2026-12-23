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

  it('shows a leading YAML block line by line and renders the body after it as Markdown', () => {
    const host = render('---\nid: 062\ntitle: One\nrelates: [a, b]\n---\n\n# Heading\n');
    const front = host.querySelector('pre.md-frontmatter');
    expect(front?.textContent).toBe('id: 062\ntitle: One\nrelates: [a, b]');
    expect(host.querySelector('h1')?.textContent).toBe('Heading');
    expect(host.textContent).not.toContain('---');
  });

  it('keeps the line numbers of the body when a YAML block is shown', () => {
    // Lines: 1-3 YAML, 4 blank, 5 'first', 6 blank, 7 'second'. The body keeps these numbers for review notes.
    const host = render('---\nid: 062\n---\n\nfirst\n\nsecond\n');
    const starts = [...host.querySelectorAll('p')].map((p) => p.getAttribute('data-src-start'));
    expect(starts).toEqual(['5', '7']);
  });

  it('shows a link as text with the target in a tooltip and no anchor', () => {
    const host = render('[docs](https://example.com/docs)');
    expect(host.querySelector('a')).toBeNull();
    const link = host.querySelector('span.md-link');
    expect(link?.textContent).toBe('docs');
    expect(link?.getAttribute('title')).toBe('https://example.com/docs');
  });

  it('marks YAML tokens in the front matter block and keeps its text', () => {
    const front = render('---\nid: 062\ntitle: "<b>x</b>"\n# note\n---\nbody\n').querySelector('pre.md-frontmatter');
    expect([...(front?.querySelectorAll('.hljs-attr') ?? [])].map((el) => el.textContent)).toEqual(['id:', 'title:']);
    expect(front?.querySelector('.hljs-string')?.textContent).toBe('"<b>x</b>"');
    expect(front?.querySelector('.hljs-comment')?.textContent).toBe('# note');
    expect(front?.textContent).toBe('id: 062\ntitle: "<b>x</b>"\n# note');
  });

  it.each([['ts', 'const a = 1;', 'const'], ['python', 'def f(): pass', 'def']])('colours a %s fence by its language', (language, code, keyword) => {
    const block = render(`\`\`\`${language}\n${code}\n\`\`\`\n`).querySelector('pre code');
    expect(block?.querySelector('.hljs-keyword')?.textContent).toBe(keyword);
    expect(block?.textContent).toBe(`${code}\n`);
  });

  it.each(['', 'nosuchlang', 'constructor'])('shows a fence with the language "%s" as plain text', (language) => {
    const block = render(`\`\`\`${language}\nconst a = "x";\n\`\`\`\n`).querySelector('pre code');
    expect(block?.children).toHaveLength(0);
    expect(block?.textContent).toBe('const a = "x";\n');
  });

  it.each(['', 'nosuchlang', 'html', 'ts'])('keeps HTML in a "%s" fence as text', (language) => {
    const code = '<img src=x onerror="boom()"><script>boom()</script>';
    const block = render(`\`\`\`${language}\n${code}\n\`\`\`\n`).querySelector('pre code');
    expect(block?.querySelector('img, script')).toBeNull();
    expect(block?.textContent).toBe(`${code}\n`);
  });
});
