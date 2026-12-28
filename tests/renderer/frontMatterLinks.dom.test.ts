// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';
import { MarkdownBody } from '../../src/renderer/files/MarkdownBody';
import { renderMarkdown } from '../../src/renderer/files/markdownPreview';
import { namesMore } from '../../src/renderer/tasks/StubFrontMatter';

const all = (entry: string): string => `Show ${entry}`;
const render = (source: string, resolve?: (entry: string) => string | null): HTMLDivElement => {
  const box = document.createElement('div');
  box.innerHTML = renderMarkdown(source, resolve);
  return box;
};
const block = (box: HTMLElement): string => box.querySelector('pre.md-frontmatter')?.textContent ?? '';
const links = (box: HTMLElement): string[] => [...box.querySelectorAll('a.md-entry')].map((a) => a.textContent ?? '');

describe('front matter links', () => {
  const sources: [string, string, string[]][] = [
    ['a number and a name, split by highlighting', 'depends: [099-a-b, 100-c]', ['099-a-b', '100-c']],
    ['quoted entries', 'depends: ["099-a", \'b c\']', ['099-a', 'b c']],
    ['a list over several lines with a comment', 'relates: [a-1,\n  b-2, # c-3\n  d-4]', ['a-1', 'b-2', 'd-4']],
    ['dash lines', 'depends:\n  - 001-x\n  - "ABC-2" # note\nrelates:\n  - 003-y', ['001-x', 'ABC-2', '003-y']],
    ['CRLF', 'title: T\r\ndepends: [a-1, 2]', ['a-1', '2']],
    ['a blank first line', '\n\ndepends: [a-1]', ['a-1']],
  ];
  it.each(sources)('makes one link of each entry: %s', (_name, front, entries) => {
    const source = `---\n${front}\n---\nbody\n`;
    const linked = render(source, all);
    expect(block(linked)).toBe(block(render(source)));
    expect(links(linked)).toEqual(entries);
    for (const a of linked.querySelectorAll('a.md-entry')) {
      expect(a.getAttribute('aria-label')).toBe(`Show ${a.textContent}`);
      expect(a.getAttribute('title')).toBe(`Show ${a.textContent}`);
      expect(a.getAttribute('data-entry')).toBe(a.textContent);
    }
  });

  it('links only what resolves, only under depends and relates', () => {
    const linked = render('---\nid: a-1\ndepends: [a-1, gone]\ntags: [a-1]\n---\n', (e) => (e === 'a-1' ? 'Show a-1' : null));
    expect(links(linked)).toEqual(['a-1']);
    expect(linked.querySelector('a')?.closest('.md-frontmatter--linked')).not.toBeNull();
  });

  it('is unchanged without a resolver or without a resolved entry', () => {
    const source = '---\ndepends: [a-1]\n---\n';
    expect(renderMarkdown(source, () => null)).toBe(renderMarkdown(source));
    expect(links(render(source))).toEqual([]);
  });

  it('keeps markup in an entry and in the body as text', () => {
    const linked = render('---\ndepends:\n  - <a class="md-entry" data-entry="x">x</a>\n---\n<a class="md-entry" data-entry="y">y</a>\n\n```md-frontmatter\ndepends: [z]\n```\n', all);
    expect(links(linked)).toEqual(['<a class="md-entry" data-entry="x">x</a>']);
    expect(linked.querySelectorAll('a')).toHaveLength(1);
  });

  it('links nothing without a front matter block', () => {
    expect(links(render('depends: [a-1]\n\n```\ndepends: [a-1]\n```\n', all))).toEqual([]);
  });
});

describe('the stub block', () => {
  const stub = '---\ndepends: [a]\nrelates: [b]\n---';
  it('is shown when the tracker text lacks an entry of either list', () => {
    expect(namesMore(stub, 'no front matter')).toBe(true);
    expect(namesMore(stub, '---\ndepends: [a]\n---\nbody')).toBe(true);
    expect(namesMore(stub, '---\ndepends: [a, b]\n---\n')).toBe(true);
    expect(namesMore(stub, '---\r\ndepends:\r\n  - a\r\nrelates: [b, c]\r\n---\r\n')).toBe(false);
  });
});

describe('a followed link', () => {
  it('follows on the main button only and never navigates', () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    const follow = vi.fn();
    const host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    act(() => root.render(createElement(MarkdownBody, { text: '---\ndepends: [a-1]\n---\nbody\n', links: { resolve: all, follow } })));
    const link = host.querySelector('a.md-entry') as HTMLElement;
    const send = (target: Element, type: string, button: number): boolean => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, button });
      act(() => void target.dispatchEvent(event));
      return event.defaultPrevented;
    };
    expect(send(link, 'auxclick', 1)).toBe(true);
    expect(send(host.querySelector('p') as Element, 'click', 0)).toBe(false);
    expect(follow).not.toHaveBeenCalled();
    expect(send(link, 'click', 0)).toBe(true);
    expect(follow.mock.calls).toEqual([['a-1']]);
    act(() => root.unmount());
    host.remove();
  });
});
