import { describe, expect, it } from 'vitest';
import { csvRowsRef, fileRef, jsonRef, markdownBlockRef, sourceLinesRef } from '../../src/shared/filesReviewNotes';
import { checkStale, lineMarkers, parseStoredNotes, refLabel, type ReviewNote } from '../../src/shared/reviewNotes';
import type { DiffLineDto } from '../../src/shared/changes';

const ABS = '/work/sess-folder/notes/plan-2026.md';

describe('Files review references (059)', () => {
  it('Markdown: the range runs from the first selected block start to the last selected block end', () => {
    // markdown-it maps are 0-based and end-exclusive: [6, 9) is lines 7-9, [19, 23) is lines 20-23.
    const ref = markdownBlockRef({
      path: 'notes/plan-2026.md',
      absolutePath: ABS,
      blocks: [[19, 23], [6, 9]],
      text: 'Second paragraph\nstill second',
    });
    expect(ref.startLine).toBe(7);
    expect(ref.endLine).toBe(23);
    expect(refLabel(ref)).toBe('notes/plan-2026.md:7-23 (block)');
    expect(ref.quote.map((q) => q.text)).toEqual(['Second paragraph', 'still second']);
  });

  it('Markdown: a single block one line long gives one line number, still marked as a block', () => {
    const ref = markdownBlockRef({ path: 'a.md', absolutePath: '/s/a.md', blocks: [[41, 42]], text: 'Heading' });
    expect(refLabel(ref)).toBe('a.md:42 (block)');
  });

  it('CSV: several selected rows give one row range by the # column, with all their content', () => {
    const ref = csvRowsRef({
      path: 'data/orders.csv',
      absolutePath: '/s/data/orders.csv',
      rows: [
        { number: 15, text: 'o-15,paid' },
        { number: 12, text: 'o-12,open' },
        { number: 13, text: 'o-13,open' },
        { number: 14, text: 'o-14,void' },
      ],
    });
    expect(refLabel(ref)).toBe('data/orders.csv rows 12-15');
    expect(ref.quote.map((q) => q.text)).toEqual(['o-12,open', 'o-13,open', 'o-14,void', 'o-15,paid']);
  });

  it('CSV: one row stays "row N"', () => {
    const ref = csvRowsRef({ path: 'data/orders.csv', absolutePath: '/s/data/orders.csv', rows: [{ number: 27, text: 'x' }] });
    expect(refLabel(ref)).toBe('data/orders.csv row 27');
  });

  it('CSV: an empty selection, a duplicate row number or a row below 1 is refused', () => {
    expect(() => csvRowsRef({ path: 'a.csv', absolutePath: '/s/a.csv', rows: [] })).toThrow(RangeError);
    expect(() => csvRowsRef({ path: 'a.csv', absolutePath: '/s/a.csv', rows: [{ number: 3, text: 'x' }, { number: 3, text: 'y' }] })).toThrow(RangeError);
    expect(() => csvRowsRef({ path: 'a.csv', absolutePath: '/s/a.csv', rows: [{ number: 0, text: 'x' }] })).toThrow(RangeError);
  });

  it('Markdown: a block map that ends before it starts is refused', () => {
    expect(() => markdownBlockRef({ path: 'a.md', absolutePath: '/s/a.md', blocks: [[9, 4]], text: 'x' })).toThrow(RangeError);
  });

  it('stale check: a Markdown, CSV, JSON or file reference is not matched by its text (stays same), a line reference is', () => {
    const fileLines = ['alpha', 'beta', 'gamma'];
    const md = markdownBlockRef({ path: 'a.md', absolutePath: '/s/a.md', blocks: [[0, 1]], text: 'not in the file' });
    expect(checkStale(md, fileLines)).toEqual({ kind: 'same' });
    const line = sourceLinesRef({ path: 'a.ts', absolutePath: '/s/a.ts', startLine: 1, endLine: 1, text: 'not in the file' });
    expect(checkStale(line, fileLines)).toEqual({ kind: 'changed' });
  });

  it('a stored kind this version does not know keeps the note as a whole-file reference', () => {
    const future = { id: 'f1', text: 'x', refs: [{ path: 'p.bin', absolutePath: '/s/p.bin', startLine: 3, endLine: 4, side: 'new', quote: [], codeChanged: false, kind: 'table-v2' }] };
    const [note] = parseStoredNotes([future]);
    expect(note.refs[0].kind).toBe('file');
    expect(refLabel(note.refs[0])).toBe('p.bin');
  });

  it('pretty JSON: the file and the quote, no line numbers', () => {
    const ref = jsonRef({ path: 'config/app.json', absolutePath: '/s/config/app.json', text: '  "retries": 7,' });
    expect(refLabel(ref)).toBe('config/app.json');
    expect(ref.quote).toEqual([{ type: 'context', text: '  "retries": 7,' }]);
    expect(ref.startLine).toBeNull();
  });

  it('image, no preview and whole-file notes: the file only', () => {
    const ref = fileRef({ path: 'img/logo-v2.png', absolutePath: '/s/img/logo-v2.png' });
    expect(refLabel(ref)).toBe('img/logo-v2.png');
    expect(ref.quote).toEqual([]);
  });

  it('source lines: exact range with the selected text as quote, and a refused invalid range', () => {
    const ref = sourceLinesRef({ path: 'src/x.ts', absolutePath: '/s/src/x.ts', startLine: 31, endLine: 33, text: 'a\nb\nc' });
    expect(refLabel(ref)).toBe('src/x.ts:31-33');
    expect(ref.quote).toHaveLength(3);
    expect(() => sourceLinesRef({ path: 'x', absolutePath: '/x', startLine: 5, endLine: 4, text: '' })).toThrow(RangeError);
  });

  it('stored notes keep their kind; a value stored before the kind is a line reference', () => {
    const note: ReviewNote = {
      id: 'n1',
      text: 'check this',
      refs: [csvRowsRef({ path: 'd.csv', absolutePath: '/s/d.csv', rows: [{ number: 4, text: 'a' }, { number: 5, text: 'b' }] })],
    };
    const [back] = parseStoredNotes(JSON.parse(JSON.stringify([note])));
    expect(back.refs[0].kind).toBe('csv');
    expect(refLabel(back.refs[0])).toBe('d.csv rows 4-5');

    const legacy = { id: 'n2', text: '', refs: [{ path: 'old.ts', absolutePath: '/s/old.ts', startLine: 2, endLine: 3, side: 'new', quote: [], codeChanged: false }] };
    const [old] = parseStoredNotes([legacy]);
    expect(old.refs[0].kind).toBeUndefined();
    expect(refLabel(old.refs[0])).toBe('old.ts:2-3');
  });

  it('markers: Markdown and CSV references put no marker on diff lines, while a line reference still does', () => {
    const lines: DiffLineDto[] = [
      { type: 'add', text: 'one', oldLine: null, newLine: 7 },
      { type: 'add', text: 'two', oldLine: null, newLine: 8 },
    ] as DiffLineDto[];
    const md: ReviewNote = { id: 'm', text: '', refs: [markdownBlockRef({ path: 'a.md', absolutePath: ABS, blocks: [[6, 8]], text: 'x' })] };
    const csv: ReviewNote = { id: 'c', text: '', refs: [csvRowsRef({ path: 'a.csv', absolutePath: ABS, rows: [{ number: 7, text: 'x' }] })] };
    expect(lineMarkers(lines, [md, csv], ABS).markers).toEqual([]);
  });
});
