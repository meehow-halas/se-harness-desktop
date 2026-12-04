// When a desktop notification is raised (012): once per transition into Needs input, Idle or Error of a session that is
// not Visible, collected for 2 s so that a burst becomes one notification.

import type { NotifiedStatus } from '../../shared/notifications';
import type { SessionStatus } from '../status/adapters';
import { POSSIBLE_WAITING_ANNOTATION, type StatusChange } from '../status/store';
import { burstNotification, notificationFor, type NotificationText, type SessionPlace } from './content';

export const NOTIFY_WINDOW_MS = 2000;
// More transitions than this within one window collapse into one notification.
export const BURST_LIMIT = 3;

export interface Notice extends NotificationText {
  // The session a click opens; null opens the canvas.
  sessionId: string | null;
}

export interface NotifierPorts {
  enabled(status: NotifiedStatus): boolean;
  isVisible(sessionId: string): boolean;
  // A child session of an orchestrator (016): its orchestrator is woken instead of an Idle notification.
  isChild(sessionId: string): boolean;
  // Null when the session is gone.
  describe(sessionId: string): SessionPlace | null;
  deliver(notice: Notice): void;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

interface Pending {
  sessionId: string;
  status: NotifiedStatus;
  reason: string | null;
}

interface Seen {
  status: SessionStatus;
  // The current stay in this status was already considered for a notification.
  considered: boolean;
}

function notified(status: SessionStatus): status is NotifiedStatus {
  return status === 'needs_input' || status === 'idle' || status === 'error';
}

export class Notifier {
  private readonly seen = new Map<string, Seen>();
  private pending: Pending[] = [];
  private timer: unknown | null = null;

  constructor(private readonly ports: NotifierPorts) {}

  onChange(change: StatusChange): void {
    const { sessionId, status, annotation } = change;
    const before = this.seen.get(sessionId);
    // "Maybe needs input" is not notified; becoming a definite Needs input later is.
    const maybe = status === 'needs_input' && annotation === POSSIBLE_WAITING_ANNOTATION;
    if (before?.status === status) {
      if (before.considered || maybe) return;
    } else {
      this.seen.set(sessionId, { status, considered: false });
    }
    if (!notified(status) || maybe) return;
    this.seen.set(sessionId, { status, considered: true });
    // Leaving Unknown after an app restart: an Idle session did not just finish.
    if (status === 'idle' && (before === undefined || before.status === 'unknown')) return;
    if (!this.wanted(sessionId, status)) return;
    // The idle annotation ("may be out of date") is not a reason for the notification.
    this.pending.push({ sessionId, status, reason: status === 'idle' ? null : annotation });
    if (this.timer === null) this.timer = this.ports.setTimer(() => this.flush(), NOTIFY_WINDOW_MS);
  }

  dispose(): void {
    if (this.timer !== null) this.ports.clearTimer(this.timer);
    this.timer = null;
    this.pending = [];
  }

  private wanted(sessionId: string, status: NotifiedStatus): boolean {
    if (this.ports.isVisible(sessionId) || !this.ports.enabled(status)) return false;
    return !(status === 'idle' && this.ports.isChild(sessionId));
  }

  private flush(): void {
    this.timer = null;
    // A session opened while the notice waited is being looked at now.
    const due = this.pending.splice(0).filter((p) => !this.ports.isVisible(p.sessionId) && this.ports.describe(p.sessionId) !== null);
    const sessions = new Set(due.map((p) => p.sessionId)).size;
    if (due.length > BURST_LIMIT && sessions > 1) {
      this.ports.deliver({ ...burstNotification(sessions), sessionId: null });
      return;
    }
    // One session flapping past the limit: only its latest state is worth saying.
    for (const p of due.length > BURST_LIMIT ? due.slice(-1) : due) {
      const place = this.ports.describe(p.sessionId);
      if (place) this.ports.deliver({ ...notificationFor(p.status, place, p.reason), sessionId: p.sessionId });
    }
  }
}
