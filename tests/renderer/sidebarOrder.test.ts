import { describe, expect, it } from 'vitest';
import { NO_SIDEBAR_ORDER, inSidebarOrder, movedSidebarIds, sidebarOrderFrom } from '../../src/shared/sidebarOrder';

// 131: the stored sidebar order, checked and applied.
const items = (...ids: string[]): { id: string }[] => ids.map((id) => ({ id }));
const ids = (list: readonly { id: string }[]): string[] => list.map((i) => i.id);

describe('sidebar order', () => {
  it('takes a value of the wrong shape as no order', () => {
    for (const value of [null, undefined, 3, 'a', []]) expect(inSidebarOrder(items('a', 'b'), sidebarOrderFrom(value).projects)).toEqual(items('a', 'b'));
    expect(sidebarOrderFrom({ projects: 'b', workspaces: ['b'] })).toEqual(NO_SIDEBAR_ORDER);
  });

  it('shows each existing item once: unknown and repeated ids ignored, missing ones last in creation order', () => {
    const order = sidebarOrderFrom({ projects: ['c', 'gone', 'c', 7, 'b'], workspaces: { p: ['y', 'y', 'x'] } });
    expect(ids(inSidebarOrder(items('a', 'b', 'c', 'd'), order.projects))).toEqual(['c', 'b', 'a', 'd']);
    expect(order.workspaces.p).toEqual(['y', 'x']);
  });

  it('moves to any gap of the shown list, both ends included', () => {
    expect(movedSidebarIds([], ['a', 'b', 'c'], 'c', 0)).toEqual(['c', 'a', 'b']);
    expect(movedSidebarIds([], ['a', 'b', 'c'], 'a', 3)).toEqual(['b', 'c', 'a']);
  });

  it('changes nothing at the own place or outside the list', () => {
    for (const gap of [1, 2, -1, 4]) expect(movedSidebarIds([], ['a', 'b', 'c'], 'b', gap)).toBeNull();
    expect(movedSidebarIds([], ['a'], 'x', 0)).toBeNull();
    expect(movedSidebarIds([], ['a', 'b', 'c'], 'c', 3)).toBeNull();
  });

  it('keeps the stored place of an item that is not shown', () => {
    // b is archived: stored but not shown. c moves before a.
    const moved = movedSidebarIds(['a', 'b', 'c'], ['a', 'c'], 'c', 0) ?? [];
    expect(moved).toEqual(['c', 'a', 'b']);
    // Restored, it comes back after its stored neighbour.
    expect(ids(inSidebarOrder(items('a', 'b', 'c'), moved))).toEqual(['c', 'a', 'b']);
  });
});
