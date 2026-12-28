// The matches of a find field in the text shown on screen (120). Pure DOM reading: nothing is changed.

const BLOCKS = new Set(['ADDRESS', 'BLOCKQUOTE', 'DD', 'DIV', 'DL', 'DT', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'OL', 'P', 'PRE', 'TABLE', 'TBODY', 'TD', 'TH', 'THEAD', 'TR', 'UL']);

export interface TextMatch {
  range: Range;
  root: HTMLElement;
  // The same text at the same place gives the same key, so the current match survives a re-render.
  key: string;
}

// One character at a time, so that an offset in the lowered text is an offset in the original.
function lower(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    const l = c.toLowerCase();
    out += l.length === 1 ? l : c;
  }
  return out;
}

// The text of a root in pieces no match may cross: paragraphs, blocks, table cells, line breaks.
function pieces(root: HTMLElement): Text[][] {
  const out: Text[][] = [];
  let current: Text[] = [];
  const cut = (): void => {
    if (current.length > 0) out.push(current);
    current = [];
  };
  const walk = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE) {
      current.push(node as Text);
      return;
    }
    if (!(node instanceof Element) || node.hasAttribute('data-find-skip')) return;
    const breaks = node.tagName === 'BR' || BLOCKS.has(node.tagName);
    if (breaks) cut();
    node.childNodes.forEach(walk);
    if (breaks) cut();
  };
  root.childNodes.forEach(walk);
  cut();
  return out;
}

// `keyOf` names a root among the others (a diff line's file and kind).
export function findMatches(roots: readonly HTMLElement[], query: string, keyOf: (root: HTMLElement) => string = () => ''): TextMatch[] {
  const needle = lower(query);
  if (needle === '') return [];
  const out: TextMatch[] = [];
  const seen = new Map<string, number>();
  for (const root of roots) {
    const name = keyOf(root);
    for (const nodes of pieces(root)) {
      const text = nodes.map((n) => n.data).join('');
      const hay = lower(text);
      const at = (offset: number, end: boolean): [Text, number] => {
        let rest = offset;
        for (const node of nodes) {
          if (rest < node.length || (end && rest === node.length)) return [node, rest];
          rest -= node.length;
        }
        const last = nodes[nodes.length - 1];
        return [last, last.length];
      };
      for (let i = hay.indexOf(needle); i !== -1; i = hay.indexOf(needle, i + needle.length)) {
        const range = document.createRange();
        range.setStart(...at(i, false));
        range.setEnd(...at(i + needle.length, true));
        const base = `${name}\0${text}\0${i}`;
        const nth = seen.get(base) ?? 0;
        seen.set(base, nth + 1);
        out.push({ range, root, key: `${base}\0${nth}` });
      }
    }
  }
  return out;
}
