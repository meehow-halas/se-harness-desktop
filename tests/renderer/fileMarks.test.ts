import { describe, expect, it } from 'vitest';
import { markGroups } from '../../src/renderer/files/fileMarks';
import { csvRowsRef, fileRef, markdownBlockRef, sourceLinesRef } from '../../src/shared/filesReviewNotes';
import type { ReviewNote } from '../../src/shared/reviewNotes';

const ABS = '/work/harness-folder/docs/spec.md';

function note(id: string, text: string, refs: ReviewNote['refs']): ReviewNote {
  return { id, text, refs };
}

describe('markGroups (059 Files markers)', () => {
  it('notes on one line give one group with all their note numbers, in list order', () => {
    const notes = [
      note('a', 'first', [sourceLinesRef({ path: 'd.txt', absolutePath: ABS, startLine: 9, endLine: 9, text: 'x' })]),
      note('b', 'second', [sourceLinesRef({ path: 'd.txt', absolutePath: ABS, startLine: 4, endLine: 6, text: 'y' })]),
      note('c', 'third', [sourceLinesRef({ path: 'd.txt', absolutePath: ABS, startLine: 4, endLine: 4, text: 'z' })]),
    ];
    const groups = markGroups(notes, ABS, ['lines']);
    expect(groups.map((g) => g.key)).toEqual([4, 9]);
    expect(groups[0].nums).toEqual([2, 3]);
    expect(groups[0].ids).toEqual(['b', 'c']);
    expect(groups[0].ranges).toEqual([{ start: 4, end: 6 }, { start: 4, end: 4 }]);
  });

  it('whole-file, other-file, code-changed and commit references make no marker', () => {
    const changed = sourceLinesRef({ path: 'd.txt', absolutePath: ABS, startLine: 3, endLine: 3, text: 'x' });
    const notes = [
      note('w', 'whole', [fileRef({ path: 'd.txt', absolutePath: ABS })]),
      note('o', 'other', [sourceLinesRef({ path: 'e.txt', absolutePath: '/work/harness-folder/e.txt', startLine: 2, endLine: 2, text: 'x' })]),
      note('c', 'changed', [{ ...changed, codeChanged: true }]),
      // 104: the lines of a commit are not the lines of this file.
      note('h', 'commit', [{ ...changed, compare: { commit: 'a'.repeat(40), short: 'aaaaaaa' } }]),
    ];
    expect(markGroups(notes, ABS, ['lines'])).toEqual([]);
  });

  it('a view takes only its own reference kinds: Markdown blocks are not line markers, and CSV rows are not Markdown', () => {
    const notes = [
      note('m', 'block', [markdownBlockRef({ path: 'd.md', absolutePath: ABS, blocks: [[11, 14]], text: 'p' })]),
      note('r', 'row', [csvRowsRef({ path: 'd.csv', absolutePath: ABS, rows: [{ number: 7, text: 'r' }] })]),
    ];
    expect(markGroups(notes, ABS, ['lines'])).toEqual([]);
    expect(markGroups(notes, ABS, ['markdown']).map((g) => g.key)).toEqual([12]);
    expect(markGroups(notes, ABS, ['csv']).map((g) => g.key)).toEqual([7]);
  });
});
