import { comparisonsKey } from '../../shared/changes';
import { reviewNotesKey } from '../../shared/reviewNotes';
import { sehProjectKey } from '../../shared/sehTasks';
import type { KeyValueStore } from '../db/keyValueStore';
import { forgetContextSnapshot } from '../artifacts/contextTracker';

// Everything ui_state holds for one session: removed when the session is deleted permanently.
export function forgetSessionUiState(uiState: KeyValueStore, sessionId: string): void {
  uiState.delete(reviewNotesKey(sessionId));
  uiState.delete(comparisonsKey(sessionId));
  uiState.delete(sehProjectKey(`session:${sessionId}`));
  forgetContextSnapshot(uiState, sessionId);
}
