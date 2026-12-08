import { useCallback, useEffect, useRef, useState } from 'react';
import type { SessionDto } from '../../shared/api';

// Resume (036). The main process refuses a second resume of a session that is running, so the renderer only keeps
// one call in flight per session id and never retries a failure on its own: a new attempt needs a new open.
export type ResumeState = { kind: 'idle' } | { kind: 'resuming'; id: string } | { kind: 'failed'; id: string; reason: string };

// Size of a resumed terminal until the view attaches and sends its real size.
const RESUME_COLS = 120;
const RESUME_ROWS = 40;

// The reason a resume failed, as the user reads it: the IPC wrapper that Electron adds to a main-process error is removed.
export function plainResumeReason(message: string): string {
  return message.replace(/^Error invoking remote method '[^']*': (?:Error: )?/, '');
}

// Lost and exited sessions resume when opened (no button). A session the user ended (killed) resumes only by Resume.
export function resumesOnOpen(session: SessionDto): boolean {
  return session.resumable === true && (session.status === 'lost' || session.status === 'exited');
}

export function useSessionResume(
  open: SessionDto | null,
  onResumed: (session: SessionDto) => void,
): { state: ResumeState; start: (id: string) => void } {
  const [state, setState] = useState<ResumeState>({ kind: 'idle' });
  const inFlight = useRef<string | null>(null);
  const autoTried = useRef<string | null>(null);
  const onResumedRef = useRef(onResumed);
  onResumedRef.current = onResumed;

  const start = useCallback((id: string) => {
    if (inFlight.current === id) return;
    inFlight.current = id;
    setState({ kind: 'resuming', id });
    window.seh.sessions.resume(id, RESUME_COLS, RESUME_ROWS).then(
      (resumed) => {
        inFlight.current = null;
        setState({ kind: 'idle' });
        onResumedRef.current(resumed);
      },
      (err: unknown) => {
        inFlight.current = null;
        setState({ kind: 'failed', id, reason: err instanceof Error ? plainResumeReason(err.message) : 'Try again later.' });
      },
    );
  }, []);

  useEffect(() => {
    // Closing the view ends the attempt window: opening it again is a new attempt.
    if (open === null) {
      autoTried.current = null;
      return;
    }
    // autoTried makes a re-run for the same session a no-op, so the object identity in the deps is safe.
    if (resumesOnOpen(open) && autoTried.current !== open.id) {
      autoTried.current = open.id;
      start(open.id);
    }
  }, [open, start]);

  return { state, start };
}
