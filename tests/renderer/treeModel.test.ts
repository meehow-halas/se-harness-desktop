import { describe, expect, it } from 'vitest';
import { expandedAfterClick, treeError, treeWorkspaces } from '../../src/renderer/projects/treeModel';
import type { WorkspaceDto } from '../../src/shared/api';

const ws = (id: string): WorkspaceDto => ({ id }) as WorkspaceDto;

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
