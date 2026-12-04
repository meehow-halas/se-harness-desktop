import type { SessionHookStatusDto } from '../../shared/api';

// The held statuses as the two maps the projects view keeps (007, 011): status and "may be out of date", by session.
export function statusById(held: readonly SessionHookStatusDto[]): Record<string, string> {
  return Object.fromEntries(held.map((s) => [s.sessionId, s.status]));
}

export function staleById(held: readonly SessionHookStatusDto[]): Record<string, boolean> {
  return Object.fromEntries(held.map((s) => [s.sessionId, s.annotation !== null]));
}
