// The one status a session shows (025 B4): every view (tile, open bar, tree, palette, archive) calls this function and
// shows its result. While the process runs it is the 011 live status (Unknown before the first update). After it ends
// it is one ended status: Exited (<code>), Killed (ended by the user) or Lost. Views never mix lifecycle text with it.

import type { SessionDto } from '../../shared/api';
import { isDisplayStatus, statusDisplay, type DisplayStatus, type StatusDisplay } from './display';

export interface SessionStatusView {
  // One status word, sentence case: the badge text and the accessible name.
  label: string;
  // The short form for narrow slots (011 D8); equal to label for ended statuses.
  short: string;
  icon: StatusDisplay['icon'];
  // One sentence, shown on focus and as the open button's description.
  tooltip: string;
  // The colour class: the 011 display status while running, else the ended status (exited uses the neutral exited colours).
  tone: DisplayStatus | 'killed' | 'lost';
  ended: boolean;
}

// The lifecycle fields a status needs (SessionDto has both).
export type SessionStatusInput = Pick<SessionDto, 'status' | 'exitCode'>;

// The ended label for an exit code: "Exited (7)", or "Exited (?)" when the code is not known.
export function exitedLabel(exitCode: number | null): string {
  return `Exited (${exitCode ?? '?'})`;
}

// The status a session shows. `liveStatus` is the 011 display status of a running session (null or undefined: Unknown).
export function sessionStatusView(session: SessionStatusInput, liveStatus?: string | null): SessionStatusView {
  switch (session.status) {
    case 'running': {
      const live = liveStatus ?? null;
      const key: DisplayStatus = isDisplayStatus(live) ? live : 'unknown';
      const display = statusDisplay(key);
      return { label: display.label, short: display.short, icon: display.icon, tooltip: display.tooltip, tone: display.key, ended: false };
    }
    case 'exited': {
      const label = exitedLabel(session.exitCode);
      const tooltip =
        session.exitCode === null ? 'The process ended. The exit code is not known.' : `The process ended with exit code ${session.exitCode}.`;
      return { label, short: label, icon: 'stop', tooltip, tone: 'exited', ended: true };
    }
    case 'killed':
      return { label: 'Killed', short: 'Killed', icon: 'stop', tooltip: 'This session was ended.', tone: 'killed', ended: true };
    case 'lost':
      return {
        label: 'Lost',
        short: 'Lost',
        icon: 'warning',
        tooltip: "The app could not reattach to this session's process.",
        tone: 'lost',
        ended: true,
      };
  }
}
