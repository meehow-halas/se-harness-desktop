import type { SehDocKind, SehItemDto, SehSnapshotDto, SehTaskDto } from '../../shared/sehTasks';
import { STRINGS } from '../projects/strings';
import { taskName } from './taskName';
import { DEFAULT_SORT, sortItems, sortTasks, type SortChoice } from './taskSort';

export { taskName };

// The Tasks list (099): groups, search and the chips of a row. Pure.

export type TaskRow =
  | { type: 'group'; id: string; group: string; label: string; count: number; open: boolean }
  | { type: 'task'; id: string; group: string | null; task: SehTaskDto }
  // A parked item (115).
  | { type: 'item'; id: string; group: string; item: SehItemDto }
  // "Open <KEY> from <tracker>": the search text is a key no listed task has (101).
  | { type: 'open'; id: string; key: string };

export const OPEN_ROW_ID = 'open';

export function openKeyOf(snapshot: Snapshot, search: string): string | null {
  const key = search.trim();
  const tracker = snapshot.tracker;
  if (tracker === null || !new RegExp(tracker.keyPattern).test(key)) return null;
  return snapshot.tasks.some((t) => t.key === key || t.tracker?.key === key) ? null : key;
}

export const UNMATCHED_GROUP = 'unmatched';
export const ARCHIVED_GROUP = 'archived';
export const BACKLOG_GROUP = 'backlog';

type Snapshot = Extract<SehSnapshotDto, { state: 'ok' }>;

// The index of the last step, `done`.
export const DONE_STEP = 4;

// `done` and Archived start collapsed.
function startsOpen(group: string): boolean {
  return group !== `step:${DONE_STEP}` && group !== ARCHIVED_GROUP;
}

export function taskGroup(task: SehTaskDto): string {
  if (task.archived) return ARCHIVED_GROUP;
  return task.status.kind === 'group' ? `step:${task.status.group}` : UNMATCHED_GROUP;
}

export function matches(task: SehTaskDto, search: string): boolean {
  const query = search.trim().toLowerCase();
  return (
    query === '' ||
    task.key.toLowerCase().includes(query) ||
    (task.title ?? '').toLowerCase().includes(query) ||
    (task.tracker?.key ?? '').toLowerCase().includes(query)
  );
}

export function itemRowId(item: SehItemDto): string {
  return `item:${item.absolutePath}`;
}

export function matchesItem(item: SehItemDto, search: string): boolean {
  const query = search.trim().toLowerCase();
  return query === '' || [item.title, item.fileName, ...item.tags].some((text) => text.toLowerCase().includes(query));
}

// The type, then `shared` (D3).
export function itemChips(item: SehItemDto, openSessions = 0): string[] {
  return [...(item.type === '' ? [] : [item.type]), ...(item.shared ? [STRINGS.tasks.sharedChip] : []), ...(openSessions > 0 ? [STRINGS.tasks.sessions(openSessions)] : [])];
}

