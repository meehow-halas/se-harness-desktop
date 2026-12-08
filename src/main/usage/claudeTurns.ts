// Claude Code turn records (013 Requirements, decision 1 and the 2 s close rule). A turn opens at UserPromptSubmit with
// the last known snapshot as its baseline, and closes on the first statusline snapshot after Stop or 2 s after Stop,
// whichever comes first. One record per turn. Timers are injected, so the rules are testable without real time.

import { parseStatuslineSnapshot, turnDelta, claudeTurnRecord, type ClaudeRecordContext, type StatuslineSnapshot, type TurnDelta } from './claudeStatusline';
import type { UsageRecord } from './usageStore';

export const CLOSE_AFTER_STOP_MS = 2000;

export interface TurnPorts {
  // The session's context for the record, or null when the session is unknown (nothing is recorded).
  lookup(sessionId: string): Omit<ClaudeRecordContext, 'ts'> | null;
  store: { insert(record: UsageRecord): void };
  now(): Date;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

interface OpenTurn {
  // null: the session had no snapshot before the turn, so the turn counts from zero.
  baseline: StatuslineSnapshot | null;
  timer: unknown | null;
}

export class ClaudeTurnTracker {
  // The last statusline snapshot per session (cumulative counters).
  private readonly latest = new Map<string, StatuslineSnapshot>();
  private readonly open = new Map<string, OpenTurn>();

  constructor(private readonly ports: TurnPorts) {}

  // UserPromptSubmit: a turn opens with the last snapshot as baseline. A session with none starts from zero.
  onPromptSubmit(sessionId: string): void {
    if (this.open.has(sessionId)) return;
    this.open.set(sessionId, { baseline: this.latest.get(sessionId) ?? null, timer: null });
  }

  // The session was resumed (036): Claude's counters start again at zero in the resumed process, so the last snapshot
  // of the earlier run is no baseline. The next turn counts from zero. A turn still open is dropped with its timer.
  forget(sessionId: string): void {
    const turn = this.open.get(sessionId);
    if (turn && turn.timer !== null) this.ports.clearTimer(turn.timer);
    this.open.delete(sessionId);
    this.latest.delete(sessionId);
  }

  // Statusline JSON (each refresh). A snapshot after Stop closes the pending turn at once.
  // The snapshot's session_id is Claude's own id: the route already names the app session, so it is not compared here.
  onStatusline(sessionId: string, payload: unknown): void {
    const snap = parseStatuslineSnapshot(payload);
    if (snap === null) return;
    this.latest.set(sessionId, snap);
    const turn = this.open.get(sessionId);
    if (turn && turn.timer !== null) this.close(sessionId);
  }

  // Stop: the turn stays open for 2 s to catch a late snapshot, then closes on the last one.
  onStop(sessionId: string): void {
    const turn = this.open.get(sessionId);
    if (!turn || turn.timer !== null) return;
    turn.timer = this.ports.setTimer(() => this.close(sessionId), CLOSE_AFTER_STOP_MS);
  }

  private close(sessionId: string): void {
    const turn = this.open.get(sessionId);
    if (!turn) return;
    const last = this.latest.get(sessionId);
    // No snapshot yet (the first turn of a resumed process): the turn stays open, and the next snapshot closes it.
    if (!last) return;
    if (turn.timer !== null) this.ports.clearTimer(turn.timer);
    this.open.delete(sessionId);
    const delta = turn.baseline === null ? deltaFromZero(last) : turnDelta(turn.baseline, last);
    const ctx = this.ports.lookup(sessionId);
    if (!delta || !ctx) return;
    this.ports.store.insert(claudeTurnRecord({ ...ctx, ts: this.ports.now().toISOString() }, delta));
  }
}

// A session whose first turn has no earlier snapshot: its cumulative counters started at zero.
function deltaFromZero(last: StatuslineSnapshot): TurnDelta {
  return { modelId: last.modelId, inputTokens: last.totalInputTokens, outputTokens: last.totalOutputTokens, costUsd: last.costUsd };
}
