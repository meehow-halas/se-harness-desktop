import type { ArchiveListGroupDto, ArchiveListSessionDto, ProjectDto, SessionDto, WorkspaceDto } from '../../shared/api';
import { isDisplayStatus, type DisplayStatus } from '../status/display';
import { sessionStatusView } from '../status/sessionStatus';
import type { PaletteItem } from './shortcutTargets';
import { frameOrder } from './shortcutTargets';
import { sessionsNewestFirst } from './treeModel';

// The whole tree for the palette and "next session needing input" (018): every project, its workspaces and sessions in
// tree order, and which sessions wait for input.
export interface TreeSession {
  session: SessionDto;
  workspace: WorkspaceDto;
  project: ProjectDto;
  needsInput: boolean;
}

export interface TreeData {
  projects: ProjectDto[];
  workspaces: WorkspaceDto[];
  sessions: TreeSession[];
}

export interface TreeSource {
  listWorkspaces(projectId: string): Promise<WorkspaceDto[]>;
  listSessions(workspaceId: string): Promise<SessionDto[]>;
  // Hook status per session id; "needs_input" covers the "maybe" variant too (010).
  waitingIds(): Promise<ReadonlySet<string>>;
}

// Reads all projects at once. Any failed read fails the whole load, so the caller can show one error with Retry.
export async function loadTree(projects: readonly ProjectDto[], source: TreeSource): Promise<TreeData> {
  const perProject = await Promise.all(
    projects.map(async (project) => {
      const workspaces = frameOrder(await source.listWorkspaces(project.id));
      const sessions = await Promise.all(workspaces.map((workspace) => source.listSessions(workspace.id).then((list) => ({ workspace, list }))));
      return { project, workspaces, sessions };
    }),
  );
  const waiting = await source.waitingIds();
  const all: TreeSession[] = [];
  const allWorkspaces: WorkspaceDto[] = [];
  for (const entry of perProject) {
    allWorkspaces.push(...entry.workspaces);
    for (const { workspace, list } of entry.sessions) {
      for (const session of list) {
        all.push({ session, workspace, project: entry.project, needsInput: session.status === 'running' && waiting.has(session.id) });
      }
    }
  }
  return { projects: [...projects], workspaces: allWorkspaces, sessions: all };
}

// The sessions "next session needing input" walks (018): workspaces in tree order, the sessions of each in tile order
// (119). The tree itself keeps the store order, which the palette lists.
export function needsInputEntries(tree: TreeData): { id: string; needsInput: boolean }[] {
  return tree.workspaces.flatMap((workspace) => {
    const rows = tree.sessions.filter((s) => s.workspace.id === workspace.id);
    const waiting = new Set(rows.filter((s) => s.needsInput).map((s) => s.session.id));
    return sessionsNewestFirst(rows.map((s) => s.session)).map(({ id }) => ({ id, needsInput: waiting.has(id) }));
  });
}

// The 011 status of a session as its tile shows it (022 palette rows and status matching): a running session takes its
// last hook status ("needs input" with an annotation is the weaker "maybe" variant, 010), Unknown before the first one;
// an ended or lost session is Exited.
export function sessionDisplayStatus(session: Pick<SessionDto, 'status'>, hookStatus: string | undefined, annotated: boolean): DisplayStatus {
  if (session.status !== 'running') return 'exited';
  if (hookStatus === 'needs_input' && annotated) return 'maybe_needs_input';
  return hookStatus !== undefined && isDisplayStatus(hookStatus) ? hookStatus : 'unknown';
}

// The final status of an archived session (022, 025): the one ended status, as its neutral palette badge shows it.
export function archivedStatusLabel(session: Pick<ArchiveListSessionDto, 'status' | 'exitCode'>): string {
  // A running row should not be archived; its end is not known, so it does not claim one.
  if (session.status === 'running') return 'Unknown';
  return sessionStatusView(session).label;
}

// An archived session (014) for the palette (022), with the place it belonged to.
export interface ArchivedTreeSession {
  session: ArchiveListSessionDto;
  project: ProjectDto;
  workspaceId: string;
  workspaceName: string;
}

export interface ArchiveSource {
  archiveList(projectId: string): Promise<ArchiveListGroupDto[]>;
}

