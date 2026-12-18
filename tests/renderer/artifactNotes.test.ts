import { describe, expect, it } from 'vitest';
import { artifactBlockRef, artifactLinesRef, artifactWholeRef } from '../../src/shared/artifactNotes';
import { applyStale, buildInsertText, checkStale, refLabel, type NoteRef, type ReviewNote } from '../../src/shared/reviewNotes';
import { markdownBlockRef } from '../../src/shared/filesReviewNotes';

const REF = 'artifact:/notes/plan.md';
const TEXT = ['# Plan', '', 'first paragraph', 'continues here', '', '- item one', '- item two'].join('\n');
const linesOf = (text: string): string[] => text.split('\n');

describe('artifact review notes (077)', () => {
  it('a block range quotes the source lines and labels as (block)', () => {
    const ref = artifactBlockRef({ ref: REF, content: TEXT, blocks: [[2, 4]] });
    expect([ref.startLine, ref.endLine, ref.kind]).toEqual([3, 4, 'markdown']);
    expect(ref.quote.map((q) => q.text)).toEqual(['first paragraph', 'continues here']);
    expect(refLabel(ref)).toBe(`${REF}:3-4 (block)`);
  });

  it('source lines give exact full lines, whole-artifact has no range', () => {
    const ref = artifactLinesRef({ ref: REF, content: TEXT, startLine: 6, endLine: 7 });
    expect(refLabel(ref)).toBe(`${REF}:6-7`);
    expect(ref.quote.map((q) => q.text)).toEqual(['- item one', '- item two']);
    expect(refLabel(artifactWholeRef(REF))).toBe(REF);
  });

  it('a path with a space is shown quoted, the key stays raw', () => {
    const ref = artifactWholeRef('artifact:/a b.md');
    expect(ref.path).toBe("'artifact:/a b.md'");
    expect(ref.absolutePath).toBe('artifact:/a b.md');
  });

  it.each(['markdown', 'lines'] as const)('%s: same, moved, changed by the quote text', (kind) => {
    const ref: NoteRef = kind === 'markdown' ? artifactBlockRef({ ref: REF, content: TEXT, blocks: [[2, 4]] }) : artifactLinesRef({ ref: REF, content: TEXT, startLine: 3, endLine: 4 });
    expect(checkStale(ref, linesOf(TEXT))).toEqual({ kind: 'same' });
    const moved = ['intro', 'more', ...linesOf(TEXT)];
    expect(checkStale(ref, moved)).toEqual({ kind: 'moved', startLine: 5 });
    expect(applyStale(ref, { kind: 'moved', startLine: 5 })).toMatchObject({ startLine: 5, endLine: 6, codeChanged: false });
    expect(checkStale(ref, linesOf(TEXT.replace('continues', 'goes on')))).toEqual({ kind: 'changed' });
    // Two other places and none at the old one: changed.
    const twice = ['a', 'b', 'c', 'first paragraph', 'continues here', 'x', 'first paragraph', 'continues here'];
    expect(checkStale(ref, twice)).toEqual({ kind: 'changed' });
    expect(checkStale(ref, null)).toEqual({ kind: 'changed' });
  });

  it('a whole-artifact note is never stale', () => {
    expect(checkStale(artifactWholeRef(REF), ['x'])).toEqual({ kind: 'same' });
  });

  it('a Files markdown note is still not matched (059 behaviour unchanged)', () => {
    const ref = markdownBlockRef({ path: 'a.md', absolutePath: '/w/a.md', blocks: [[0, 1]], text: 'old' });
    expect(checkStale(ref, ['new'])).toEqual({ kind: 'same' });
  });

  it('the inserted text names the artifact reference, no disk path, no trailing newline', () => {
    const notes: ReviewNote[] = [{ id: '1', text: 'Tighten this', refs: [artifactBlockRef({ ref: REF, content: TEXT, blocks: [[2, 4]] })] }];
    const text = buildInsertText(notes);
    expect(text).toBe(`1. ${REF}:3-4 (block)\n> first paragraph\n> continues here\nTighten this`);
    expect(text.endsWith('\n')).toBe(false);
    const changed = applyStale(notes[0].refs[0], { kind: 'changed' });
    expect(buildInsertText([{ ...notes[0], refs: [changed] }]).split('\n')[0]).toBe(`1. ${REF}:3-4 (block) (code changed since this comment)`);
  });
});
