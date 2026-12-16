// The stale check of review notes on files (059): each line reference is looked up in the file's current lines (058
// rule: moved or changed). Shared by the Files refresh and the Files insertion; the source is loaded by the caller.
import { applyStale, checkStale, type NoteRef, type ReviewNote } from '../../shared/reviewNotes';

// What the check can read of a file: its lines, skipped (outside the folder, not text), or missing (deleted or moved).
export type SourceState = { kind: 'text'; lines: string[] } | { kind: 'skip' } | { kind: 'missing' };

// Returns the list with each changed note replaced by a new object (same identity when nothing changed), so the caller
// stores exactly the notes whose references moved.
export async function refreshStaleNotes(
  list: ReviewNote[],
  load: (absolutePath: string) => Promise<SourceState>,
  // Notes left as they are (a note of another worktree, 061): not checked against this worktree's files.
  skip?: (note: ReviewNote) => boolean,
): Promise<ReviewNote[]> {
  const cache = new Map<string, Promise<SourceState>>();
  const sourceOf = (absolutePath: string): Promise<SourceState> => {
    let hit = cache.get(absolutePath);
    if (hit === undefined) {
      hit = load(absolutePath);
      cache.set(absolutePath, hit);
    }
    return hit;
  };
  const out: ReviewNote[] = [];
  for (const note of list) {
    if (skip?.(note)) {
      out.push(note);
      continue;
    }
    let touched = false;
    const refs: NoteRef[] = [];
    for (const ref of note.refs) {
      if (ref.startLine === null) {
        refs.push(ref);
        continue;
      }
      const source = await sourceOf(ref.absolutePath);
      if (source.kind === 'skip') {
        refs.push(ref);
        continue;
      }
      // A missing source is checked as having no lines: the 058 rule then marks line references changed and leaves the
      // other kinds alone, as checkStale does for them.
      const result = checkStale(ref, source.kind === 'text' ? source.lines : null);
      // An already code-changed reference that stays changed keeps its object (no store write on every load).
      const next =
        result.kind === 'same'
          ? ref.codeChanged
            ? { ...ref, codeChanged: false }
            : ref
          : result.kind === 'changed' && ref.codeChanged
            ? ref
            : applyStale(ref, result);
      if (next !== ref) touched = true;
      refs.push(next);
    }
    out.push(touched ? { ...note, refs } : note);
  }
  return out;
}
