// Review-note markers in the Files preview (059). Pure: which notes mark which place in the shown file, grouped by the
// place. The preview measures the positions; this module only decides what is marked.
import { isForeignNote, type RefKind, type ReviewNote } from '../../shared/reviewNotes';

export interface MarkRange {
  start: number;
  end: number;
}

// One marker: the place (a line, a Markdown block start, or a CSV row number) and the notes that point there.
export interface MarkGroup {
  key: number;
  // Note numbers as the list shows them (1-based, list order).
  nums: number[];
  ids: string[];
  // The text of the first note in the group (for the accessible name).
  text: string;
  // Every range the group's notes cover (the strip); a note without a range gives its key only.
  ranges: MarkRange[];
}

// The notes that point at `absolutePath` through one of `kinds`, grouped by their first place. A code-changed note has
// no place (its marker is not shown), and a whole-file note has no range.
export function markGroups(notes: ReviewNote[], absolutePath: string, kinds: readonly RefKind[]): MarkGroup[] {
  const byKey = new Map<number, MarkGroup>();
  notes.forEach((note, index) => {
    // A note made in a worktree is not marked on this file: its lines are another worktree's (061).
    if (isForeignNote(note)) return;
    for (const ref of note.refs) {
      if (ref.absolutePath !== absolutePath || ref.codeChanged) continue;
      // The lines of another comparison are not this file's (104).
      if (ref.compare !== undefined) continue;
      if (!kinds.includes(ref.kind ?? 'lines')) continue;
      if (ref.startLine === null || ref.endLine === null) continue;
      const key = ref.startLine;
      const group = byKey.get(key) ?? { key, nums: [], ids: [], text: note.text, ranges: [] };
      if (!group.ids.includes(note.id)) {
        group.ids.push(note.id);
        group.nums.push(index + 1);
      }
      group.ranges.push({ start: ref.startLine, end: ref.endLine });
      byKey.set(key, group);
    }
  });
  return [...byKey.values()].sort((a, b) => a.key - b.key);
}
