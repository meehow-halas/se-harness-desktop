// Unread marking (011). A session is unread when its status or output changed while it was not Visible.
// Visible = open in the viewport AND the app window has focus. Clearing happens only when the session becomes Visible.
// Pure: the caller supplies visibility and persistence.

export interface UnreadStore {
  load(): Set<string>;
  save(ids: ReadonlySet<string>): void;
}

export class UnreadTracker {
  private readonly ids: Set<string>;

  constructor(private readonly store: UnreadStore) {
    this.ids = store.load();
  }

  isUnread(sessionId: string): boolean {
    return this.ids.has(sessionId);
  }

  // A status change or new output. Marks the session unless it is Visible right now.
  noteChange(sessionId: string, visible: boolean): boolean {
    if (visible) return false;
    if (this.ids.has(sessionId)) return true;
    this.ids.add(sessionId);
    this.store.save(new Set(this.ids));
    return true;
  }

  // The visibility of a session changed (opened, closed, window focus). Only becoming Visible clears the mark.
  setVisible(sessionId: string, visible: boolean): void {
    if (!visible || !this.ids.has(sessionId)) return;
    this.ids.delete(sessionId);
    this.store.save(new Set(this.ids));
  }

  // Forget a session (archived or deleted; 014 D17). Its mark no longer counts in aggregates.
  forget(sessionId: string): void {
    if (!this.ids.delete(sessionId)) return;
    this.store.save(new Set(this.ids));
  }
}
