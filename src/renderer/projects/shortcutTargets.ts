// Pure target logic for the keyboard shortcuts and the command palette (018). No React, no IPC.

export interface FramePos {
  id: string;
  x: number;
  y: number;
}

// Frames in canvas reading order: row by row (top to bottom), left to right inside a row.
export function frameOrder<T extends FramePos>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => (a.y === b.y ? a.x - b.x : a.y - b.y));
}

// The current workspace (018): the open session's; else the one last selected; else the project's only workspace.
export function currentWorkspaceId(input: {
  openWorkspaceId: string | null;
  selectedWorkspaceId: string | null;
  projectWorkspaceIds: readonly string[];
}): string | null {
  const { openWorkspaceId, selectedWorkspaceId, projectWorkspaceIds } = input;
  if (openWorkspaceId !== null) return openWorkspaceId;
  if (selectedWorkspaceId !== null && projectWorkspaceIds.includes(selectedWorkspaceId)) return selectedWorkspaceId;
  return projectWorkspaceIds.length === 1 ? (projectWorkspaceIds[0] ?? null) : null;
}

export interface SessionRef {
  id: string;
  workspaceId: string;
}

// Next / previous (018): all sessions of the current project, frames row by row, tiles in order, wrapping. From the
// canvas (no open session) next takes the first and previous the last session of the current workspace, or of the
// project when that workspace has none.
export function cycleSessionTarget(input: {
  order: readonly SessionRef[];
  openSessionId: string | null;
  currentWorkspaceId: string | null;
  direction: 1 | -1;
}): SessionRef | null {
  const { order, openSessionId, currentWorkspaceId, direction } = input;
  if (order.length === 0) return null;
  const at = openSessionId === null ? -1 : order.findIndex((s) => s.id === openSessionId);
  if (at >= 0) {
    const n = order.length;
    return order[(((at + direction) % n) + n) % n] ?? null;
  }
  const inWorkspace = order.filter((s) => s.workspaceId === currentWorkspaceId);
  const pool = inWorkspace.length > 0 ? inWorkspace : order;
  return direction === 1 ? (pool[0] ?? null) : (pool[pool.length - 1] ?? null);
}

// Jump 1-9 (018): the n-th session of the current workspace, in canvas order. A number with no session is null.
export function jumpTarget<T>(sessionsOfWorkspace: readonly T[], n: number): T | null {
  return sessionsOfWorkspace[n - 1] ?? null;
}

export type NeedsInputResult = { kind: 'open'; sessionId: string } | { kind: 'message'; text: string };

// Next session needing input (018): in tree order, starting after the open session, wrapping. The open session is
// skipped; when it is the only one waiting the message says so.
export function nextNeedsInput(input: {
  entries: readonly { id: string; needsInput: boolean }[];
  openSessionId: string | null;
}): NeedsInputResult {
  const waiting = input.entries.filter((e) => e.needsInput);
  if (waiting.length === 0) return { kind: 'message', text: 'No session needs input' };
  const others = waiting.filter((e) => e.id !== input.openSessionId);
  if (others.length === 0) return { kind: 'message', text: 'No other session needs input' };
  const start = input.entries.findIndex((e) => e.id === input.openSessionId);
  const total = input.entries.length;
  for (let step = 1; step <= total; step++) {
    const entry = input.entries[(start + step + total) % total];
    if (entry && entry.needsInput && entry.id !== input.openSessionId) return { kind: 'open', sessionId: entry.id };
  }
  return { kind: 'message', text: 'No other session needs input' };
}

export type PaletteGroup = 'Needs input' | 'Sessions' | 'Workspaces' | 'Projects' | 'Actions';

export interface PaletteItem {
  id: string;
  group: PaletteGroup;
  name: string;
  // project / workspace, muted under the name
  context: string;
  chord?: string;
  disabled?: boolean;
  // Destructive items show only for a query, last in their group.
  destructive?: boolean;
}

export interface PaletteSection {
  group: PaletteGroup;
  items: PaletteItem[];
}

const GROUP_ORDER: readonly PaletteGroup[] = ['Needs input', 'Sessions', 'Workspaces', 'Projects', 'Actions'];

function score(item: PaletteItem, tokens: readonly string[]): number {
  const name = item.name.toLowerCase();
  const first = tokens[0] ?? '';
  if (name.startsWith(first)) return 0;
  if (name.split(/[\s/]+/).some((word) => word.startsWith(first))) return 1;
  return 2;
}

// Empty query: Needs input, Sessions and non-destructive Actions as given. Typing: every word must occur in the name or
// the context; groups with the best match first; inside a group name-start, then word-start, then other matches.
export function filterPalette(items: readonly PaletteItem[], query: string): PaletteSection[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter((t) => t !== '');
  const candidates = tokens.length === 0 ? items.filter((i) => !i.destructive) : items;
  const matching = candidates.filter((item) => {
    const haystack = `${item.name} ${item.context}`.toLowerCase();
    return tokens.every((t) => haystack.includes(t));
  });
  const sections: { section: PaletteSection; best: number }[] = [];
  for (const group of GROUP_ORDER) {
    const inGroup = matching
      .filter((i) => i.group === group)
      .map((item) => ({ item, s: tokens.length === 0 ? 0 : score(item, tokens) }))
      .sort((a, b) => Number(a.item.destructive === true) - Number(b.item.destructive === true) || a.s - b.s);
    if (inGroup.length === 0) continue;
    sections.push({
      section: { group, items: inGroup.map((x) => x.item) },
      best: Math.min(...inGroup.map((x) => x.s)),
    });
  }
  // Groups: the one with the best match first (Needs input and Sessions keep their place when the query is empty).
  if (tokens.length > 0) sections.sort((a, b) => a.best - b.best || GROUP_ORDER.indexOf(a.section.group) - GROUP_ORDER.indexOf(b.section.group));
  return sections.map((x) => x.section);
}
