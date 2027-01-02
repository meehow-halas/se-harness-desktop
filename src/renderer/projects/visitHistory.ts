// Visit history (135): one list of visited sessions, latest first, for the sidebar marks and the palette.
export const VISITS_KEY = 'sessions.visited';
// Room to fill the palette after the open, waiting, archived and deleted sessions are left out.
export const VISITS_LIMIT = 50;
// A session open this long without a break counts as visited; user input counts at once.
export const VISIT_AFTER_MS = 3000;
export const MARKED = 3;

export interface VisitRef {
  sessionId: string;
  workspaceId: string;
}

// `gone`: archived or deleted (also with its workspace or project). `unknown`: its list is not read, or failed to read.
export type VisitState = 'present' | 'gone' | 'unknown';

export interface VisitMarks {
  sessions: ReadonlyMap<string, number>;
  // The lowest number of the node's sessions, shown by a collapsed row.
  workspaces: ReadonlyMap<string, number>;
  projects: ReadonlyMap<string, number>;
}

// A value of another shape is an empty history.
export function parseVisits(value: unknown): VisitRef[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: VisitRef[] = [];
  for (const entry of value as unknown[]) {
    if (typeof entry !== 'object' || entry === null) return [];
    const { sessionId, workspaceId } = entry as Record<string, unknown>;
    if (typeof sessionId !== 'string' || typeof workspaceId !== 'string') return [];
    if (seen.has(sessionId)) continue;
    seen.add(sessionId);
    out.push({ sessionId, workspaceId });
  }
  return out.slice(0, VISITS_LIMIT);
}

export function visited(history: readonly VisitRef[], ref: VisitRef): VisitRef[] {
  return [ref, ...history.filter((v) => v.sessionId !== ref.sessionId)].slice(0, VISITS_LIMIT);
}

// Numbers 1..MARKED over the history without the open session and the gone ones. An unknown one keeps its number, so the
// others do not renumber, but is not marked anywhere.
export function visitMarks(input: {
  history: readonly VisitRef[];
  openId: string | null;
  stateOf(ref: VisitRef): VisitState;
  projectOf(workspaceId: string): string | undefined;
}): VisitMarks {
  const sessions = new Map<string, number>();
  const workspaces = new Map<string, number>();
  const projects = new Map<string, number>();
  let number = 0;
  for (const ref of input.history) {
    if (number === MARKED) break;
    if (ref.sessionId === input.openId) continue;
    const state = input.stateOf(ref);
    if (state === 'gone') continue;
    number += 1;
    if (state === 'unknown') continue;
    sessions.set(ref.sessionId, number);
    if (!workspaces.has(ref.workspaceId)) workspaces.set(ref.workspaceId, number);
    const project = input.projectOf(ref.workspaceId);
    if (project !== undefined && !projects.has(project)) projects.set(project, number);
  }
  return { sessions, workspaces, projects };
}
