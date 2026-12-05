import type { SessionStatus } from './adapters';

// The weaker needs_input from a candidate window that stayed open without a pattern match (010 D10). Kept here so the
// summary (011) can read it without importing the monitor.
export const POSSIBLE_WAITING_ANNOTATION = 'possible waiting';

export interface StatusChange {
  sessionId: string;
  status: SessionStatus;
  // Milliseconds since the epoch, when the status was set.
  at: number;
  // Shown next to the status (011). `may be out of date` is set by the 60 s idle rule (009 Q4).
  annotation: string | null;
}

// Session statuses in memory, each with its timestamp. Every real change goes to `publish` (the renderer).
// Entries are kept for the app's lifetime (one per session started; ended sessions keep their last status and provider).
export class SessionStatusStore {
  private readonly current = new Map<string, StatusChange>();
  private readonly providers = new Map<string, string | null>();

  constructor(
    private readonly publish: (change: StatusChange) => void,
    private readonly now: () => number = Date.now,
  ) {}

  // The provider a session carries from its 003 profile (omp; 009 Q6). Set at start, read by 013.
  attach(sessionId: string, provider: string | null): void {
    this.providers.set(sessionId, provider);
  }

  providerOf(sessionId: string): string | null {
    return this.providers.get(sessionId) ?? null;
  }

  get(sessionId: string): StatusChange | null {
    return this.current.get(sessionId) ?? null;
  }

  // Every status held now, for a window that mounts after the changes were published (007, 011).
  all(): StatusChange[] {
    return [...this.current.values()];
  }

  // Sets the status. The same status and annotation again is not a change: nothing is stored or published.
  set(sessionId: string, status: SessionStatus, annotation: string | null = null): StatusChange | null {
    const before = this.current.get(sessionId);
    if (before && before.status === status && before.annotation === annotation) return null;
    const change: StatusChange = { sessionId, status, at: this.now(), annotation };
    this.current.set(sessionId, change);
    this.publish(change);
    return change;
  }

}
