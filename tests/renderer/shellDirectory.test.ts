import { describe, expect, it } from 'vitest';
import { hasShellDirectory, shellDirectoryOf, type ShellDirectoryRows } from '../../src/renderer/shells/shellDirectory';
import { workspaceMenuItems } from '../../src/renderer/projects/objectMenus';
import { sessionMenuItems } from '../../src/renderer/sessions/sessionMenu';
import type { ProjectDto, SessionDto, WorkspaceDto } from '../../src/shared/api';

const project = (id: string, directory: string | null): ProjectDto =>
  ({ id, name: id, directory, directoryMissing: false }) as ProjectDto;
const workspace = (id: string, projectId: string, directory: string | null): WorkspaceDto =>
  ({ id, projectId, name: id, directory, directoryMissing: false }) as WorkspaceDto;
const session = (id: string, workspaceId: string, directory: string | null): SessionDto =>
  ({ id, workspaceId, directory, name: id }) as SessionDto;

const rows: ShellDirectoryRows = {
  projects: [project('p1', '/proj'), project('p2', null)],
  workspaces: [workspace('w1', 'p1', '/ws'), workspace('w2', 'p1', null), workspace('w3', 'p2', null)],
  sessions: [session('s1', 'w1', '/own'), session('s2', 'w1', null), session('s3', 'w2', null)],
};

describe('shell directory (029 cwd rule, D5)', () => {
  it('reads a session as its own directory, else its workspace, else its project', () => {
    expect(shellDirectoryOf({ kind: 'session', id: 's1' }, rows)).toBe('/own');
    expect(shellDirectoryOf({ kind: 'session', id: 's2' }, rows)).toBe('/ws');
    expect(shellDirectoryOf({ kind: 'session', id: 's3' }, rows)).toBe('/proj');
  });

  it('reads a workspace as its directory, else its project directory', () => {
    expect(shellDirectoryOf({ kind: 'workspace', id: 'w1' }, rows)).toBe('/ws');
    expect(shellDirectoryOf({ kind: 'workspace', id: 'w2' }, rows)).toBe('/proj');
  });

  it('has no directory when nothing up the chain has one, and an unloaded row is not disabled', () => {
    expect(hasShellDirectory({ kind: 'workspace', id: 'w3' }, rows)).toBe(false);
    expect(hasShellDirectory({ kind: 'project', id: 'p2' }, rows)).toBe(false);
    expect(hasShellDirectory({ kind: 'project', id: 'unknown' }, rows)).toBe(true);
  });

  it('shows the shell entry disabled with the reason when the scope has no directory', () => {
    const items = workspaceMenuItems(() => undefined, true);
    const shell = items.find((i) => i.key === 'shell');
    expect(shell).toMatchObject({ disabled: true, detail: 'No directory set' });
    const enabled = workspaceMenuItems(() => undefined).find((i) => i.key === 'shell');
    expect(enabled).toMatchObject({ disabled: false });
    const tile = sessionMenuItems(['open', 'shell'], () => undefined, {}, true).find((i) => i.key === 'shell');
    expect(tile).toMatchObject({ disabled: true, detail: 'No directory set' });
  });
});
