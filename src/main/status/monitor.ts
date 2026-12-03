import { harnessStatus, hookHarnessName } from './adapters';
import { type CursorAdapterConfig, CursorCandidateWindow, type CursorPaneVerdict } from './cursorWindow';
import { POSSIBLE_WAITING_ANNOTATION, type SessionStatusStore } from './store';

// The 60 s idle rule (009 Q4/Q5, 010 Q9/Q10): a Claude Code or Cursor session in `working` with no hook event for this
// long, and no change in its pane's window_activity, becomes `idle` with the annotation below. The next hook event clears it.
export const IDLE_RULE_MS = 60_000;
export const STALE_ANNOTATION = 'may be out of date';
// A Cursor session stopped at its workspace trust prompt (010 D7).
export const CURSOR_TRUST_ANNOTATION = 'Cursor is asking to trust this folder';

// Trust dialog check (009/010): patterns checked on the pane after `afterMs` in `starting`.
export interface TrustCheck {
  patterns: readonly RegExp[];
  afterMs: number;
}

export interface MonitorPorts {
  store: SessionStatusStore;
  // The tmux session name of a session id (the app's `seh-<id>`).
  tmuxName(sessionId: string): string;
  paneText(tmuxName: string): Promise<string | null>;
  windowActivity(tmuxName: string): Promise<number | null>;
  // Trust checks by hook harness name (`claude`, `cursor`), from resources/adapters/<harness>.json.
  trust: Readonly<Record<string, TrustCheck>>;
  // Cursor candidate window and pane polling (010), from resources/adapters/cursor.json. Null disables them.
  cursor?: CursorAdapterConfig | null;
  now?: () => number;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
}

interface Tracked {
  // Hook harness name: `claude`, `omp` or `cursor`.
  harness: string;
  trustTimer: unknown | null;
  idleTimer: unknown | null;
  pollTimer: unknown | null;
  window: CursorCandidateWindow | null;
  // True while a candidate-window verdict holds the session at needs_input.
  flagged: boolean;
  // Bumped whenever the status timers are cleared (every status-changing hook event, end). A timer or async read started
  // under an older epoch is stale and does nothing.
  epoch: number;
}

// `off`: Cursor status tracking declined for the session's folder (010 D5).
export interface StartOptions {
  off?: boolean;
}

// Applies harness hook events and the timers to the session status store. Hooks are the source; the timers add the trust
// check (starting), the idle guard (working) and, for Cursor, the pane poll while a candidate window is open.
export class StatusMonitor {
  private readonly tracked = new Map<string, Tracked>();

  constructor(private readonly ports: MonitorPorts) {}

  // The session has been spawned: `starting`, and a trust check once it has been starting for a while.
  started(sessionId: string, harnessName: string, provider: string | null = null, options: StartOptions = {}): void {
    this.cancel(sessionId);
    if (options.off) {
      this.markOff(sessionId, provider);
      return;
    }
    const entry = this.track(sessionId, harnessName, provider);
    this.ports.store.set(sessionId, 'starting');
    const trust = this.ports.trust[entry.harness];
    if (trust) {
      const epoch = entry.epoch;
      entry.trustTimer = this.ports.setTimer(() => void this.checkTrustDialog(sessionId, entry, epoch), trust.afterMs);
    }
  }

  // The app restarted and the session's process is still running (016): hooks are tracked again. The status stays
  // `unknown` until the next hook event; no trust check (the session is past its start).
  resumed(sessionId: string, harnessName: string, provider: string | null = null, options: StartOptions = {}): void {
    this.cancel(sessionId);
    if (options.off) {
      this.markOff(sessionId, provider);
      return;
    }
    this.track(sessionId, harnessName, provider);
    this.ports.store.set(sessionId, 'unknown');
  }

  private markOff(sessionId: string, provider: string | null): void {
    // Cursor status tracking declined for this folder (010 D5): no hooks, no timers, shown as `off`.
    this.ports.store.attach(sessionId, provider);
    this.ports.store.set(sessionId, 'off');
  }

  private track(sessionId: string, harnessName: string, provider: string | null): Tracked {
    const harness = hookHarnessName(harnessName);
    const window = harness === 'cursor' && this.ports.cursor ? new CursorCandidateWindow(this.ports.cursor) : null;
    const entry: Tracked = { harness, trustTimer: null, idleTimer: null, pollTimer: null, window, flagged: false, epoch: 0 };
    this.tracked.set(sessionId, entry);
    this.ports.store.attach(sessionId, provider);
    return entry;
  }

