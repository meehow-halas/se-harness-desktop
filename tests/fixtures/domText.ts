// The text node and offset of a character position in an element's text, whatever spans the text is split into.
export function textPoint(root: Node, offset: number): [Node, number] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let left = offset;
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const { length } = node.textContent ?? '';
    if (left < length) return [node, left];
    left -= length;
  }
  throw new Error(`no text at ${offset}`);
}
