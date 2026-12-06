import { describe, expect, it } from 'vitest';
import { filterPalette, RECENT_LIMIT, type PaletteItem } from '../../src/renderer/projects/shortcutTargets';
import { sessionStatusView } from '../../src/renderer/status/sessionStatus';

// Empty-query palette (025 B1): the groups, the recent limit, "Show all sessions" and the recency order.
const live = (n: number, recency: number, extra: Partial<PaletteItem> = {}): PaletteItem => ({
  id: `session:s${n}`,
  group: 'Sessions',
  name: `session ${n}`,
  context: 'Shop / Main',
  status: 'working',
  sessionId: `s${n}`,
  recency,
  ...extra,
});

const groupsOf = (items: readonly PaletteItem[], expanded = false) => filterPalette(items, '', expanded).map((s) => s.group);

describe('empty-query palette groups (025)', () => {
  it('orders the groups Needs input, Recent sessions, Workspaces, Projects, Actions', () => {
    const items: PaletteItem[] = [
      { id: 'actions:new', group: 'Actions', name: 'New session', context: '' },
      { id: 'project:p', group: 'Projects', name: 'Shop', context: '' },
      { id: 'workspace:w', group: 'Workspaces', name: 'Main', context: 'Shop' },
      live(1, 1),
      { ...live(2, 2), id: 'needs:s2', group: 'Needs input' },
    ];
    expect(groupsOf(items)).toEqual(['Needs input', 'Recent sessions', 'Workspaces', 'Projects', 'Actions']);
  });

  it('shows at most five live sessions, most recent first, and a Show all row for the rest', () => {
    const items = [1, 2, 3, 4, 5, 6, 7].map((n) => live(n, n * 10));
    const [recent] = filterPalette(items, '');
    expect(recent?.group).toBe('Recent sessions');
    expect(recent?.items.map((i) => i.id)).toEqual([
      'session:s7',
      'session:s6',
      'session:s5',
      'session:s4',
      'session:s3',
      'show-all',
    ]);
    expect(recent?.items.at(-1)).toMatchObject({ name: 'Show all sessions', moreCount: 2 });
    expect(RECENT_LIMIT).toBe(5);
  });

  it('leaves out the Show all row when nothing is left', () => {
    const items = [1, 2].map((n) => live(n, n));
    const [recent] = filterPalette(items, '');
    expect(recent?.items.map((i) => i.id)).toEqual(['session:s2', 'session:s1']);
  });

  it('does not repeat a session that needs input in the recent group', () => {
    const items: PaletteItem[] = [
      { ...live(1, 100), id: 'needs:s1', group: 'Needs input' },
      live(1, 100),
      live(2, 50),
    ];
    const recent = filterPalette(items, '').find((s) => s.group === 'Recent sessions');
    expect(recent?.items.map((i) => i.id)).toEqual(['session:s2']);
  });

  it('a live session with no observed change sorts by its creation time (recency)', () => {
    const items = [live(1, Date.parse('2026-12-01T00:00:00Z')), live(2, Date.parse('2026-12-03T00:00:00Z'))];
    const recent = filterPalette(items, '')[0];
    expect(recent?.items.map((i) => i.id)).toEqual(['session:s2', 'session:s1']);
  });

  it('lists the rest under Sessions when expanded: live by recency, then ended newest first', () => {
    const items: PaletteItem[] = [
      ...[1, 2, 3, 4, 5, 6].map((n) => live(n, n)),
      { ...live(8, 500), id: 'session:s8', endedView: sessionStatusView({ status: 'exited', exitCode: 0 }) },
      { ...live(9, 900), id: 'session:s9', endedView: sessionStatusView({ status: 'killed', exitCode: null }) },
    ];
    const [section] = filterPalette(items, '', true);
    expect(section?.group).toBe('Sessions');
    const ids = section?.items.map((i) => i.id) ?? [];
    expect(ids).toEqual([
      'session:s6',
      'session:s5',
      'session:s4',
      'session:s3',
      'session:s2',
      'session:s1',
      'session:s9',
      'session:s8',
    ]);
  });

  it('keeps Archived sessions out of the empty query', () => {
    const items: PaletteItem[] = [live(1, 1), { id: 'archived:a', group: 'Archived sessions', name: 'old', context: 'Shop', finalStatus: 'Killed' }];
    expect(groupsOf(items)).toEqual(['Recent sessions']);
  });
});
