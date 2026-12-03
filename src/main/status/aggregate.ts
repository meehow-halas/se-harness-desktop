// Aggregation of session statuses for workspace and project nodes (011). Pure: the caller passes the children.
// The same numbers feed the tray and badge (012), so they live in the main process.

import type { SessionStatus } from './adapters';

export interface StatusItem {
  status: SessionStatus;
  // A needs_input from the candidate-window fallback (010 D10): shown as "Maybe needs input".
  possibleWaiting?: boolean;
  // Unread marker (unread.ts). Any status can be unread; only idle gets the extra priority.
  unread: boolean;
}

// Priority, most urgent first (011): needs_input > error > idle (unread) > working > idle > unknown > exited.
// starting ranks with working; unknown ranks between idle and exited.
export function rankOf(item: StatusItem): number {
  if (item.status === 'needs_input') return 7;
  if (item.status === 'error') return 6;
  if (item.status === 'idle' && item.unread) return 5;
  if (item.status === 'working' || item.status === 'starting') return 4;
  if (item.status === 'idle') return 3;
  if (item.status === 'unknown' || item.status === 'off') return 2;
  if (item.status === 'exited') return 1;
  // Every SessionStatus is handled above; a new status must be ranked here (no silent default).
  const unhandled: never = item.status;
  throw new Error(`unranked session status: ${String(unhandled)}`);
}

export interface Aggregate {
  // The top status shown on the node. `maybe_needs_input` when the only needs_input children are possible-waiting.
  top: SessionStatus | 'maybe_needs_input' | null;
  counts: {
    needsInput: number;
    error: number;
    unread: number;
    working: number;
    idle: number;
    unknown: number;
    exited: number;
  };
  // Needs input + error + unread idle (011 attention number).
  attention: number;
  // "1 needs input · 2 working": non-zero segments in priority order. Empty when there are no children.
  summary: string;
}

export function aggregate(children: readonly StatusItem[]): Aggregate {
  const counts = { needsInput: 0, error: 0, unread: 0, working: 0, idle: 0, unknown: 0, exited: 0 };
  let definiteNeedsInput = 0;
  for (const c of children) {
    if (c.unread) counts.unread += 1;
    if (c.status === 'needs_input') {
      counts.needsInput += 1;
      if (!c.possibleWaiting) definiteNeedsInput += 1;
    } else if (c.status === 'error') counts.error += 1;
    else if (c.status === 'working' || c.status === 'starting') counts.working += 1;
    else if (c.status === 'idle' && !c.unread) counts.idle += 1;
    else if (c.status === 'unknown' || c.status === 'off') counts.unknown += 1;
    else if (c.status === 'exited') counts.exited += 1;
  }
  const attention = counts.needsInput + counts.error + children.filter((c) => c.status === 'idle' && c.unread).length;

  let top: Aggregate['top'] = null;
  if (children.length > 0) {
    const best = children.reduce((a, b) => (rankOf(b) > rankOf(a) ? b : a));
    // An unread idle keeps the status idle; the unread dot is a separate marker (011).
    top = best.status === 'needs_input' && definiteNeedsInput === 0 ? 'maybe_needs_input' : best.status;
  }

  const segments: Array<[number, string]> = [
    [counts.needsInput, 'needs input'],
    [counts.error, 'error'],
    [counts.unread, 'unread'],
    [counts.working, 'working'],
    [counts.idle, 'idle'],
    [counts.unknown, 'unknown'],
    [counts.exited, 'exited'],
  ];
  const summary = segments
    .filter(([n]) => n > 0)
    .map(([n, label]) => `${n} ${label}`)
    .join(' · ');

  return { top, counts, attention, summary };
}
