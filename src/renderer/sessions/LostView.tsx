import type { SessionDto } from '../../shared/api';
import { sessionStatusView } from '../status/sessionStatus';
import { Preview } from './SessionTile';
import '../styles/sessions.css';
import { Button } from '../ui/Button';

// The last stored screen, shown larger than a tile (006 D15).
const LOST_SCREEN_LINES = 24;

// A lost session (006 D15): its tmux session is gone, so there is no terminal to attach. The last stored screen stays
// readable. The 014 project details list does not exist yet, so only its text is shown.
export function LostView({
  session,
  lastScreen,
  onOpenDetails,
  resuming = false,
}: {
  session: SessionDto;
  lastScreen: string | null;
  onOpenDetails?: () => void;
  // An automatic resume is running (036): the stored screen stays, and the view says so.
  resuming?: boolean;
}) {
  return (
    <div className="lost-view" data-session-id={session.id}>
      {resuming ? (
        <p role="status" aria-busy="true" className="lost-view__message">
          Resuming session…
        </p>
      ) : (
        <p role="status" className="lost-view__message">
          This session ended and has no live terminal.
        </p>
      )}
      {/* The one sentence of the Lost status (025): the same text as its badge tooltip. */}
      <p className="lost-view__reason">{sessionStatusView({ status: 'lost', exitCode: null }).tooltip}</p>
      {lastScreen !== null ? (
        <div className="lost-view__screen">
          <Preview text={lastScreen} lines={LOST_SCREEN_LINES} />
        </div>
      ) : (
        <p className="lost-view__none">No stored screen for this session.</p>
      )}
      <p className="lost-view__history">Its history is in project details.</p>
      {onOpenDetails ? (
        <Button type="button" className="primary" onPress={onOpenDetails}>
          Open project details
        </Button>
      ) : null}
    </div>
  );
}
