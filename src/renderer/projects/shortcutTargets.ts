// Pure target logic for the keyboard shortcuts and the command palette (018). No React, no IPC.
import { STRINGS } from './strings';
import { statusDisplay, type DisplayStatus } from '../status/display';
import type { SessionStatusView } from '../status/sessionStatus';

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

// The canvas Terminal / Files chord target (079 R10b): the selected workspace, else the selected project. Unlike
// currentWorkspaceId it never falls back to the project's only workspace: with no workspace selected the user asked
// for the project. `selectedProjectId` is the project the app shows as selected (it may be its first when none is).
export type CanvasShellTarget = { kind: 'workspace'; id: string; projectId: string } | { kind: 'project'; id: string } | null;

export function canvasShellTarget(
  selection: { kind: 'project'; id: string } | { kind: 'workspace'; id: string; projectId: string } | null,
  selectedProjectId: string | null,
): CanvasShellTarget {
  if (selection?.kind === 'workspace') return { kind: 'workspace', id: selection.id, projectId: selection.projectId };
  return selectedProjectId === null ? null : { kind: 'project', id: selectedProjectId };
}

export interface SessionRef {
  id: string;
  workspaceId: string;
}

// Next / previous (030): with a session open, only the sessions of its workspace (`openWorkspaceId`), in `order`
// (tile order), wrapping. A one-session workspace returns that session (a no-op). When the open session is not in
// `order` (lists still loading), first / last of its workspace; none loaded → null. From the canvas (no open session)
// next takes the first and previous the last session of the current workspace, or of the project when that workspace
// has none (018).
export function cycleSessionTarget(input: {
  order: readonly SessionRef[];
  openSessionId: string | null;
  openWorkspaceId: string | null;
  currentWorkspaceId: string | null;
  direction: 1 | -1;
}): SessionRef | null {
  const { order, openSessionId, openWorkspaceId, currentWorkspaceId, direction } = input;
  if (order.length === 0) return null;
  if (openSessionId !== null) {
    if (openWorkspaceId === null) return null;
    const pool = order.filter((s) => s.workspaceId === openWorkspaceId);
    if (pool.length === 0) return null;
    const at = pool.findIndex((s) => s.id === openSessionId);
    if (at < 0) return direction === 1 ? (pool[0] ?? null) : (pool[pool.length - 1] ?? null);
    const n = pool.length;
    return pool[(((at + direction) % n) + n) % n] ?? null;
  }
  const inWorkspace = order.filter((s) => s.workspaceId === currentWorkspaceId);
  const pool = inWorkspace.length > 0 ? inWorkspace : order;
  return direction === 1 ? (pool[0] ?? null) : (pool[pool.length - 1] ?? null);
}

