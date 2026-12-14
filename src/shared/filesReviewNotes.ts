// Review notes in the Files preview (059): the reference each preview view yields. Pure functions: the renderer reads the
// selection and the view, these build the NoteRef that the shared list (058) stores and inserts.
import type { NoteRef, QuoteLine } from './reviewNotes';

function linesOf(text: string): QuoteLine[] {
  return text.replace(/\r\n?/g, '\n').split('\n').map((line) => ({ type: 'context', text: line }));
}

// Source, raw and plain code: exact 1-based inclusive lines of the file, with the selected text as quote.
export function sourceLinesRef(input: { path: string; absolutePath: string; startLine: number; endLine: number; text: string }): NoteRef {
  if (!Number.isInteger(input.startLine) || !Number.isInteger(input.endLine) || input.startLine < 1 || input.endLine < input.startLine) {
    throw new RangeError(`invalid line range ${input.startLine}-${input.endLine}`);
  }
  return {
    path: input.path,
    absolutePath: input.absolutePath,
    startLine: input.startLine,
    endLine: input.endLine,
    side: 'new',
    quote: linesOf(input.text),
    codeChanged: false,
    kind: 'lines',
  };
}

// Formatted Markdown: the line range of the whole block (markdown-it `token.map`, 0-based, end exclusive) from the first
// selected block's start to the last selected block's end. The quote is the selected text.
export function markdownBlockRef(input: {
  path: string;
  absolutePath: string;
  blocks: ReadonlyArray<readonly [number, number]>;
  text: string;
}): NoteRef {
  if (input.blocks.length === 0) throw new RangeError('no markdown block selected');
  for (const [start, end] of input.blocks) {
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start) {
      throw new RangeError(`invalid block map ${start}-${end}`);
    }
  }
  const starts = input.blocks.map(([start]) => start);
  const ends = input.blocks.map(([, end]) => end);
  const startLine = Math.min(...starts) + 1;
  const endLine = Math.max(...ends);
  return {
    path: input.path,
    absolutePath: input.absolutePath,
    startLine,
    endLine,
    side: 'new',
    quote: linesOf(input.text),
    codeChanged: false,
    kind: 'markdown',
  };
}

// CSV table: the rows by their `#` column. Several selected rows give one reference covering them all (min to max);
// the quote is the content of every selected row, in row order.
export function csvRowsRef(input: {
  path: string;
  absolutePath: string;
  rows: ReadonlyArray<{ number: number; text: string }>;
}): NoteRef {
  if (input.rows.length === 0) throw new RangeError('no csv row selected');
  const numbers = input.rows.map((row) => row.number);
  if (numbers.some((n) => !Number.isInteger(n) || n < 1) || new Set(numbers).size !== numbers.length) {
    throw new RangeError(`invalid csv row numbers ${numbers.join(',')}`);
  }
  const sorted = [...input.rows].sort((a, b) => a.number - b.number);
  return {
    path: input.path,
    absolutePath: input.absolutePath,
    startLine: sorted[0].number,
    endLine: sorted[sorted.length - 1].number,
    side: 'new',
    quote: sorted.map((row) => ({ type: 'context', text: row.text })),
    codeChanged: false,
    kind: 'csv',
  };
}

// Pretty JSON: the file and the selected text, no line numbers.
export function jsonRef(input: { path: string; absolutePath: string; text: string }): NoteRef {
  return {
    path: input.path,
    absolutePath: input.absolutePath,
    startLine: null,
    endLine: null,
    side: 'new',
    quote: linesOf(input.text),
    codeChanged: false,
    kind: 'json',
  };
}

// Image, "No preview", "too large", and a whole-file note: the file only.
export function fileRef(input: { path: string; absolutePath: string }): NoteRef {
  return {
    path: input.path,
    absolutePath: input.absolutePath,
    startLine: null,
    endLine: null,
    side: 'new',
    quote: [],
    codeChanged: false,
    kind: 'file',
  };
}
