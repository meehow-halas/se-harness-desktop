import { harnessStatus } from './adapters';
import type { SessionStatusStore } from './store';

// The 60 s idle rule (009 Q4/Q5): a Claude Code session in `working` with no hook event for this long, and no change in
// its pane's window_activity, becomes `idle` with the annotation below. The next hook event clears it.
export const IDLE_RULE_MS = 60_000;
export const STALE_ANNOTATION = 'may be out of date';

export interface MonitorPorts {
  store: SessionStatusStore;
  // The tmux session name of a session id (the app's `seh-<id>`).
  tmuxName(sessionId: string): string;
  paneText(tmuxName: string): Promise<string | null>;
  windowActivity(tmuxName: string): Promise<number | null>;
  // Trust dialog check (009): patterns from resources/adapters/claude-code.json, checked after `trustCheckAfterMs`.
  trustPatterns: readonly RegExp[];
  trustCheckAfterMs: number;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
}

interface Tracked {
  harness: string;
  trustTimer: unknown | null;
  idleTimer: unknown | null;
  // Bumped whenever the timers are cleared (every hook event, end). A timer or async read started under an older epoch
  // is stale and does nothing.
  epoch: number;
}

// Applies harness hook events and the timers to the session status store. Hooks are the source; the timers only add
// the trust-dialog check (starting) and the idle guard (working).
export class StatusMonitor {
  private readonly tracked = new Map<string, Tracked>();

  constructor(private readonly ports: MonitorPorts) {}

  // The session has been spawned: `starting`, and for Claude Code a trust check once it has been starting for a while.
  started(sessionId: string, harness: string, provider: string | null = null): void {
    this.cancel(sessionId);
    const entry: Tracked = { harness, trustTimer: null, idleTimer: null, epoch: 0 };
    this.tracked.set(sessionId, entry);
    this.ports.store.attach(sessionId, provider);
    this.ports.store.set(sessionId, 'starting');
    if (harness === 'claude-code') {
      const epoch = entry.epoch;
      entry.trustTimer = this.ports.setTimer(
        () => void this.checkTrustDialog(sessionId, entry, epoch),
        this.ports.trustCheckAfterMs,
      );
    }
  }

  // A hook event for a session. Unknown or optional-absent events change nothing.
  onHook(sessionId: string, harness: string, event: string, payload: unknown): void {
    const entry = this.tracked.get(sessionId);
    if (!entry) return;
    const status = harnessStatus(harness, event, payload);
    // Any hook event clears the stale annotation, even when it does not change the status.
    const current = this.ports.store.get(sessionId);
    if (status === null) {
      if (current?.annotation) this.ports.store.set(sessionId, current.status);
      return;
    }
    this.clearTimers(entry);
    this.ports.store.set(sessionId, status);
    if (status === 'working' && entry.harness === 'claude-code') void this.armIdle(sessionId, entry);
  }

  // The session's process ended: stop its timers. The last status (e.g. `exited`) stays in the store.
  ended(sessionId: string): void {
    this.cancel(sessionId);
  }

  private async checkTrustDialog(sessionId: string, entry: Tracked, epoch: number): Promise<void> {
    if (!this.isCurrent(sessionId, entry, epoch)) return;
    entry.trustTimer = null;
    if (this.ports.store.get(sessionId)?.status !== 'starting') return;
    const text = await this.ports.paneText(this.ports.tmuxName(sessionId));
    // Re-check after the await: the session may have ended, been restarted, or moved on meanwhile.
    if (text === null || !this.isCurrent(sessionId, entry, epoch)) return;
    if (this.ports.store.get(sessionId)?.status !== 'starting') return;
    if (this.ports.trustPatterns.some((pattern) => pattern.test(text))) {
      this.ports.store.set(sessionId, 'needs_input');
    }
  }

  // Takes the window_activity baseline at the hook event, then checks it after IDLE_RULE_MS.
  private async armIdle(sessionId: string, entry: Tracked): Promise<void> {
    const epoch = entry.epoch;
    const baseline = await this.ports.windowActivity(this.ports.tmuxName(sessionId));
    // A hook event during the read bumped the epoch: this baseline is stale and that event armed its own rule.
    if (!this.isCurrent(sessionId, entry, epoch) || this.ports.store.get(sessionId)?.status !== 'working') return;
    entry.idleTimer = this.ports.setTimer(
      () => void this.checkIdle(sessionId, entry, epoch, baseline),
      IDLE_RULE_MS,
    );
  }

  // `previous` is the window_activity at the last check (or the baseline at the hook event).
  private async checkIdle(sessionId: string, entry: Tracked, epoch: number, previous: number | null): Promise<void> {
    if (!this.isCurrent(sessionId, entry, epoch)) return;
    entry.idleTimer = null;
    if (this.ports.store.get(sessionId)?.status !== 'working') return;
    const activity = await this.ports.windowActivity(this.ports.tmuxName(sessionId));
    if (!this.isCurrent(sessionId, entry, epoch) || this.ports.store.get(sessionId)?.status !== 'working') return;
    // Output still changing, or tmux unknown: keep `working` and check again after another period.
    if (activity === null || previous === null || activity !== previous) {
      entry.idleTimer = this.ports.setTimer(
        () => void this.checkIdle(sessionId, entry, epoch, activity),
        IDLE_RULE_MS,
      );
      return;
    }
    this.ports.store.set(sessionId, 'idle', STALE_ANNOTATION);
  }

  // True while this entry is still the tracked one and no hook event has cleared its timers since `epoch`.
  private isCurrent(sessionId: string, entry: Tracked, epoch: number): boolean {
    return this.tracked.get(sessionId) === entry && entry.epoch === epoch;
  }

  private clearTimers(entry: Tracked): void {
    if (entry.trustTimer !== null) this.ports.clearTimer(entry.trustTimer);
    if (entry.idleTimer !== null) this.ports.clearTimer(entry.idleTimer);
    entry.trustTimer = null;
    entry.idleTimer = null;
    entry.epoch += 1;
  }

  private cancel(sessionId: string): void {
    const entry = this.tracked.get(sessionId);
    if (!entry) return;
    this.clearTimers(entry);
    this.tracked.delete(sessionId);
  }
}