// Archive navigation (049): after the open session is archived, the session directly before it in its workspace's list
// order, else the next one (when it was first); null when the workspace has no other session. `order` is the list the
// workspace shows; sessions of other workspaces are never chosen. The caller passes only live, non-archived sessions.
export function archiveNeighbourTarget(input: { order: readonly SessionRef[]; archivedId: string }): SessionRef | null {
  const archived = input.order.find((s) => s.id === input.archivedId);
  if (!archived) return null;
  const pool = input.order.filter((s) => s.workspaceId === archived.workspaceId);
  const at = pool.findIndex((s) => s.id === input.archivedId);
  const previous = at > 0 ? pool[at - 1] : undefined;
  if (previous) return previous;
  return pool[at + 1] ?? null;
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

export type PaletteGroup =
  | 'Needs input'
  | 'This session'
  | 'Recent sessions'
  | 'Sessions'
  | 'Worktrees'
  | 'Workspaces'
  | 'Projects'
  | 'Actions'
  | 'Tasks'
  | 'Archived sessions';

export interface PaletteItem {
  id: string;
  group: PaletteGroup;
  name: string;
  // project / workspace, muted under the name
  context: string;
  chord?: string;
  // Actions on the open session (095): the empty query lists them under "This session".
  forSession?: boolean;
  // Worktree rows (095): the text the query matches in place of `name`, and the chips, which it never matches.
  matchName?: string;
  chips?: readonly string[];
  // A task row with an open change (107): the tooltip says it too.
  changed?: boolean;
  // Task rows (102): the key, title and tracker key, the only texts the query matches.
  searchFields?: readonly string[];
  // Destructive items show only for a query, last in their group.
  destructive?: boolean;
  // Session rows (022): the 011 status (badge and matched words) and the unread mark ("unread" matches it).
  status?: DisplayStatus;
  unread?: boolean;
  // Archived session rows (022): the final status text, shown as a neutral badge and matched like the status.
  finalStatus?: string;
  // Live session rows that have ended (025): the one status they show (Exited (<code>), Killed or Lost), matched too.
  endedView?: SessionStatusView;
  // Session rows (025): the session id, so a session in Needs input is not repeated in the recent group.
  sessionId?: string;
  // Session rows (025): when the renderer last saw the session change (ms); the createdAt time when it has seen none.
  recency?: number;
  // Session rows (135): the place in the visit history (0 is the latest) and the number shown, as in the sidebar.
  visitRank?: number;
  visit?: number;
  // The "Show all sessions" row (025): how many sessions it lists. Enter expands the list; it is not a target.
  moreCount?: number;
}

export interface PaletteSection {
  group: PaletteGroup;
  items: PaletteItem[];
}

const GROUP_ORDER: readonly PaletteGroup[] = ['Needs input', 'Sessions', 'Worktrees', 'Workspaces', 'Projects', 'Actions'];
// Shown only for a query, below every live result and above the archived sessions, whatever the match score (102).
const TASKS: PaletteGroup = 'Tasks';
// Shown only for a query and always last, below Actions (022): the default palette stays on live work.
const ARCHIVED: PaletteGroup = 'Archived sessions';

// The text a query word may match (022): name, context, the 011 status label, "unread" for unread sessions, and the
// final status of an archived session.
function searchText(item: PaletteItem): string {
  if (item.searchFields !== undefined) return item.searchFields.join(' ').toLowerCase();
  const parts = [item.matchName ?? item.name, item.context];
  if (item.status !== undefined) parts.push(statusDisplay(item.status).label);
  if (item.unread === true) parts.push('unread');
  if (item.finalStatus !== undefined) parts.push(item.finalStatus);
  if (item.endedView !== undefined) parts.push(item.endedView.label);
  return parts.join(' ').toLowerCase();
}

// The accessible name of a session row (022): name, place, status and "unread", so status is never colour only.
// Other rows keep their visible text as their name (undefined).
export function paletteOptionLabel(item: PaletteItem): string | undefined {
  const status = item.endedView?.label ?? (item.status !== undefined ? statusDisplay(item.status).label : item.finalStatus);
  if (status === undefined) return undefined;
  const visit = item.visit === undefined ? null : STRINGS.visits.description(item.visit);
  return [item.name, item.context, status, item.unread === true ? 'unread' : null, visit].filter((p) => p !== null && p !== '').join(', ');
}

function score(item: PaletteItem, tokens: readonly string[]): number {
  const names = (item.searchFields ?? [item.matchName ?? item.name]).map((name) => name.toLowerCase());
  const first = tokens[0] ?? '';
  if (names.some((name) => name.startsWith(first))) return 0;
  // Task keys are hyphenated, so "-" splits their words too (102).
  const separator = item.searchFields !== undefined ? /[\s/-]+/ : /[\s/]+/;
  if (names.some((name) => name.split(separator).some((word) => word.startsWith(first)))) return 1;
  return 2;
}

// Typing: every word must occur in the name, the context or the status words (022); groups with the best match first,
// Archived sessions always last; inside a group name-start, then word-start, then other matches.
// The empty query (025, 095): Needs input, the open session's actions under "This session", then at most RECENT_LIMIT
// live sessions (most recent first) under "Recent sessions" with a "Show all sessions" row for the rest, then Actions.
// Workspaces, Projects and Worktrees need a query. `expanded` replaces that row with the rest under the heading
// "Sessions": live by recency, then ended newest first. Visited sessions come before all of that, in history order (135).
export const RECENT_LIMIT = 5;

function emptyQuerySections(items: readonly PaletteItem[], expanded: boolean): PaletteSection[] {
  const visible = items.filter((i) => !i.destructive && i.group !== ARCHIVED);
  const needs = visible.filter((i) => i.group === 'Needs input');
  const waiting = new Set(needs.map((i) => i.sessionId).filter((id): id is string => id !== undefined));
  const sessions = visible.filter((i) => i.group === 'Sessions' && !(i.sessionId !== undefined && waiting.has(i.sessionId)));
  const byRecency = (a: PaletteItem, b: PaletteItem): number => (b.recency ?? 0) - (a.recency ?? 0);
  const live = sessions.filter((i) => i.endedView === undefined).sort(byRecency);
  const ended = sessions.filter((i) => i.endedView !== undefined).sort(byRecency);
  const visitedRows = sessions.filter((i) => i.visitRank !== undefined).sort((a, b) => (a.visitRank ?? 0) - (b.visitRank ?? 0));
  const ordered = [...visitedRows, ...[...live, ...ended].filter((i) => i.visitRank === undefined)];
  const recent = ordered.slice(0, RECENT_LIMIT);
  const rest = ordered.slice(RECENT_LIMIT);
  const sections: PaletteSection[] = [];
  if (needs.length > 0) sections.push({ group: 'Needs input', items: [...needs] });
  const actions = visible.filter((i) => i.group === 'Actions');
  const forSession = actions.filter((i) => i.forSession === true);
  if (forSession.length > 0) sections.push({ group: 'This session', items: forSession });
  if (expanded) {
    const all = [...recent, ...rest];
    if (all.length > 0) sections.push({ group: 'Sessions', items: all.map((i) => ({ ...i, group: 'Sessions' as const })) });
  } else {
    const showAll: PaletteItem[] = rest.length > 0 ? [{ id: 'show-all', group: 'Recent sessions', name: 'Show all sessions', context: '', moreCount: rest.length }] : [];
    const row = [...recent, ...showAll];
    if (row.length > 0) sections.push({ group: 'Recent sessions', items: row });
  }
  const general = actions.filter((i) => i.forSession !== true);
  if (general.length > 0) sections.push({ group: 'Actions', items: general });
  return sections;
}

// The row an empty query preselects (095): the first Needs input row, else the first recent session, both skipping the
// open session; else the open session's row, else the first row.
export function preselectedId(sections: readonly PaletteSection[], openSessionId: string | null): string | null {
  const rows = sections.flatMap((s) => s.items);
  const sessionRows = (group: PaletteGroup): PaletteItem[] =>
    sections.filter((s) => s.group === group).flatMap((s) => s.items.filter((i) => i.sessionId !== undefined));
  const pick =
    [...sessionRows('Needs input'), ...sessionRows('Recent sessions'), ...sessionRows('Sessions')].find((i) => i.sessionId !== openSessionId) ??
    rows.find((i) => i.sessionId !== undefined && i.sessionId === openSessionId) ??
    rows[0];
  return pick?.id ?? null;
}

export function filterPalette(items: readonly PaletteItem[], query: string, expanded = false): PaletteSection[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter((t) => t !== '');
  if (tokens.length === 0) return emptyQuerySections(items, expanded);
  const candidates = items;
  const matching = candidates.filter((item) => {
    const haystack = searchText(item);
    return tokens.every((t) => haystack.includes(t));
  });
  const sections: { section: PaletteSection; best: number }[] = [];
  for (const group of [...GROUP_ORDER, TASKS, ARCHIVED]) {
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
  const rank = (group: PaletteGroup): number => (group === ARCHIVED ? 2 : group === TASKS ? 1 : 0);
  if (tokens.length > 0)
    sections.sort(
      (a, b) =>
        rank(a.section.group) - rank(b.section.group) || a.best - b.best || GROUP_ORDER.indexOf(a.section.group) - GROUP_ORDER.indexOf(b.section.group),
    );
  return sections.map((x) => x.section);
}
