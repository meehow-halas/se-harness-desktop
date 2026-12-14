// Inserts review notes into the harness input through the status gate (058, shared by Changes and Files, 059).
// A blocked insert inserts nothing and returns the warning to show; an allowed one pastes the list and marks it inserted.
import { asInputStatus, buildInsertText, insertGate, type ReviewNote } from '../../shared/reviewNotes';
import { STRINGS } from '../projects/strings';

export type BarWarning = { text: string; tone: 'blocked' | 'warning' } | null;

export function insertNotesThroughGate(
  list: ReviewNote[],
  inputStatus: string | undefined,
  paste: (text: string) => void,
  markInserted: (ids: string[]) => void,
): { inserted: boolean; warning: BarWarning } {
  if (list.length === 0) return { inserted: false, warning: null };
  const gate = insertGate(asInputStatus(inputStatus), { ompInputEmpty: false });
  if (!gate.allowed) {
    const text = gate.reason === 'needs-answer' ? STRINGS.review.needsAnswer : STRINGS.review.notReady;
    return { inserted: false, warning: { text, tone: 'blocked' } };
  }
  paste(buildInsertText(list));
  markInserted(list.map((n) => n.id));
  return { inserted: true, warning: gate.warning === 'maybe-waiting' ? { text: STRINGS.review.maybeWaiting, tone: 'warning' } : null };
}