// A configured status name as a heading: the first letter capital (D10).
function heading(name: string): string {
  return name.replace(/^./u, (first) => first.toUpperCase());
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
  // Whether Backlog is open without a choice of the user.
  backlogDefault = false,
  // The order inside every group, and of the flat list (125).
  sort: SortChoice = DEFAULT_SORT,
): TaskRow[] {
  const found = sortTasks(snapshot.tasks.filter((t) => matches(t, search)), sort);
  const taskRow = (task: SehTaskDto, group: string | null): TaskRow => ({ type: 'task', id: rowId(task.key), group, task });
  const key = openKeyOf(snapshot, search);
  const open: TaskRow[] = key === null ? [] : [{ type: 'open', id: OPEN_ROW_ID, key }];
  const searching = search.trim() !== '';
  const isOpen = (group: string, byDefault: boolean): boolean => (searching ? closedInSearch[group] !== true : (opened[group] ?? byDefault));
  const header = (group: string, label: string, count: number, open: boolean): TaskRow => ({ type: 'group', id: `group:${group}`, group, label, count, open });
  const items = sortItems((snapshot.items ?? []).filter((item) => matchesItem(item, search)), sort);
  const backlogOpen = isOpen(BACKLOG_GROUP, backlogDefault);
  const backlog: TaskRow[] =
    items.length === 0
      ? []
      : [
          header(BACKLOG_GROUP, STRINGS.tasks.backlog, items.length, backlogOpen),
          ...(backlogOpen ? items.map((item): TaskRow => ({ type: 'item', id: itemRowId(item), group: BACKLOG_GROUP, item })) : []),
        ];
  // An unreadable config gives no status strings: one flat list.
  if (snapshot.groups.length === 0) return [...open, ...backlog, ...found.map((t) => taskRow(t, null))];
  const groups = [
    ...snapshot.groups.map((label, i) => ({ group: `step:${i}`, label: heading(label) })),
    { group: UNMATCHED_GROUP, label: STRINGS.tasks.unmatched },
    { group: ARCHIVED_GROUP, label: STRINGS.tasks.archived },
  ];
  return [...open, ...backlog, ...groups.flatMap(({ group, label }): TaskRow[] => {
    const tasks = found.filter((t) => taskGroup(t) === group);
    if (tasks.length === 0) return [];
    const open = isOpen(group, startsOpen(group));
    const top = header(group, label, tasks.length, open);
    return open ? [top, ...tasks.map((t) => taskRow(t, group))] : [top];
  })];
}

export function statusChip(task: SehTaskDto): string | null {
  const status = task.status;
  if (status.kind === 'unreadable') return STRINGS.tasks.specUnreadable;
  // A matched active task has its status in the group header.
  if (status.kind === 'group') return task.archived ? status.raw : null;
  if (status.kind === 'unknown') return status.raw;
  if (status.kind === 'tracker') return status.reading ? STRINGS.tasks.statusReading : STRINGS.tasks.statusNotRead;
  return STRINGS.tasks.noStatus;
}

// Digits, or a Jira-style key, that end the key or stand before a hyphen.
const KEY_NUMBER = /^(?:\d+|[A-Z][A-Z0-9_]*-\d+)(?=-|$)/;

// The number of a task's row (117): the tracker key, else the number its key starts with. null also when the row is
// named by a key that starts with it.
export function taskNumber(task: SehTaskDto): string | null {
  const number = task.tracker?.key ?? KEY_NUMBER.exec(task.key)?.[0] ?? null;
  if (number === null) return null;
  return task.title === null && `${task.key}-`.startsWith(`${number}-`) ? null : number;
}

// The file a task's row stands for (117): the first of spec, prompt and log that exists.
export function taskFile(task: SehTaskDto): string | null {
  const { spec, prompt, log } = task.docs;
  return [spec, prompt, log].find((doc) => doc.state === 'file')?.path ?? null;
}

// Where a task is from: its worktree, a tracker key that differs, "by key". A row shows the tracker key as its number
// and leaves it out here (117).
export function originChips(task: SehTaskDto, { trackerKey } = { trackerKey: true }): string[] {
  const chips: string[] = [];
  if (task.worktree !== null) chips.push(STRINGS.tasks.worktreeChip);
  if (trackerKey && task.tracker !== null && task.tracker.key !== task.key) chips.push(task.tracker.key);
  if (task.byKey) chips.push(STRINGS.tasks.byKeyChip);
  return chips;
}

// The mark of a task with an open change (107).
export function changedChips(task: SehTaskDto): string[] {
  return task.changes.length > 0 ? [STRINGS.tasks.changedChip] : [];
}

// `unready` (127): the mark stands first.
export function rowChips(task: SehTaskDto, openSessions = 0, unready = false): string[] {
  const chips = [...(unready ? [STRINGS.tasks.noPlanChip] : []), ...changedChips(task), ...originChips(task, { trackerKey: false })];
  const status = statusChip(task);
  if (status !== null) chips.push(status);
  if (openSessions > 0) chips.push(STRINGS.tasks.sessions(openSessions));
  return chips;
}

// The view shown for a task: Tests only when the file exists; the preference is kept.
export function shownView(view: SehDocKind, task: SehTaskDto): SehDocKind {
  return view === 'tests' && task.docs.tests.state !== 'file' ? 'spec' : view;
}
