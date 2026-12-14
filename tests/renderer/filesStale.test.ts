import { describe, expect, it } from 'vitest';
import { refreshStaleNotes, type SourceState } from '../../src/renderer/files/filesStale';
import { sourceLinesRef } from '../../src/shared/filesReviewNotes';
import type { ReviewNote } from '../../src/shared/reviewNotes';

// 059: the Files stale check (refresh and insertion) uses the 058 rule: a moved line follows its text, a changed or
// missing source marks the note, a file outside the folder is left alone.
const ABS = '/work/harness-folder/notes/plan.txt';

function noteOn(absolutePath: string, start: number, text: string): ReviewNote {
  return {
    id: `n-${start}`,
    text: 'check',
    refs: [sourceLinesRef({ path: 'notes/plan.txt', absolutePath, startLine: start, endLine: start, text })],
  };
}

describe('refreshStaleNotes (059 Files stale check)', () => {
  it('a note whose line is unchanged keeps its object', async () => {
    const list = [noteOn(ABS, 2, 'two')];
    const out = await refreshStaleNotes(list, async (): Promise<SourceState> => ({ kind: 'text', lines: ['one', 'two', 'three'] }));
    expect(out[0]).toBe(list[0]);
  });

  it('a line that moved follows its text to the new line', async () => {
    const list = [noteOn(ABS, 2, 'two')];
    const out = await refreshStaleNotes(list, async () => ({ kind: 'text', lines: ['zero', 'one', 'two', 'three'] }));
    expect(out[0]).not.toBe(list[0]);
    expect(out[0].refs[0].startLine).toBe(3);
    expect(out[0].refs[0].endLine).toBe(3);
  });

  it('a line whose text is gone is marked code changed', async () => {
    const list = [noteOn(ABS, 2, 'two')];
    const out = await refreshStaleNotes(list, async () => ({ kind: 'text', lines: ['x', 'y'] }));
    expect(out[0].refs[0].codeChanged).toBe(true);
  });

  it('a missing source (deleted or moved file) marks every line reference code changed', async () => {
    const list = [noteOn(ABS, 2, 'two')];
    const out = await refreshStaleNotes(list, async () => ({ kind: 'missing' }));
    expect(out[0].refs[0].codeChanged).toBe(true);
  });

  it('a skipped source (outside the folder, not text) leaves the reference alone', async () => {
    const list = [noteOn(ABS, 2, 'two')];
    const out = await refreshStaleNotes(list, async () => ({ kind: 'skip' }));
    expect(out[0]).toBe(list[0]);
  });

  it('each file is loaded once for all its notes', async () => {
    const list = [noteOn(ABS, 2, 'two'), noteOn(ABS, 5, 'five')];
    let loads = 0;
    await refreshStaleNotes(list, async () => {
      loads += 1;
      return { kind: 'text', lines: ['one', 'two', 'three', 'four', 'five'] };
    });
    expect(loads).toBe(1);
  });
});
