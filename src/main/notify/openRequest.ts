// What the window shows for a clicked notification or tray item (012). Resolved when the window takes it.

import type { OpenRequestDto } from '../../shared/notifications';

export interface OpenLookup {
  session(id: string): { workspaceId: string } | null;
  workspace(id: string): { id: string; projectId: string } | null;
  // The sessions the window lists: archived ones are not among them.
  sessionsOf(workspaceId: string): { id: string }[];
}

export function openRequestFor(sessionId: string | null, lookup: OpenLookup): OpenRequestDto {
  if (sessionId === null) return { kind: 'canvas' };
  const session = lookup.session(sessionId);
  const workspace = session ? lookup.workspace(session.workspaceId) : null;
  if (!workspace || !lookup.sessionsOf(workspace.id).some((s) => s.id === sessionId)) return { kind: 'missing' };
  return { kind: 'session', sessionId, workspaceId: workspace.id, projectId: workspace.projectId };
}
