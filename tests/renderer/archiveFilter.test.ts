import { describe, expect, it } from 'vitest';
import { archiveGroupsFor, archiveSummaryText, matchesArchiveFilter, pageOf, ARCHIVE_PAGE_SIZE } from '../../src/renderer/projects/archiveFilter';
import type { ArchiveListGroupDto, ArchiveListSessionDto } from '../../src/shared/api';

function session(over: Partial<ArchiveListSessionDto>): ArchiveListSessionDto {
  return {
    id: 's',
    name: 'Session',
    harnessName: 'Claude',
    status: 'exited',
    exitCode: 0,
    archived: false,
    deletedAt: null,
    endedAt: '2026-12-01T00:00:00.000Z',
    ...over,
  };
}

function group(id: string, sessions: ArchiveListSessionDto[]): ArchiveListGroupDto {
  return { workspaceId: id, workspaceName: id, workspaceArchived: false, workspaceDeletedAt: null, sessions };
}

describe('archive summary (019 revision)', () => {
  it('counts the sessions per status and leaves zero counts out', () => {
    const sessions = [
      session({ status: 'exited' }),
      session({ status: 'exited' }),
      session({ status: 'killed' }),
      session({ status: 'lost' }),
    ];
    expect(archiveSummaryText(sessions)).toBe('4 sessions · 2 exited, 1 killed, 1 lost');
    expect(archiveSummaryText([session({ status: 'killed' })])).toBe('1 session · 1 killed');
    expect(archiveSummaryText([])).toBe('no sessions');
  });
});

describe('archive filter (019 revision)', () => {
  it('matches the name or the harness, case-insensitively, and the status', () => {
    const s = session({ name: 'Refactor Auth', harnessName: 'Cursor', status: 'killed' });
    expect(matchesArchiveFilter(s, 'auth', 'all')).toBe(true);
    expect(matchesArchiveFilter(s, 'cursor', 'all')).toBe(true);
    expect(matchesArchiveFilter(s, '  ', 'all')).toBe(true);
    expect(matchesArchiveFilter(s, 'claude', 'all')).toBe(false);
    expect(matchesArchiveFilter(s, 'auth', 'exited')).toBe(false);
    expect(matchesArchiveFilter(s, 'auth', 'killed')).toBe(true);
  });

  it('with a filter active, drops groups without a match; without one, keeps every group', () => {
    const groups = [group('a', [session({ name: 'alpha' })]), group('b', [session({ name: 'beta' })]), group('c', [])];
    expect(archiveGroupsFor(groups, '', 'all').map((v) => v.group.workspaceId)).toEqual(['a', 'b', 'c']);
    expect(archiveGroupsFor(groups, 'alp', 'all').map((v) => v.group.workspaceId)).toEqual(['a']);
    expect(archiveGroupsFor(groups, 'alp', 'all')[0].matching.map((s) => s.name)).toEqual(['alpha']);
  });

  it('lists matching sessions newest first', () => {
    const older = session({ name: 'old', endedAt: '2026-12-01T00:00:00.000Z' });
    const newer = session({ name: 'new', endedAt: '2026-12-02T00:00:00.000Z' });
    const [view] = archiveGroupsFor([group('a', [older, newer])], '', 'all');
    expect(view.matching.map((s) => s.name)).toEqual(['new', 'old']);
  });
});

describe('paging of a long group (019 revision)', () => {
  it('shows the first page and says how many more the next click reveals', () => {
    const items = Array.from({ length: 60 }, (_, i) => i);
    expect(pageOf(items, ARCHIVE_PAGE_SIZE)).toEqual({ visible: items.slice(0, 25), remaining: 35, next: 25 });
    expect(pageOf(items, 50)).toEqual({ visible: items.slice(0, 50), remaining: 10, next: 10 });
    expect(pageOf(items, 100).remaining).toBe(0);
  });
});