  // A hook event for a session. Unknown or optional-absent events change nothing.
  onHook(sessionId: string, harnessName: string, event: string, payload: unknown): void {
    const entry = this.tracked.get(sessionId);
    if (!entry) return;
    const harness = hookHarnessName(harnessName);
    if (entry.window) this.windowEvent(sessionId, entry, event);
    const status = harnessStatus(harness, event, payload);
    // Any hook event clears the stale annotation, even when it does not change the status.
    const current = this.ports.store.get(sessionId);
    if (status === null) {
      if (current?.annotation && !entry.flagged) this.ports.store.set(sessionId, current.status);
      return;
    }
    this.clearTimers(entry);
    entry.flagged = false;
    this.ports.store.set(sessionId, status);
    if (status === 'working' && (harness === 'claude' || harness === 'cursor')) {
      void this.armIdle(sessionId, entry);
    }
  }

  // The session's process ended: stop its timers. The last status (e.g. `exited`) stays in the store.
  ended(sessionId: string): void {
    this.cancel(sessionId);
  }

  // Candidate window (010): hook events open and close it; while open the pane is polled, and a closed window with a
  // verdict on the screen goes back to `working`.
  private windowEvent(sessionId: string, entry: Tracked, event: string): void {
    const window = entry.window;
    if (!window) return;
    window.onEvent(event, this.now());
    if (window.isOpen()) {
      if (entry.pollTimer === null) this.schedulePoll(sessionId, entry);
      return;
    }
    if (entry.pollTimer !== null) this.ports.clearTimer(entry.pollTimer);
    entry.pollTimer = null;
    if (entry.flagged) {
      entry.flagged = false;
      this.ports.store.set(sessionId, 'working');
    }
  }

  private schedulePoll(sessionId: string, entry: Tracked): void {
    const interval = this.ports.cursor?.paneReadIntervalMs ?? 500;
    entry.pollTimer = this.ports.setTimer(() => void this.pollPane(sessionId, entry), interval);
  }

  private async pollPane(sessionId: string, entry: Tracked): Promise<void> {
    entry.pollTimer = null;
    if (this.tracked.get(sessionId) !== entry || !entry.window?.isOpen()) return;
    const text = await this.ports.paneText(this.ports.tmuxName(sessionId));
    // Re-check after the await: the window may have closed or the session ended meanwhile.
    if (this.tracked.get(sessionId) !== entry || !entry.window?.isOpen()) return;
    if (text !== null) this.applyVerdict(sessionId, entry, entry.window.check(text, this.now()));
    this.schedulePoll(sessionId, entry);
  }

  private applyVerdict(sessionId: string, entry: Tracked, verdict: CursorPaneVerdict): void {
    if (verdict === 'needs_input') {
      entry.flagged = true;
      this.ports.store.set(sessionId, 'needs_input');
    } else if (verdict === 'possible_waiting') {
      entry.flagged = true;
      this.ports.store.set(sessionId, 'needs_input', POSSIBLE_WAITING_ANNOTATION);
    } else if (entry.flagged) {
      entry.flagged = false;
      this.ports.store.set(sessionId, 'working');
    }
  }

  private async checkTrustDialog(sessionId: string, entry: Tracked, epoch: number): Promise<void> {
    if (!this.isCurrent(sessionId, entry, epoch)) return;
    entry.trustTimer = null;
    const trust = this.ports.trust[entry.harness];
    if (!trust || this.ports.store.get(sessionId)?.status !== 'starting') return;
    const text = await this.ports.paneText(this.ports.tmuxName(sessionId));
    // Re-check after the await: the session may have ended, been restarted, or moved on meanwhile.
    if (text === null || !this.isCurrent(sessionId, entry, epoch)) return;
    if (this.ports.store.get(sessionId)?.status !== 'starting') return;
    if (trust.patterns.some((pattern) => pattern.test(text))) {
      const annotation = entry.harness === 'cursor' ? CURSOR_TRUST_ANNOTATION : null;
      this.ports.store.set(sessionId, 'needs_input', annotation);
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
    // Output still changing, tmux unknown, or a candidate window open (the 4 s rule applies there): check again later.
    if (activity === null || previous === null || activity !== previous || entry.window?.isOpen()) {
      entry.idleTimer = this.ports.setTimer(
        () => void this.checkIdle(sessionId, entry, epoch, activity),
        IDLE_RULE_MS,
      );
      return;
    }
    this.ports.store.set(sessionId, 'idle', STALE_ANNOTATION);
  }

  private now(): number {
    return (this.ports.now ?? Date.now)();
  }

  // True while this entry is still the tracked one and no status-changing hook event has cleared its timers since `epoch`.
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
    if (entry.pollTimer !== null) this.ports.clearTimer(entry.pollTimer);
    entry.pollTimer = null;
    this.tracked.delete(sessionId);
  }
}
