// Live announcements for sessions that are not Visible (011 D11, D17). Pure: the caller queues items and flushes them
// at most every 2 s. No sound, focus change or toast.

export interface StatusNotice {
  sessionName: string;
  workspaceName: string;
  status: 'needs_input' | 'error';
}

// One sentence per batch. A single notice names the session and its workspace; a batch counts them.
export function announcementFor(notices: readonly StatusNotice[]): string {
  if (notices.length === 0) return '';
  if (notices.length === 1) {
    const n = notices[0];
    return n.status === 'needs_input'
      ? `${n.sessionName} in ${n.workspaceName} needs input`
      : `${n.sessionName} in ${n.workspaceName} has an error`;
  }
  const allInput = notices.every((n) => n.status === 'needs_input');
  return allInput ? `${notices.length} sessions need input` : `${notices.length} sessions need attention`;
}

export const ANNOUNCE_BATCH_MS = 2000;
