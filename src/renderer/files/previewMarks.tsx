// Review-note marks and jump geometry shared by the Files previewer (059) and the artifact preview (077): the places a
// selection or a note refers to, measured from the rendered view, and the layer that draws them.
import type { ReactNode } from 'react';
import { type NoteRef, type ReviewNote } from '../../shared/reviewNotes';
import { STRINGS } from '../projects/strings';
import { useNoteChipMenu } from '../notes/noteChipMenu';
import { markGroups } from './fileMarks';
import { Button } from '../ui/Button';

// The markdown blocks a selection covers, as [0-based start, end exclusive] source line pairs (059, D2 of 077). A block that
// wraps a selected block is left out unless the selection covers its own text (a list item with text before a nested
// list keeps that text's line). A list or quote has no own text and is left out. Whitespace between items is not the
// block's text: only a text node with words counts.
export function selectedBlocks(root: HTMLElement, range: Range): Array<[number, number]> {
  const hits = Array.from(root.querySelectorAll<HTMLElement>('[data-src-start]')).filter((el) => range.intersectsNode(el));
  const ownTextSelected = (el: HTMLElement): boolean =>
    Array.from(el.childNodes).some(
      (node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '' && range.intersectsNode(node),
    );
  return hits
    .filter((el) => !hits.some((other) => other !== el && el.contains(other)) || ownTextSelected(el))
    .map((el): [number, number] => [Number(el.dataset.srcStart) - 1, Number(el.dataset.srcEnd)]);
}

export function offsetWithin(container: HTMLElement, node: Node, offset: number): number {
  const range = document.createRange();
  range.selectNodeContents(container);
  range.setEnd(node, offset);
  return range.toString().length;
}

export function countLines(text: string): number {
  let n = 0;
  for (const ch of text) if (ch === '\n') n += 1;
  return n;
}


// --- Marks and jump geometry (059) -----------------------------------------------------------------------------------

// A stable empty list: a new array each render would re-run the layout effects that depend on it.
export const NO_REFS: NoteRef[] = [];

export interface Box {
  top: number;
  height: number;
}

export type Mark =
  | { kind: 'marker'; top: number; nums: number[]; ids: string[]; label: string }
  | { kind: 'strip'; top: number; height: number };

const LINE_VIEWS = new Set(['text', 'code', 'json-raw', 'markdown-source', 'csv-raw']);

// The positions in the rendered view, relative to the scrolling content (its scroll offset included).
function geometryOf(root: HTMLElement) {
  const content = root.querySelector<HTMLElement>('.files-preview__content');
  if (content === null) return null;
  const base = content.getBoundingClientRect();
  const boxOf = (el: Element): Box => {
    const r = el.getBoundingClientRect();
    return { top: r.top - base.top + content.scrollTop, height: r.height };
  };
  const pre = root.querySelector<HTMLElement>('.files-preview__text');
  let lh = pre === null ? NaN : parseFloat(getComputedStyle(pre).lineHeight);
  if (!Number.isFinite(lh)) lh = 18;
  // The text starts below the pre's 8 px padding; one line is lh high.
  const firstLine = pre === null ? 0 : boxOf(pre).top + 8;
  const rows = (start: number, end: number): HTMLElement[] =>
    Array.from(root.querySelectorAll<HTMLElement>('tbody tr')).filter((tr) => {
      const n = Number(tr.querySelector('td')?.textContent);
      return n >= start && n <= end;
    });
  return {
    lineBox: (start: number, end: number): Box => ({ top: firstLine + (start - 1) * lh, height: (end - start + 1) * lh }),
    blockEl: (start: number): HTMLElement | null => root.querySelector<HTMLElement>(`[data-src-start="${start}"]`),
    rowBox: (start: number, end: number): Box | null => {
      const found = rows(start, end);
      if (found.length === 0) return null;
      const first = boxOf(found[0]);
      const last = boxOf(found[found.length - 1]);
      return { top: first.top, height: last.top + last.height - first.top };
    },
    boxOf,
  };
}

// The marks of the shown view: a marker at the first place of each group of notes, a strip along each line range.
export function measureMarks(root: HTMLElement, notes: ReviewNote[], absolutePath: string): Mark[] {
  const geo = geometryOf(root);
  if (geo === null) return [];
  const view = root.dataset.view ?? '';
  const out: Mark[] = [];
  if (LINE_VIEWS.has(view)) {
    for (const group of markGroups(notes, absolutePath, ['lines'])) {
      const ranges = group.ranges.map((r) => geo.lineBox(r.start, r.end));
      for (const box of ranges) out.push({ kind: 'strip', top: box.top, height: box.height });
      out.push({ kind: 'marker', top: geo.lineBox(group.key, group.key).top, nums: group.nums, ids: group.ids, label: group.text.slice(0, 60) });
    }
  } else if (view === 'markdown-formatted') {
    for (const group of markGroups(notes, absolutePath, ['markdown'])) {
      const el = geo.blockEl(group.key);
      if (el === null) continue;
      out.push({ kind: 'marker', top: geo.boxOf(el).top, nums: group.nums, ids: group.ids, label: group.text.slice(0, 60) });
    }
  } else if (view === 'csv-table') {
    for (const group of markGroups(notes, absolutePath, ['csv'])) {
      const first = geo.rowBox(group.key, group.key);
      if (first === null) continue;
      for (const r of group.ranges) {
        const box = geo.rowBox(r.start, r.end);
        if (box !== null) out.push({ kind: 'strip', top: box.top, height: box.height });
      }
      out.push({ kind: 'marker', top: first.top, nums: group.nums, ids: group.ids, label: group.text.slice(0, 60) });
    }
  }
  return out;
}

// The lines of the raw JSON text that hold a note's quote (made in Pretty, which has no source lines): the first quoted
// line is found by its trimmed text, and the quote's line count is taken from there. Null when it is not found.
function jsonQuoteLines(root: HTMLElement, ref: NoteRef): { start: number; end: number } | null {
  const lines = (root.querySelector('.files-preview__text')?.textContent ?? '').split('\n');
  const first = ref.quote[0]?.text.trim() ?? '';
  if (first === '') return null;
  const index = lines.findIndex((line) => line.trim() === first);
  if (index < 0) return null;
  return { start: index + 1, end: Math.min(lines.length, index + ref.quote.length) };
}

// Where a jump lands in the rendered view, or null (a whole-file or unknown place).
export function jumpBox(root: HTMLElement, ref: NoteRef): Box | null {
  const geo = geometryOf(root);
  if (geo === null) return null;
  if (ref.kind === 'json') {
    const range = root.dataset.view === 'json-raw' ? jsonQuoteLines(root, ref) : null;
    return range === null ? null : geo.lineBox(range.start, range.end);
  }
  // A reference with its own comparison opens the file without a place (104): its lines are not this file's.
  if (ref.startLine === null || ref.endLine === null || ref.compare !== undefined) return null;
  const view = root.dataset.view ?? '';
  if (LINE_VIEWS.has(view) && (ref.kind ?? 'lines') === 'lines') return geo.lineBox(ref.startLine, ref.endLine);
  if (view === 'markdown-formatted' && ref.kind === 'markdown') {
    const el = geo.blockEl(ref.startLine);
    return el === null ? null : geo.boxOf(el);
  }
  if (view === 'csv-table' && ref.kind === 'csv') return geo.rowBox(ref.startLine, ref.endLine);
  return null;
}

// The view a reference needs in order to be placed; 'any' when every view (or none) can show it.
export function viewForRef(ref: NoteRef, kindOfShown: string): string {
  const kind = ref.kind ?? 'lines';
  if (kind === 'markdown') return 'markdown-formatted';
  if (kind === 'json') return 'json-raw';
  if (kind === 'csv') return 'csv-table';
  if (kind === 'lines' && kindOfShown === 'markdown') return 'markdown-source';
  if (kind === 'lines' && kindOfShown === 'json') return 'json-raw';
  if (kind === 'lines' && kindOfShown === 'csv') return 'csv-raw';
  return 'any';
}

// The marks and the jump highlight, drawn in the scrolling content so they scroll with the text.
export function MarkLayer({
  marks,
  highlight,
  hoverBoxes,
  onPress,
  onHover,
  onEdit,
  onDelete,
  markerName = STRINGS.review.markerLabel,
}: {
  marks: Mark[];
  highlight: Box | null;
  hoverBoxes: Box[];
  onPress(ids: string[]): void;
  onHover(ids: string[] | null): void;
  onEdit?(ids: string[]): void;
  onDelete?(ids: string[]): void;
  // The accessible name of a marker (the artifact preview names them with a cut text, 077).
  markerName?(nums: number[], text: string): string;
}) {
  const chipMenu = useNoteChipMenu(onEdit ?? (() => undefined), onDelete ?? (() => undefined));
  return (
    <>
      {marks.map((m, i) =>
        m.kind === 'strip' ? (
          <span key={`strip-${i}`} className="files-preview__strip-bar" aria-hidden="true" style={{ top: m.top, height: m.height }} />
        ) : (
          <Button
            key={`marker-${i}`}
            className="files-preview__marker review-chip"
            aria-label={markerName(m.nums, m.label)}
            data-note-ids={m.ids.join(' ')}
            style={{ top: m.top }}
            onPress={() => onPress(m.ids)}
            onMouseEnter={() => onHover(m.ids)}
            onMouseLeave={() => onHover(null)}
            onContextMenu={
              onEdit === undefined
                ? undefined
                : (e) => {
                    e.preventDefault();
                    chipMenu.openAt(m.ids, e.clientX, e.clientY, e.currentTarget);
                  }
            }
          >
            {m.nums.join(',')}
          </Button>
        ),
      )}
      {chipMenu.element}
      {hoverBoxes.map((b, i) => (
        <span key={`hover-${i}`} className="files-preview__hover" aria-hidden="true" style={{ top: b.top, height: b.height }} />
      ))}
      {highlight !== null ? <span className="files-preview__jump" aria-hidden="true" style={{ top: highlight.top, height: highlight.height }} /> : null}
    </>
  );
}
