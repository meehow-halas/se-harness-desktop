import { describe, expect, it } from 'vitest';
import { buildInsertText, isForeignNote, parseStoredNotes, type ReviewNote } from '../../src/shared/reviewNotes';
import { markGroups } from '../../src/renderer/files/fileMarks';

const ref = { path: 'src/a.ts', absolutePath: '/wt/feature/src/a.ts', startLine: 1, endLine: 1, side: 'new', quote: [], codeChanged: false };

describe('review notes record their worktree (061 Q1)', () => {
  it('the inserted text names the worktree of a note made in a chosen worktree, and not the session folder', () => {
    const made = (worktree: ReviewNote['worktree']): ReviewNote => ({ id: 'x', text: 'why?', refs: [ref], worktree });
    expect(buildInsertText([made('/wt/feature')])).toBe('1. src/a.ts:1\nWorktree: /wt/feature\nwhy?');
    expect(buildInsertText([made(null)])).not.toContain('Worktree:');
    expect(buildInsertText([made(undefined)])).not.toContain('Worktree:');
  });

  it('a stored note keeps the worktree it was made in, and a note from before 061 has none', () => {
    const stored = [
      { id: 'n1', text: 'a', refs: [ref], worktree: '/wt/feature' },
      { id: 'n2', text: 'b', refs: [ref], worktree: null },
      { id: 'n3', text: 'c', refs: [ref] },
    ];
    const [withPath, withRoot, legacy] = parseStoredNotes(stored);
    expect(withPath.worktree).toBe('/wt/feature');
    expect(withRoot.worktree).toBe(null);
    expect(legacy.worktree).toBeUndefined();
  });

  it('a stored worktree that is not a string or null is dropped, the note stays', () => {
    const [note] = parseStoredNotes([{ id: 'n1', text: 'a', refs: [ref], worktree: 42 }]);
    expect(note.worktree).toBeUndefined();
    expect(note.refs).toHaveLength(1);
  });

  it('a note is foreign when it was made in a worktree, whatever worktree is shown; a session-folder note is not', () => {
    const made = (worktree: ReviewNote['worktree']): ReviewNote => ({ id: 'x', text: '', refs: [], worktree });
    expect(isForeignNote(made('/wt/feature'))).toBe(true);
    expect(isForeignNote(made(null))).toBe(false);
    // A note from before 061 was made in the session folder.
    expect(isForeignNote(made(undefined))).toBe(false);
  });
  it('the Files preview marks no line of a note made in a worktree, but marks a session-folder note on the same file', () => {
    const onFile = (worktree: ReviewNote['worktree'], id: string): ReviewNote => ({
      id,
      text: id,
      refs: [{ path: 'src/a.ts', absolutePath: '/s/src/a.ts', startLine: 1, endLine: 2, side: 'new', quote: [], codeChanged: false }],
      worktree,
    });
    const groups = markGroups([onFile('/wt/feature', 'foreign'), onFile(null, 'own')], '/s/src/a.ts', ['lines']);
    expect(groups.map((g) => g.ids)).toEqual([['own']]);
  });
});
