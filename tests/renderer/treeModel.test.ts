import { describe, expect, it } from 'vitest';
import { expandedAfterClick, sessionsNewestFirst, treeError, treeWorkspaces } from '../../src/renderer/projects/treeModel';
import type { SessionDto, WorkspaceDto } from '../../src/shared/api';

const ws = (id: string): WorkspaceDto => ({ id }) as WorkspaceDto;
const s = (id: string, createdAt: string): SessionDto => ({ id, createdAt }) as SessionDto;

describe('sidebar session order', () => {
  it('lists the newest session first, whatever order the store returned (oldest first)', () => {
    const fromStore = [s('a', '2026-12-01T10:00:00Z'), s('b', '2026-12-05T10:00:00Z'), s('c', '2026-12-09T10:00:00Z')];
    expect(sessionsNewestFirst(fromStore).map((x) => x.id)).toEqual(['c', 'b', 'a']);
  });

  it('puts a session created later at the top, and keeps the input unchanged', () => {
    const list = [s('old', '2026-11-01T00:00:00Z')];
    const after = [...list, s('new', '2026-12-09T08:00:00Z')];
    expect(sessionsNewestFirst(after)[0].id).toBe('new');
    expect(after.map((x) => x.id)).toEqual(['old', 'new']);
  });

  it('keeps the store order for sessions created at the same time', () => {
    const same = '2026-12-09T08:00:00Z';
    expect(sessionsNewestFirst([s('x', same), s('y', same)]).map((x) => x.id)).toEqual(['x', 'y']);
  });
});

describe('project tree', () => {
  it('lists the workspaces of a project that is not the shown one', () => {
    const read = { a: [ws('a1')], b: [ws('old')] };
    expect(treeWorkspaces('a', 'b', [ws('b1')], read)).toEqual([ws('a1')]);
    expect(treeWorkspaces('b', 'b', [ws('b1')], read)).toEqual([ws('b1')]);
    expect(treeWorkspaces('b', null, [], read)).toEqual([ws('old')]);
    expect(treeWorkspaces('c', 'b', [ws('b1')], read)).toBeUndefined();
  });

  it('gives a failed node its own reason, the shown one that of the canvas read', () => {
    const others = { a: 'a failed', b: 'old failure' };
    expect(treeError('a', 'b', null, others)).toBe('a failed');
    expect(treeError('b', 'b', null, others)).toBeNull();
    expect(treeError('b', 'b', 'shown failed', others)).toBe('shown failed');
    expect(treeError('c', 'b', 'shown failed', others)).toBeNull();
    expect(treeError('a', null, null, others)).toBe('a failed');
  });

  it('a click changes only the clicked node, and never closes a project that was not shown', () => {
    expect(expandedAfterClick(['a'], 'b', false)).toEqual(['a', 'b']);
    expect(expandedAfterClick(['a', 'b'], 'a', false)).toEqual(['a', 'b']);
    expect(expandedAfterClick(['a', 'b'], 'a', true)).toEqual(['b']);
    expect(expandedAfterClick(['a'], 'b', true)).toEqual(['a', 'b']);
  });
});
