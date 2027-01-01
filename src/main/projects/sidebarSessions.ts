import { inSidebarOrder, sidebarOrderFrom } from '../../shared/sidebarOrder';

// Session ids in the sidebar's order of projects and workspaces (109, 131): which session a warning names first.
export function sidebarSessionIds(source: {
  // The stored value of the sidebar order; it may throw.
  storedOrder(): unknown;
  projects(): readonly { id: string }[];
  workspaces(projectId: string): readonly { id: string }[];
  sessions(workspaceId: string): readonly { id: string }[];
}): string[] {
  let stored: unknown = null;
  try {
    stored = source.storedOrder();
  } catch {
    // An order that cannot be read is creation order.
  }
  const order = sidebarOrderFrom(stored);
  return inSidebarOrder(source.projects(), order.projects)
    .flatMap((p) => inSidebarOrder(source.workspaces(p.id), order.workspaces[p.id] ?? []))
    .flatMap((w) => source.sessions(w.id))
    .map((s) => s.id);
}
