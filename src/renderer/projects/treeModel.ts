import type { WorkspaceDto } from '../../shared/api';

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
