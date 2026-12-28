// Links on the entries of `depends` and `relates` in a shown front matter block (121). Added after highlighting and
// sanitising, around text offsets, because a colour span can cut an entry in two. The block's text does not change.

import { frontmatterEntries, type FrontMatterEntry } from '../../shared/frontMatter';

// The accessible name of the link of an entry; null: the entry stays plain text.
export type FrontMatterResolver = (entry: string) => string | null;

export interface FrontMatterLinks {
  resolve: FrontMatterResolver;
  follow(entry: string): void;
}

const LINKED_KEYS = ['depends', 'relates'];
const OPEN = '---\n';

// The entries of `depends` and `relates` of a block's text (its lines without the `---` lines), with their places in it.
function blockEntries(block: string): (FrontMatterEntry & { key: string })[] {
  const text = `${OPEN}${block}\n---`;
  return LINKED_KEYS.flatMap((key) => frontmatterEntries(text, key).map((e) => ({ key, value: e.value, start: e.start - OPEN.length, end: e.end - OPEN.length })));
}

// The text node and the offset in it of a place in the text of `root`; an end stays in the node it closes.
function placeOf(root: Node, offset: number, end: boolean): [Node, number] | null {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let left = offset;
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const length = node.textContent?.length ?? 0;
    if (left < length || (end && left === length)) return [node, left];
    left -= length;
  }
  return null;
}

export function linkFrontMatter(html: string, resolve: FrontMatterResolver): string {
  const template = document.createElement('template');
  template.innerHTML = html;
  const block = template.content.firstElementChild;
  if (block === null || !block.matches('pre.md-frontmatter')) return html;
  let linked = false;
  // From the last entry to the first, so an added link moves no place that is still to be used.
  for (const entry of blockEntries(block.textContent ?? '').sort((a, b) => b.start - a.start)) {
    const name = resolve(entry.value);
    if (name === null) continue;
    const start = placeOf(block, entry.start, false);
    const end = placeOf(block, entry.end, true);
    if (start === null || end === null) continue;
    const range = document.createRange();
    range.setStart(...start);
    range.setEnd(...end);
    const link = document.createElement('a');
    link.className = 'md-entry';
    link.setAttribute('href', '#');
    link.setAttribute('draggable', 'false');
    link.setAttribute('data-entry', entry.value);
    link.setAttribute('aria-label', name);
    link.setAttribute('title', name);
    link.append(range.extractContents());
    range.insertNode(link);
    linked = true;
  }
  if (!linked) return html;
  block.classList.add('md-frontmatter--linked');
  // A parser drops a line break that opens a `pre`: a second one keeps the block's first line as it was.
  return template.innerHTML.replace(/^<pre[^>]*>(?=\n)/, '$&\n');
}
