import type { QuitResult } from '../../shared/lifecycle';

// What the app does when it is asked to quit (007). "ask": the Quit dialog must answer first. "quit": quit now.
// Without a window nothing can be asked, so the quit leaves the sessions running (tmux keeps them).
export function quitPlan(live: number, confirmed: boolean, hasWindow: boolean): 'ask' | 'quit' {
  return live > 0 && !confirmed && hasWindow ? 'ask' : 'quit';
}

// "End all sessions": each live session is ended as End session does. The result says how many did not end, and the
// app stays open when any did not (007).
export async function endAllSessions(
  sessionIds: string[],
  end: (id: string) => Promise<unknown>,
): Promise<QuitResult> {
  const failures: string[] = [];
  for (const id of sessionIds) {
    try {
      await end(id);
    } catch (err) {
      failures.push(err instanceof Error ? err.message : String(err));
    }
  }
  if (failures.length === 0) return { ok: true };
  return { ok: false, failed: failures.length, total: sessionIds.length, reason: failures[0] };
}
