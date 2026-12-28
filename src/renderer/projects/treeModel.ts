import type { SessionDto, WorkspaceDto } from '../../shared/api';

// The order of a workspace's sessions in the sidebar, on the canvas and in session navigation (119): newest creation
// first. Equal times keep the store order (stable sort); an unparsable creation time counts as oldest. The store, the
// palette and the archive lists keep their own order.
export function sessionsNewestFirst(sessions: readonly SessionDto[]): SessionDto[] {
  const time = (s: SessionDto): number => {
    const t = Date.parse(s.createdAt);
    return Number.isNaN(t) ? -Infinity : t;
  };
  return [...sessions].sort((a, b) => {
    const ta = time(a);
    const tb = time(b);
    return tb < ta ? -1 : tb > ta ? 1 : 0;
  });
}

// Every open project lists its workspaces in the tree, not only the one on the canvas (004).

// The shown project's live list, else the last one read for it; undefined until it was read.
export function treeWorkspaces(
  projectId: string,
  shownFor: string | null,
  shown: readonly WorkspaceDto[],
  read: Readonly<Record<string, readonly WorkspaceDto[]>>,
): readonly WorkspaceDto[] | undefined {
  return projectId === shownFor ? shown : read[projectId];
}

// Why an open node's workspaces could not be read: the shown project's read is the canvas one, the others have their
// own. A failed node says so instead of loading for ever.
export function treeError(
  projectId: string,
  selectedId: string | null,
  selectedError: string | null,
  others: Readonly<Record<string, string>>,
): string | null {
  return projectId === selectedId ? selectedError : (others[projectId] ?? null);
}

// The open nodes after a click on a project row. A click opens a closed node and closes the shown project's node; an
// open node of another project stays open, the click only shows that project. No other node changes.
export function expandedAfterClick(expanded: readonly string[], id: string, shown: boolean): string[] {
  if (!expanded.includes(id)) return [...expanded, id];
  return shown ? expanded.filter((x) => x !== id) : [...expanded];
}

// The expanded workspaces after a click on a workspace's chevron (035 req. 3): only that workspace changes.
export function workspaceToggled(expanded: readonly string[], id: string): string[] {
  return expanded.includes(id) ? expanded.filter((x) => x !== id) : [...expanded, id];
}

// Workspaces whose first session was just added (035 req. 4): the count went from 0 to more than 0 since it was last
// seen. A workspace not seen before (the first read after start) is not expanded: only a change counts.
export function firstSessionAdded(
  previous: Readonly<Record<string, number>>,
  current: Readonly<Record<string, number>>,
): string[] {
  return Object.keys(current).filter((id) => previous[id] === 0 && current[id] > 0);
}
