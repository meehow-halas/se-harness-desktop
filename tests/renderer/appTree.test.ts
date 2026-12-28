import { describe, expect, it } from 'vitest';
import { loadArchived, loadTree, needsInputEntries, paletteSessionItems, paletteTarget, sessionDisplayStatus, type ArchivedTreeSession, type TreeData, type TreeSource } from '../../src/renderer/projects/appTree';
import type { ArchiveListGroupDto, ArchiveListSessionDto, ProjectDto, SessionDto, WorkspaceDto } from '../../src/shared/api';

const project = (id: string, name: string) => ({ id, name }) as ProjectDto;
const workspace = (id: string, projectId: string, x: number, y: number) => ({ id, projectId, name: id, x, y }) as WorkspaceDto;
const session = (id: string, workspaceId: string, status = 'running') => ({ id, workspaceId, status, name: id }) as SessionDto;

function source(data: Record<string, WorkspaceDto[]>, sessions: Record<string, SessionDto[]>, waiting: string[], failOn?: string): TreeSource {
  return {
    async listWorkspaces(projectId) {
      if (failOn === `workspaces:${projectId}`) throw new Error('down');
      return data[projectId] ?? [];
    },
    async listSessions(workspaceId) {
      if (failOn === `sessions:${workspaceId}`) throw new Error('down');
      return sessions[workspaceId] ?? [];
    },
    async waitingIds() {
      return new Set(waiting);
    },
  };
}

describe('loadTree (018 palette and next needing input)', () => {
  const projects = [project('p2', 'Second'), project('p1', 'First')];
  const data = {
    p1: [workspace('w-right', 'p1', 400, 0), workspace('w-left', 'p1', 0, 0)],
    p2: [workspace('w-other', 'p2', 0, 0)],
  };
  const sessions = {
    'w-left': [session('a', 'w-left')],
    'w-right': [session('b', 'w-right', 'exited'), session('c', 'w-right')],
    'w-other': [session('d', 'w-other')],
  };

  it('keeps project order, frame order inside a project, and session order inside a workspace', async () => {
    const tree = await loadTree(projects, source(data, sessions, []));
    expect(tree.sessions.map((s) => s.session.id)).toEqual(['d', 'a', 'b', 'c']);
    expect(tree.sessions.map((s) => s.project.id)).toEqual(['p2', 'p1', 'p1', 'p1']);
  });

  it('marks a running session waiting for input, and an exited one never', async () => {
    const tree = await loadTree(projects, source(data, sessions, ['b', 'd']));
    expect(tree.sessions.filter((s) => s.needsInput).map((s) => s.session.id)).toEqual(['d']);
  });

  it('walks needing input in tile order, newest first, and leaves the tree (so the palette) in store order (119)', async () => {
    const at = (id: string, workspaceId: string, day: number) => ({ ...session(id, workspaceId), createdAt: `2026-12-0${day}T00:00:00Z` });
    const tree = await loadTree(
      projects,
      source(data, { 'w-left': [at('old', 'w-left', 1), at('new', 'w-left', 2)], 'w-right': [at('newest', 'w-right', 3)] }, ['old']),
    );
    expect(needsInputEntries(tree)).toEqual([
      { id: 'new', needsInput: false },
      { id: 'old', needsInput: true },
      { id: 'newest', needsInput: false },
    ]);
    expect(tree.sessions.map((s) => s.session.id)).toEqual(['old', 'new', 'newest']);
  });

  it('fails as a whole when one read fails, so the caller can offer Retry', async () => {
    await expect(loadTree(projects, source(data, sessions, [], 'sessions:w-right'))).rejects.toThrow('down');
  });
});

