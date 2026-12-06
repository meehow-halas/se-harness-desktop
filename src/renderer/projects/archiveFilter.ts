import type { ArchiveListGroupDto, ArchiveListSessionDto } from '../../shared/api';

// The Archive list of project details (019 revision): groups per workspace, a search and a status filter, and paging
// of long groups. Pure helpers; the view renders their result.

export const ARCHIVE_PAGE_SIZE = 25;

export type ArchiveStatusFilter = 'all' | ArchiveListSessionDto['status'];

export const ARCHIVE_STATUS_FILTERS: readonly ArchiveStatusFilter[] = ['all', 'exited', 'killed', 'lost', 'running'];

// The option text of each filter (025): sentence case. Counts in a sentence (archiveSummaryText) stay lower case.
export const ARCHIVE_STATUS_LABELS: Readonly<Record<ArchiveStatusFilter, string>> = {
  all: 'All statuses',
  running: 'Running',
  exited: 'Exited',
  killed: 'Killed',
  lost: 'Lost',
};

// "12 sessions · 9 exited, 2 killed, 1 lost". Zero counts are left out; an empty group says so.
export function archiveSummaryText(sessions: readonly Pick<ArchiveListSessionDto, 'status'>[]): string {
  if (sessions.length === 0) return 'no sessions';
  const counts = new Map<string, number>();
  for (const s of sessions) counts.set(s.status, (counts.get(s.status) ?? 0) + 1);
  const parts = ARCHIVE_STATUS_FILTERS.filter((f) => f !== 'all' && (counts.get(f) ?? 0) > 0).map((f) => `${counts.get(f)} ${f}`);
  const total = `${sessions.length} ${sessions.length === 1 ? 'session' : 'sessions'}`;
  return parts.length > 0 ? `${total} · ${parts.join(', ')}` : total;
}

// A session matches when the query (case-insensitive) is in its name or harness and the status filter allows it.
export function matchesArchiveFilter(s: ArchiveListSessionDto, query: string, status: ArchiveStatusFilter): boolean {
  if (status !== 'all' && s.status !== status) return false;
  const q = query.trim().toLowerCase();
  if (q === '') return true;
  return s.name.toLowerCase().includes(q) || s.harnessName.toLowerCase().includes(q);
}

export interface ArchiveGroupView {
  group: ArchiveListGroupDto;
  // Sessions that match the filter, newest first.
  matching: ArchiveListSessionDto[];
}

// Groups in their order. With a filter active, a group with no match is dropped; without one, every group stays
// (an archived workspace with no sessions is still shown, with its Restore action).
export function archiveGroupsFor(
  groups: readonly ArchiveListGroupDto[],
  query: string,
  status: ArchiveStatusFilter,
): ArchiveGroupView[] {
  const filtering = query.trim() !== '' || status !== 'all';
  const views = groups.map((group) => ({
    group,
    matching: [...group.sessions]
      .filter((s) => matchesArchiveFilter(s, query, status))
      .sort((a, b) => {
        const ka = a.deletedAt ?? a.endedAt ?? '';
        const kb = b.deletedAt ?? b.endedAt ?? '';
        return ka < kb ? 1 : ka > kb ? -1 : 0;
      }),
  }));
  return filtering ? views.filter((v) => v.matching.length > 0) : views;
}

// The rows shown for a group: the first `shown` matches. `remaining` is what the "Show more" control reveals next.
export function pageOf<T>(items: readonly T[], shown: number): { visible: T[]; remaining: number; next: number } {
  const visible = items.slice(0, shown);
  const remaining = items.length - visible.length;
  return { visible, remaining, next: Math.min(ARCHIVE_PAGE_SIZE, remaining) };
}
