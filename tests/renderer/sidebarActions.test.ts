import { describe, expect, it } from 'vitest';
import { projectMenuItems, workspaceMenuItems } from '../../src/renderer/projects/objectMenus';
import { quickStartFor } from '../../src/renderer/sessions/quickStart';
import { openViewActionsFor, sessionMenuItems } from '../../src/renderer/sessions/sessionMenu';
import { statusDisplay } from '../../src/renderer/status/display';
import { collectNeedsInput, needsInputCount, needsInputLabel, type NeedsInputSource } from '../../src/renderer/status/needsInput';
import type { HarnessProfileDto, ProjectDto, SessionDto, SessionHookStatusDto, StatusSummaryDto, WorkspaceDto } from '../../src/shared/api';

const project = (id: string) => ({ id, name: `Project ${id}` }) as ProjectDto;
const workspace = (id: string, over: Partial<WorkspaceDto> = {}) =>
  ({ id, name: `Space ${id}`, harnessProfileId: 'h2', directoryMissing: false, ...over }) as WorkspaceDto;
const session = (id: string, status: SessionDto['status'] = 'running') => ({ id, name: `Session ${id}`, status }) as SessionDto;
const hook = (sessionId: string, status: string, annotation: string | null = null) =>
  ({ sessionId, status, annotation }) as SessionHookStatusDto;
const counts = (needsInput: number) => ({ counts: { needsInput } }) as StatusSummaryDto['projects'][string];

describe('needs input (017)', () => {
  const summary: StatusSummaryDto = {
    projects: { a: counts(1), b: counts(0), c: counts(2) },
    workspaces: { a1: counts(1), a2: counts(0), c1: counts(1), c2: counts(1) },
    unread: [],
  };
  const projects = ['a', 'b', 'c'].map(project);

  it('counts the sessions of the listed projects and words one and many', () => {
    expect(needsInputCount(summary, projects)).toBe(3);
    expect(needsInputCount(summary, [project('a')])).toBe(1);
    expect(needsInputCount(null, projects)).toBe(0);
    expect(needsInputLabel(1)).toBe('1 needs input');
    expect(needsInputLabel(3)).toBe('3 need input');
  });

  it('lists only running sessions that need input, in tree order even when an earlier read is slower', async () => {
    const read: string[] = [];
    const sessions: Record<string, SessionDto[]> = {
      a1: [session('s1'), session('idle'), session('gone', 'exited')],
      c1: [session('s2')],
      c2: [session('s3')],
    };
    const source: NeedsInputSource = {
      listWorkspaces: async (id) => {
        if (id === 'a') await new Promise((r) => setTimeout(r, 5));
        return id === 'a' ? [workspace('a1'), workspace('a2')] : [workspace('c1'), workspace('c2')];
      },
      listSessions: async (id) => {
        read.push(id);
        return sessions[id] ?? [];
      },
      hookStatuses: async () => [
        hook('s1', 'needs_input'),
        hook('idle', 'idle'),
        hook('gone', 'needs_input'),
        hook('s2', 'needs_input', 'permission prompt suspected'),
        hook('s3', 'needs_input'),
      ],
    };
    const found = await collectNeedsInput(projects, summary, source);
    expect(found.map((e) => e.sessionId)).toEqual(['s1', 's2', 's3']);
    expect(found[0]).toMatchObject({ projectId: 'a', workspaceId: 'a1', place: 'Project a / Space a1', statusText: statusDisplay('needs_input').label });
    expect(found[1].statusText).toBe(statusDisplay('maybe_needs_input').label);
    expect(read.sort()).toEqual(['a1', 'c1', 'c2']);
  });
});

describe('quick start (017)', () => {
  const profiles = [
    { id: 'h1', resolvedPath: '/bin/one' },
    { id: 'h2', resolvedPath: '/bin/two' },
    { id: 'h3', resolvedPath: null },
  ] as HarnessProfileDto[];
  const size = { cols: 91, rows: 33 };

  it('starts at once with the workspace harness, a generated name and the workspace directory', () => {
    expect(quickStartFor(workspace('w'), profiles, size)).toEqual({
      kind: 'start',
      input: { workspaceId: 'w', harnessProfileId: 'h2', directory: null, name: null, cols: 91, rows: 33 },
    });
  });

  it('opens the dialog when it cannot start', () => {
    expect(quickStartFor(workspace('w', { directoryMissing: true }), profiles, size)).toEqual({ kind: 'dialog' });
    expect(quickStartFor(workspace('w', { harnessProfileId: 'h3' }), [profiles[2]], size)).toEqual({ kind: 'dialog' });
    expect(quickStartFor(workspace('w'), [], size)).toEqual({ kind: 'dialog' });
  });
});

describe('object menus (017)', () => {
  it('the open view drops Open, and Search history for a lost session', () => {
    expect(openViewActionsFor('running', 1)).toEqual(['sendNow', 'search', 'shell', 'rename', 'end', 'delete']);
    expect(openViewActionsFor('exited')).toEqual(['search', 'shell', 'rename', 'delete']);
    expect(openViewActionsFor('lost')).toEqual(['shell', 'rename', 'delete']);
  });

  it('every menu ends with the one destructive item after a separator, and each item runs its own action', () => {
    const ran: string[] = [];
    const run = (a: string) => ran.push(a);
    // The session menu's last item is Archive session (048): separated, not destructive-styled; checked in sidebarSessionMenu.
    for (const items of [projectMenuItems(run), workspaceMenuItems(run)]) {
      expect(items.filter((i) => i.danger || i.separatorBefore)).toEqual([items[items.length - 1]]);
      expect(items[items.length - 1]).toMatchObject({ danger: true, separatorBefore: true });
      ran.length = 0;
      items.forEach((i) => i.onSelect());
      expect(ran).toEqual(items.map((i) => i.key));
    }
    expect(workspaceMenuItems(run).map((i) => i.label)).toEqual(['New session…', 'Open shell', 'Browse files', 'Browse artifacts', 'Edit…', 'Position and size…', 'Delete workspace…']);
    expect(projectMenuItems(run).map((i) => i.label)).toEqual(['New workspace', 'Edit…', 'Project details', 'Open shell', 'Browse files', 'Browse artifacts', 'Archive project…', 'Delete project…']);
  });
});
