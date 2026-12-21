import type { QuitResult } from '../../shared/lifecycle';

export interface QuitSituation {
  live: number;
  // The user has chosen in the Quit dialog.
  confirmed: boolean;
  hasWindow: boolean;
  // The app stays running without a window (staysRunningWithoutWindow), so one can be opened to ask.
  canReopen: boolean;
  // Logout or shutdown: no dialog, behaves as Leave.
  systemQuit: boolean;
}

// Closing the last window does not quit the app on macOS and Linux: sessions and status tracking continue (007).
export function staysRunningWithoutWindow(platform: NodeJS.Platform): boolean {
  return platform === 'darwin' || platform === 'linux';
}

// What the app does when it is asked to quit (007). "ask": the Quit dialog in the window must answer first.
// "reopen-and-ask": a window is opened for it. "quit": quit now; live sessions stay in tmux.
export function quitPlan(s: QuitSituation): 'ask' | 'reopen-and-ask' | 'quit' {
  if (s.live === 0 || s.confirmed || s.systemQuit) return 'quit';
  if (s.hasWindow) return 'ask';
  return s.canReopen ? 'reopen-and-ask' : 'quit';
}

// "End all sessions": each live session is ended as End session does. The result says how many did not end, and the
// app stays open when any did not (007).
export async function endAllSessions(
  sessionIds: string[],
  end: (id: string) => Promise<unknown>,
): Promise<QuitResult> {
  // All at once: a session that is slow to stop does not delay the signals to the others.
  const results = await Promise.allSettled(sessionIds.map((id) => end(id)));
  const failures = results.flatMap((r) =>
    r.status === 'rejected' ? [r.reason instanceof Error ? r.reason.message : String(r.reason)] : [],
  );
  if (failures.length === 0) return { ok: true };
  return { ok: false, failed: failures.length, total: sessionIds.length, reason: failures[0] };
}
