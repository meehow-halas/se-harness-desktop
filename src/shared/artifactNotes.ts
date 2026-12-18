// Review notes on artifacts (077): the references the Artifacts preview yields. Pure functions. A reference is the
// artifact's `artifact:/<path>` string (also its key); the quote is the source text of the range, so the stale check
// (checkStale) matches both views the same way.
import { quoteRef } from './artifacts';
import type { NoteRef, QuoteLine } from './reviewNotes';

export function sourceLinesOf(content: string): string[] {
  return content.replace(/\r\n?/g, '\n').split('\n');
}

function quoteOf(content: string, startLine: number, endLine: number): QuoteLine[] {
  return sourceLinesOf(content)
    .slice(startLine - 1, endLine)
    .map((text) => ({ type: 'context', text }));
}

function checkRange(startLine: number, endLine: number): void {
  if (!Number.isInteger(startLine) || !Number.isInteger(endLine) || startLine < 1 || endLine < startLine) {
    throw new RangeError(`invalid line range ${startLine}-${endLine}`);
  }
}

// Source / Raw: exact lines of the artifact.
export function artifactLinesRef(input: { ref: string; content: string; startLine: number; endLine: number }): NoteRef {
  checkRange(input.startLine, input.endLine);
  return {
    path: quoteRef(input.ref),
    absolutePath: input.ref,
    startLine: input.startLine,
    endLine: input.endLine,
    side: 'new',
    quote: quoteOf(input.content, input.startLine, input.endLine),
    codeChanged: false,
    kind: 'lines',
  };
}

// Formatted Markdown: the whole blocks (markdown-it `token.map`, 0-based, end exclusive), first block's first line to the
// last block's last line (D2).
export function artifactBlockRef(input: { ref: string; content: string; blocks: ReadonlyArray<readonly [number, number]> }): NoteRef {
  if (input.blocks.length === 0) throw new RangeError('no markdown block selected');
  const startLine = Math.min(...input.blocks.map(([start]) => start)) + 1;
  const endLine = Math.max(...input.blocks.map(([, end]) => end));
  checkRange(startLine, endLine);
  return {
    path: quoteRef(input.ref),
    absolutePath: input.ref,
    startLine,
    endLine,
    side: 'new',
    quote: quoteOf(input.content, startLine, endLine),
    codeChanged: false,
    kind: 'markdown',
  };
}

// The whole artifact: no range, no quote.
export function artifactWholeRef(ref: string): NoteRef {
  return { path: quoteRef(ref), absolutePath: ref, startLine: null, endLine: null, side: 'new', quote: [], codeChanged: false, kind: 'file' };
}
