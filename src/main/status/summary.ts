// Status summary for the window and the tray (011): per-session status from the status store, aggregated per workspace
// and project, plus the unread marks. Visibility is reported by the window (the open session and window focus).

import type { SessionStatus } from './adapters';
import { aggregate, type Aggregate, type StatusItem } from './aggregate';
import { POSSIBLE_WAITING_ANNOTATION, type SessionStatusStore } from './store';
import { UnreadTracker, type UnreadStore } from './unread';

export interface SummarySession {
  id: string;
  // The lifecycle from the session store: a session that is not running is `exited` in aggregates.
  running: boolean;
}

export interface SummaryPorts {
  statuses: Pick<SessionStatusStore, 'get'>;
  unreadStore: UnreadStore;
  projectIds(): string[];
  workspaceIds(projectId: string): string[];
  sessionsOf(workspaceId: string): SummarySession[];
}

export interface SummaryDto {
  workspaces: Record<string, Aggregate>;
  projects: Record<string, Aggregate>;
  unread: string[];
}

export type AttentionState = 'needs_input' | 'maybe_needs_input' | 'error' | 'idle_unread';

export interface AttentionEntry {
  sessionId: string;
  state: AttentionState;
  // When the status was set.
  at: number;
}

// Needs input (also "maybe"), then error, then unread idle (012 tray order).
const ATTENTION_ORDER: Record<AttentionState, number> = { needs_input: 0, maybe_needs_input: 0, error: 1, idle_unread: 2 };

export class StatusSummary {
  private readonly unread: UnreadTracker;
  // The session open in the viewport and whether the app window has focus (011: Visible = both).
  private visibleSessionId: string | null = null;
  private windowFocused = false;

  constructor(private readonly ports: SummaryPorts) {
    this.unread = new UnreadTracker(ports.unreadStore);
  }

  // The window reports which session is open and whether the window has focus.
  setVisibility(sessionId: string | null, windowFocused: boolean): void {
    this.visibleSessionId = sessionId;
    this.windowFocused = windowFocused;
    if (sessionId !== null) this.unread.setVisible(sessionId, this.isVisible(sessionId));
  }

  // A status changed for a session: marks it unread unless it is Visible right now.
  onStatusChanged(sessionId: string): void {
    this.unread.noteChange(sessionId, this.isVisible(sessionId));
  }

  // New output from a session (011): marks it unread unless it is Visible right now.
  onOutput(sessionId: string): void {
    this.unread.noteChange(sessionId, this.isVisible(sessionId));
  }

  // The session is gone for good (014 archive or delete): its mark no longer counts.
  forget(sessionId: string): void {
    this.unread.forget(sessionId);
  }

  snapshot(): SummaryDto {
    const workspaces: Record<string, Aggregate> = {};
    const projects: Record<string, Aggregate> = {};
    for (const projectId of this.ports.projectIds()) {
      const projectItems: StatusItem[] = [];
      for (const workspaceId of this.ports.workspaceIds(projectId)) {
        const items = this.itemsOf(workspaceId);
        workspaces[workspaceId] = aggregate(items);
        projectItems.push(...items);
      }
      projects[projectId] = aggregate(projectItems);
    }
    const unread = this.ports.projectIds().flatMap((p) => this.ports.workspaceIds(p)).flatMap((w) => this.ports.sessionsOf(w).map((s) => s.id).filter((id) => this.unread.isUnread(id)));
    return { workspaces, projects, unread };
  }

  // All sessions of the app as one aggregate and the ones needing attention (012 badge and tray): the numbers of the
  // tree. Within a group the most recent change comes first.
  attention(): { overall: Aggregate; entries: AttentionEntry[] } {
    const items: StatusItem[] = [];
    const entries: AttentionEntry[] = [];
    for (const projectId of this.ports.projectIds()) {
      for (const workspaceId of this.ports.workspaceIds(projectId)) {
        for (const session of this.ports.sessionsOf(workspaceId)) {
          const item = this.itemOf(session);
          items.push(item);
          const state: AttentionState | null =
            item.status === 'needs_input'
              ? item.possibleWaiting
                ? 'maybe_needs_input'
                : 'needs_input'
              : item.status === 'error'
                ? 'error'
                : item.status === 'idle' && item.unread
                  ? 'idle_unread'
                  : null;
          if (state) entries.push({ sessionId: session.id, state, at: this.ports.statuses.get(session.id)?.at ?? 0 });
        }
      }
    }
    entries.sort((a, b) => ATTENTION_ORDER[a.state] - ATTENTION_ORDER[b.state] || b.at - a.at);
    return { overall: aggregate(items), entries };
  }

  private itemsOf(workspaceId: string): StatusItem[] {
    return this.ports.sessionsOf(workspaceId).map((s) => this.itemOf(s));
  }

  private itemOf(session: SummarySession): StatusItem {
    return {
      status: this.statusOf(session),
      unread: this.unread.isUnread(session.id),
      possibleWaiting: this.possibleWaitingOf(session),
    };
  }

  private statusOf(session: SummarySession): SessionStatus {
    if (!session.running) return 'exited';
    return this.ports.statuses.get(session.id)?.status ?? 'unknown';
  }

  // The weaker "Maybe needs input" variant from the Cursor candidate window (010): needs_input with its annotation.
  private possibleWaitingOf(session: SummarySession): boolean {
    return session.running && this.ports.statuses.get(session.id)?.annotation === POSSIBLE_WAITING_ANNOTATION;
  }

  // Open in the viewport and the window focused (011).
  isVisible(sessionId: string): boolean {
    return this.windowFocused && this.visibleSessionId === sessionId;
  }
}