describe('sessionDisplayStatus (022 palette rows)', () => {
  it('a running session shows its last hook status, Unknown before the first one', () => {
    expect(sessionDisplayStatus({ status: 'running' }, 'working', false)).toBe('working');
    expect(sessionDisplayStatus({ status: 'running' }, 'error', true)).toBe('error');
    expect(sessionDisplayStatus({ status: 'running' }, undefined, false)).toBe('unknown');
    expect(sessionDisplayStatus({ status: 'running' }, 'not-a-status', false)).toBe('unknown');
  });

  it('an annotated needs-input status is the "maybe" variant', () => {
    expect(sessionDisplayStatus({ status: 'running' }, 'needs_input', false)).toBe('needs_input');
    expect(sessionDisplayStatus({ status: 'running' }, 'needs_input', true)).toBe('maybe_needs_input');
  });

  it('an ended or lost session is Exited whatever its last hook status', () => {
    expect(sessionDisplayStatus({ status: 'exited' }, 'working', false)).toBe('exited');
    expect(sessionDisplayStatus({ status: 'lost' }, 'needs_input', false)).toBe('exited');
    expect(sessionDisplayStatus({ status: 'killed' }, undefined, false)).toBe('exited');
  });
});

describe('loadArchived (022 palette archived sessions)', () => {
  const archivedRow = (id: string, archived: boolean, status: ArchiveListSessionDto['status'] = 'exited'): ArchiveListSessionDto => ({
    id, name: `name-${id}`, harnessName: 'H', status, exitCode: 0, archived, deletedAt: null, endedAt: null,
  });
  const group = (workspaceId: string, sessions: ArchiveListSessionDto[]): ArchiveListGroupDto => ({
    workspaceId, workspaceName: `ws ${workspaceId}`, workspaceArchived: false, workspaceDeletedAt: null, sessions,
  });
  const lists: Record<string, ArchiveListGroupDto[]> = {
    p1: [group('w1', [archivedRow('s1', true), archivedRow('ended', false)]), group('w2', [archivedRow('s2', true, 'killed')])],
    p2: [group('w3', [archivedRow('s3', true, 'lost')])],
  };

  it('lists only archived sessions, in project order, with their project and workspace', async () => {
    const read: string[] = [];
    const result = await loadArchived([project('p2', 'Second'), project('p1', 'First')], {
      async archiveList(projectId) {
        read.push(projectId);
        return lists[projectId] ?? [];
      },
    });
    expect(result.map((r) => r.session.id)).toEqual(['s3', 's1', 's2']);
    expect(result.map((r) => `${r.project.name} / ${r.workspaceName}`)).toEqual(['Second / ws w3', 'First / ws w1', 'First / ws w2']);
    expect(result[0]?.workspaceId).toBe('w3');
    // Only the given projects are read: archived projects are not passed in, so their sessions never show.
    expect(read.sort()).toEqual(['p1', 'p2']);
  });

  it('fails as a whole when one project cannot be read', async () => {
    await expect(
      loadArchived([project('p1', 'First'), project('p2', 'Second')], {
        async archiveList(projectId) {
          if (projectId === 'p2') throw new Error('archive down');
          return lists[projectId] ?? [];
        },
      }),
    ).rejects.toThrow('archive down');
  });
});

