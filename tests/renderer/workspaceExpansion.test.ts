import { describe, expect, it } from 'vitest';
import { firstSessionAdded, workspaceToggled } from '../../src/renderer/projects/treeModel';

describe('workspace expansion in the tree (035 req. 4, 5)', () => {
  it('toggles only the named workspace', () => {
    expect(workspaceToggled(['ws-a'], 'ws-b')).toEqual(['ws-a', 'ws-b']);
    expect(workspaceToggled(['ws-a', 'ws-b'], 'ws-a')).toEqual(['ws-b']);
  });

  it('expands a workspace when its first session is added', () => {
    expect(firstSessionAdded({ 'ws-new': 0 }, { 'ws-new': 1 })).toEqual(['ws-new']);
  });

  it('does not expand on a later session, nor on a first read with sessions already present', () => {
    expect(firstSessionAdded({ 'ws-new': 1 }, { 'ws-new': 2 })).toEqual([]);
    expect(firstSessionAdded({}, { 'ws-old': 3 })).toEqual([]);
  });

  it('does not expand when the last session is removed', () => {
    expect(firstSessionAdded({ 'ws-a': 1 }, { 'ws-a': 0 })).toEqual([]);
  });

  it('reports each workspace whose first session was added, and no other', () => {
    const previous = { 'ws-a': 0, 'ws-b': 0, 'ws-c': 2 };
    const current = { 'ws-a': 1, 'ws-b': 0, 'ws-c': 3, 'ws-d': 1 };
    expect(firstSessionAdded(previous, current)).toEqual(['ws-a']);
  });
});
