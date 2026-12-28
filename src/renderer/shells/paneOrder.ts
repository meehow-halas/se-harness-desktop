import type { PaneKind } from './sessionLayout';

// The order of the side pane tabs (118): one order of all kinds for the whole app. Each view shows its own kinds in it.
export const PANE_ORDER_KEY = 'sidePane.tabOrder';

export const DEFAULT_PANE_ORDER: readonly PaneKind[] = ['shell', 'changes', 'files', 'worktrees', 'artifacts', 'tasks'];

// The stored value, checked: unknown and repeated names are ignored, missing kinds follow in their default order.
export function paneOrderFrom(value: unknown): PaneKind[] {
  const names: unknown[] = Array.isArray(value) ? value : [];
  const stored: PaneKind[] = [];
  for (const name of names) {
    const kind = DEFAULT_PANE_ORDER.find((known) => known === name);
    if (kind !== undefined && !stored.includes(kind)) stored.push(kind);
  }
  return [...stored, ...DEFAULT_PANE_ORDER.filter((kind) => !stored.includes(kind))];
}

// The tabs of a view, in the stored order.
export function viewKinds(order: readonly PaneKind[], kinds: readonly PaneKind[]): PaneKind[] {
  return order.filter((kind) => kinds.includes(kind));
}

// Moves a tab to a gap of the visible tabs: 0 is before the first, `visible.length` after the last. In the full order it
// lands directly before the visible tab on its right, or directly after the last visible one. null: nothing moves.
export function movePaneKind(order: readonly PaneKind[], visible: readonly PaneKind[], moved: PaneKind, gap: number): PaneKind[] | null {
  const from = visible.indexOf(moved);
  if (from < 0 || gap < 0 || gap > visible.length || gap === from || gap === from + 1) return null;
  const rest = order.filter((kind) => kind !== moved);
  const at = gap < visible.length ? rest.indexOf(visible[gap]) : rest.indexOf(visible[visible.length - 1]) + 1;
  rest.splice(at, 0, moved);
  return rest;
}