describe('paletteSessionItems (022 palette session rows)', () => {
  const p = project('p1', 'Shop');
  const w = { ...workspace('w1', 'p1', 0, 0), name: 'Backend' };
  const tree: TreeData = {
    projects: [p],
    workspaces: [w],
    sessions: [
      { session: session('s1', 'w1'), workspace: w, project: p, needsInput: true },
      { session: session('s2', 'w1'), workspace: w, project: p, needsInput: false },
      { session: session('s3', 'w1', 'lost'), workspace: w, project: p, needsInput: false },
    ],
  };
  const archived: ArchivedTreeSession[] = [
    {
      session: { id: 'a1', name: 'spike', harnessName: 'H', status: 'killed', exitCode: null, archived: true, deletedAt: null, endedAt: null },
      project: project('p2', 'Lab'),
      workspaceId: 'w9',
      workspaceName: 'Main',
    },
  ];

  it('lists needs input, then all live sessions, then archived ones, with ids the palette runs by', () => {
    const items = paletteSessionItems({ tree, archived, liveStatus: {}, staleIds: {}, unreadIds: [] });
    expect(items.map((i) => `${i.group}|${i.id}`)).toEqual([
      'Needs input|needs:s1',
      'Sessions|session:s1',
      'Sessions|session:s2',
      'Sessions|session:s3',
      'Archived sessions|archived:a1',
    ]);
    expect(items[0]?.context).toBe('Shop / Backend');
    expect(items[4]).toMatchObject({ name: 'spike', context: 'Lab / Main', finalStatus: 'Killed' });
    expect(items[4]?.status).toBeUndefined();
  });

  it('live rows take the hook status, the maybe variant and the unread mark from the given state', () => {
    const items = paletteSessionItems({
      tree,
      archived: [],
      liveStatus: { s1: 'needs_input', s2: 'working', s3: 'working' },
      staleIds: { s1: true },
      unreadIds: ['s2'],
    });
    const byId = new Map(items.map((i) => [i.id, i]));
    expect(byId.get('needs:s1')).toMatchObject({ status: 'maybe_needs_input', unread: false });
    expect(byId.get('session:s2')).toMatchObject({ status: 'working', unread: true });
    // A lost session is shown as ended whatever its last hook status.
    expect(byId.get('session:s3')?.status).toBe('exited');
  });

  it('no tree yet (loading or failed): only the archived rows', () => {
    expect(paletteSessionItems({ tree: null, archived, liveStatus: {}, staleIds: {}, unreadIds: [] }).map((i) => i.id)).toEqual(['archived:a1']);
  });
});

describe('paletteTarget (022 where a palette row leads)', () => {
  const shop = project('p1', 'Shop');
  const lab = project('p2', 'Lab');
  const backend = { ...workspace('w1', 'p1', 0, 0), name: 'Backend' };
  const main = { ...workspace('w2', 'p2', 0, 0), name: 'Main' };
  const tree: TreeData = {
    projects: [shop, lab],
    workspaces: [backend, main],
    sessions: [
      { session: session('s1', 'w1'), workspace: backend, project: shop, needsInput: true },
      { session: session('s2', 'w2'), workspace: main, project: lab, needsInput: false },
    ],
  };
  const archived: ArchivedTreeSession[] = [
    {
      session: { id: 'a1', name: 'spike', harnessName: 'H', status: 'exited', exitCode: 0, archived: true, deletedAt: null, endedAt: null },
      project: lab,
      workspaceId: 'w2',
      workspaceName: 'Main',
    },
  ];

  it('a session of another project opens in its project, with its own frame centred and kept for that session', () => {
    expect(paletteTarget('session:s2', tree, archived)).toEqual({
      kind: 'session',
      session: tree.sessions[1]?.session,
      projectId: 'p2',
      centre: { id: 'w2', keepOnOpen: 's2' },
    });
  });

  it('a Needs input row leads to the same session as its Sessions row', () => {
    expect(paletteTarget('needs:s1', tree, archived)).toEqual(paletteTarget('session:s1', tree, archived));
    expect(paletteTarget('needs:s1', tree, archived)).toMatchObject({ projectId: 'p1', centre: { id: 'w1', keepOnOpen: 's1' } });
  });

  it('a workspace row selects that workspace; an archived row opens its project details on that session', () => {
    expect(paletteTarget('workspace:w2', tree, archived)).toEqual({ kind: 'workspace', workspace: main });
    expect(paletteTarget('archived:a1', tree, archived)).toEqual({ kind: 'archived', projectId: 'p2', sessionId: 'a1' });
  });

  it('gives nothing for a gone row, a tree not loaded, or other rows', () => {
    expect(paletteTarget('session:gone', tree, archived)).toBeNull();
    expect(paletteTarget('session:s1', null, archived)).toBeNull();
    expect(paletteTarget('archived:s1', tree, archived)).toBeNull();
    expect(paletteTarget('project:p1', tree, archived)).toBeNull();
    expect(paletteTarget('action:settings', tree, archived)).toBeNull();
  });
});
