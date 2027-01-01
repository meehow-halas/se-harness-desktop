// The user's order of projects and workspaces in the sidebar (131). The store order does not change: this order is
// applied where a list follows the sidebar, in the renderer and in the main process. The canvas never uses it.

export const SIDEBAR_ORDER_KEY = 'sidebar.order';

export interface SidebarOrder {
  projects: readonly string[];
  // Per project id.
  workspaces: Readonly<Record<string, readonly string[]>>;
}

export const NO_SIDEBAR_ORDER: SidebarOrder = Object.freeze({ projects: Object.freeze([]), workspaces: Object.freeze({}) });

function idsFrom(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string'))] : [];
}

// The stored value, checked: a part of the wrong shape is no order, repeated ids count once.
export function sidebarOrderFrom(value: unknown): SidebarOrder {
  if (typeof value !== 'object' || value === null) return NO_SIDEBAR_ORDER;
  const { projects, workspaces } = value as Record<string, unknown>;
  return {
    projects: idsFrom(projects),
    workspaces:
      typeof workspaces === 'object' && workspaces !== null && !Array.isArray(workspaces)
        ? Object.fromEntries(Object.entries(workspaces).map(([id, list]) => [id, idsFrom(list)]))
        : {},
  };
}

// The items in the stored order; unknown ids are ignored, items with no stored place follow in the given order.
export function inSidebarOrder<T extends { id: string }>(items: readonly T[], stored: readonly string[]): T[] {
  const rank = new Map(stored.map((id, index) => [id, index]));
  return [...items].sort((a, b) => (rank.get(a.id) ?? stored.length) - (rank.get(b.id) ?? stored.length));
}

// Moves an item to a gap of the shown ids: 0 is before the first, `shown.length` after the last. In the stored order it
// lands next to its shown neighbour, so ids that are not shown (archived) keep their place. null: nothing moves.
export function movedSidebarIds(stored: readonly string[], shown: readonly string[], moved: string, gap: number): string[] | null {
  const from = shown.indexOf(moved);
  if (from < 0 || gap < 0 || gap > shown.length || gap === from || gap === from + 1) return null;
  const rest = [...new Set([...stored, ...shown])].filter((id) => id !== moved);
  const at = gap < shown.length ? rest.indexOf(shown[gap]) : rest.indexOf(shown[shown.length - 1]) + 1;
  rest.splice(at, 0, moved);
  return rest;
}
