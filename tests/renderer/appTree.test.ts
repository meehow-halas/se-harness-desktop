import { describe, expect, it } from 'vitest';
import { loadTree, type TreeSource } from '../../src/renderer/projects/appTree';
import type { ProjectDto, SessionDto, WorkspaceDto } from '../../src/shared/api';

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

  it('fails as a whole when one read fails, so the caller can offer Retry', async () => {
    await expect(loadTree(projects, source(data, sessions, [], 'sessions:w-right'))).rejects.toThrow('down');
  });
});