// Archived sessions of the given (non-archived) projects, in project order, then the archive list order. Ended sessions
// that are not archived are left out: the tree already lists them. Any failed read fails the whole load (one Retry).
export async function loadArchived(projects: readonly ProjectDto[], source: ArchiveSource): Promise<ArchivedTreeSession[]> {
  const perProject = await Promise.all(projects.map(async (project) => ({ project, groups: await source.archiveList(project.id) })));
  return perProject.flatMap(({ project, groups }) =>
    groups.flatMap((group) =>
      group.sessions
        .filter((session) => session.archived)
        .map((session) => ({ session, project, workspaceId: group.workspaceId, workspaceName: group.workspaceName })),
    ),
  );
}

// The session rows of the palette (022): Needs input, Sessions and Archived sessions, in that order. Live rows carry
// the 011 status as the tile shows it and the unread mark; archived rows carry their final status. Ids are
// "needs:<id>", "session:<id>" and "archived:<id>".
export function paletteSessionItems(input: {
  tree: TreeData | null;
  archived: readonly ArchivedTreeSession[];
  liveStatus: Readonly<Record<string, string>>;
  staleIds: Readonly<Record<string, boolean>>;
  unreadIds: readonly string[];
  // When the renderer last saw each session change (ms); sessions it has not seen fall back to their creation time.
  activityAt?: Readonly<Record<string, number>>;
  // The visit history, latest first, and the numbers the sidebar shows (135).
  visitOrder?: readonly string[];
  visitNumbers?: ReadonlyMap<string, number>;
}): PaletteItem[] {
  const rank = new Map((input.visitOrder ?? []).map((id, at) => [id, at]));
  const unread = new Set(input.unreadIds);
  const sessions = input.tree?.sessions ?? [];
  const row = (s: TreeSession, prefix: 'needs' | 'session', group: 'Needs input' | 'Sessions'): PaletteItem => ({
    id: `${prefix}:${s.session.id}`,
    group,
    name: s.session.name,
    context: `${s.project.name} / ${s.workspace.name}`,
    status: sessionDisplayStatus(s.session, input.liveStatus[s.session.id], input.staleIds[s.session.id] === true),
    // An ended session shows its one ended status (025), the same words as its tile and open bar.
    endedView: s.session.status === 'running' ? undefined : sessionStatusView(s.session),
    unread: unread.has(s.session.id),
    sessionId: s.session.id,
    recency: input.activityAt?.[s.session.id] ?? Date.parse(s.session.createdAt),
    visitRank: rank.get(s.session.id),
    visit: input.visitNumbers?.get(s.session.id),
  });
  const archived = input.archived.map(
    (a): PaletteItem => ({
      id: `archived:${a.session.id}`,
      group: 'Archived sessions',
      name: a.session.name,
      context: `${a.project.name} / ${a.workspaceName}`,
      finalStatus: archivedStatusLabel(a.session),
    }),
  );
  return [...sessions.filter((s) => s.needsInput).map((s) => row(s, 'needs', 'Needs input')), ...sessions.map((s) => row(s, 'session', 'Sessions')), ...archived];
}

// Where a palette session, workspace or archived row leads (022). A session opens with its workspace frame centred
// behind the view (`centre`, kept while that session opens), a workspace is selected and centred, an archived session
// opens project details. Null for other rows or a row whose data is gone.
export type PaletteTarget =
  | { kind: 'session'; session: SessionDto; projectId: string; centre: { id: string; keepOnOpen: string } }
  | { kind: 'workspace'; workspace: WorkspaceDto }
  | { kind: 'archived'; projectId: string; sessionId: string };

export function paletteTarget(itemId: string, tree: TreeData | null, archived: readonly ArchivedTreeSession[]): PaletteTarget | null {
  const sep = itemId.indexOf(':');
  const kind = itemId.slice(0, sep);
  const id = itemId.slice(sep + 1);
  if (kind === 'session' || kind === 'needs') {
    const found = tree?.sessions.find((s) => s.session.id === id);
    return found
      ? { kind: 'session', session: found.session, projectId: found.project.id, centre: { id: found.workspace.id, keepOnOpen: found.session.id } }
      : null;
  }
  if (kind === 'workspace') {
    const workspace = tree?.workspaces.find((w) => w.id === id);
    return workspace ? { kind: 'workspace', workspace } : null;
  }
  if (kind === 'archived') {
    const found = archived.find((a) => a.session.id === id);
    return found ? { kind: 'archived', projectId: found.project.id, sessionId: found.session.id } : null;
  }
  return null;
}
