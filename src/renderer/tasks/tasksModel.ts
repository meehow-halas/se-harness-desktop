import type { SehDocKind, SehSnapshotDto, SehTaskDto } from '../../shared/sehTasks';
import { STRINGS } from '../projects/strings';

// The Tasks list (099): groups, search and the chips of a row. Pure.

export type TaskRow =
  | { type: 'group'; id: string; group: string; label: string; count: number; open: boolean }
  | { type: 'task'; id: string; group: string | null; task: SehTaskDto };

export const UNMATCHED_GROUP = 'unmatched';
export const ARCHIVED_GROUP = 'archived';

type Snapshot = Extract<SehSnapshotDto, { state: 'ok' }>;

// `done` (the last step) and Archived start collapsed.
function startsOpen(group: string): boolean {
  return group !== 'step:4' && group !== ARCHIVED_GROUP;
}

export function taskGroup(task: SehTaskDto): string {
  if (task.archived) return ARCHIVED_GROUP;
  return task.status.kind === 'group' ? `step:${task.status.group}` : UNMATCHED_GROUP;
}

export function matches(task: SehTaskDto, search: string): boolean {
  const query = search.trim().toLowerCase();
  return query === '' || task.key.toLowerCase().includes(query) || (task.title ?? '').toLowerCase().includes(query);
}

export function rowId(key: string): string {
  return `task:${key}`;
}

// The visible rows. `opened`: the user's open / closed choices; `closedInSearch`: groups closed while searching, where
// every group with a match starts open.
export function taskRows(
  snapshot: Snapshot,
  search: string,
  opened: Record<string, boolean>,
  closedInSearch: Record<string, boolean>,
): TaskRow[] {
  const found = snapshot.tasks.filter((t) => matches(t, search));
  const taskRow = (task: SehTaskDto, group: string | null): TaskRow => ({ type: 'task', id: rowId(task.key), group, task });
  // An unreadable config gives no status strings: one flat list.
  if (snapshot.groups.length === 0) return found.map((t) => taskRow(t, null));
  const searching = search.trim() !== '';
  const groups = [
    ...snapshot.groups.map((label, i) => ({ group: `step:${i}`, label })),
    { group: UNMATCHED_GROUP, label: STRINGS.tasks.unmatched },
    { group: ARCHIVED_GROUP, label: STRINGS.tasks.archived },
  ];
  return groups.flatMap(({ group, label }): TaskRow[] => {
    const tasks = found.filter((t) => taskGroup(t) === group);
    if (tasks.length === 0) return [];
    const open = searching ? closedInSearch[group] !== true : (opened[group] ?? startsOpen(group));
    const header: TaskRow = { type: 'group', id: `group:${group}`, group, label, count: tasks.length, open };
    return open ? [header, ...tasks.map((t) => taskRow(t, group))] : [header];
  });
}

function statusChip(task: SehTaskDto): string | null {
  const status = task.status;
  if (status.kind === 'unreadable') return STRINGS.tasks.specUnreadable;
  // A matched active task has its status in the group header.
  if (status.kind === 'group') return task.archived ? status.raw : null;
  if (status.kind === 'unknown') return status.raw;
  if (status.kind === 'tracker') return STRINGS.tasks.statusInTracker(task.tracker?.name ?? '');
  return STRINGS.tasks.noStatus;
}

export function rowChips(task: SehTaskDto, openSessions = 0): string[] {
  const chips: string[] = [];
  if (task.worktree !== null) chips.push(STRINGS.tasks.worktreeChip);
  if (task.tracker !== null && task.tracker.key !== task.key) chips.push(task.tracker.key);
  const status = statusChip(task);
  if (status !== null) chips.push(status);
  if (openSessions > 0) chips.push(STRINGS.tasks.sessions(openSessions));
  return chips;
}

// The view shown for a task: Tests only when the file exists; the preference is kept.
export function shownView(view: SehDocKind, task: SehTaskDto): SehDocKind {
  return view === 'tests' && task.docs.tests.state !== 'file' ? 'spec' : view;
}
