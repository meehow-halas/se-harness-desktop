import type { SehDocKind, SehItemDto } from '../../shared/sehTasks';

// What a Tasks view shows (099), kept per view while the app runs.

export interface TasksViewState {
  selected: string | null;
  // The selected parked item (115), as it was last read: not set together with `selected`.
  item: SehItemDto | null;
  // The name a followed link or back did not find (121): the removed-task message stays when the tab is left.
  missing: string | null;
  view: SehDocKind;
  opened: Record<string, boolean>;
  closedInSearch: Record<string, boolean>;
  search: string;
  scroll: number;
}

const states = new Map<string, TasksViewState>();

export function tasksViewState(key: string): TasksViewState {
  return states.get(key) ?? { selected: null, item: null, missing: null, view: 'spec', opened: {}, closedInSearch: {}, search: '', scroll: 0 };
}

// A task and a parked item are never selected together: taking up a task drops the item.
export function selectionPatch(patch: Partial<TasksViewState>): Partial<TasksViewState> {
  return patch.selected ? { ...patch, item: null } : patch;
}

export function setTasksViewState(key: string, patch: Partial<TasksViewState>): void {
  states.set(key, { ...tasksViewState(key), ...selectionPatch(patch) });
}

// The view key each scope showed last: in a seh directory that of its project.
const shown = new Map<string, string>();

// Another project chosen with a shared item selected: the item stays selected there, in an open Backlog (115, D13).
// True when the view's state changed by it.
export function carrySharedItem(scopeKey: string, viewKey: string, matches: (item: SehItemDto, search: string) => boolean): boolean {
  const before = shown.get(scopeKey);
  shown.set(scopeKey, viewKey);
  if (before === undefined || before === viewKey) return false;
  const item = tasksViewState(before).item;
  if (item === null || !item.shared) return false;
  const next = tasksViewState(viewKey);
  setTasksViewState(viewKey, {
    selected: null,
    item,
    opened: { ...next.opened, backlog: true },
    ...(matches(item, next.search) ? { closedInSearch: { ...next.closedInSearch, backlog: false } } : { search: '', closedInSearch: {} }),
  });
  return true;
}

// The next change of project brings its own selection ("Show <project>").
export function keepOwnSelection(scopeKey: string): void {
  shown.delete(scopeKey);
}

// The back steps of followed front matter links (121), per scope and across the projects of a seh directory. `at`: the
// task they led to; any other selection drops them.
export interface TaskStep {
  project: string | null;
  key: string;
}

export interface Trail {
  steps: TaskStep[];
  at: TaskStep;
}

const trails = new Map<string, Trail>();

export function taskTrail(scopeKey: string): Trail | null {
  return trails.get(scopeKey) ?? null;
}

export function setTaskTrail(scopeKey: string, trail: Trail | null): void {
  if (trail === null || trail.steps.length === 0) trails.delete(scopeKey);
  else trails.set(scopeKey, trail);
}
