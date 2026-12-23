import type { SehDocKind } from '../../shared/sehTasks';

// What a Tasks view shows (099), kept per view while the app runs.

export interface TasksViewState {
  selected: string | null;
  view: SehDocKind;
  opened: Record<string, boolean>;
  closedInSearch: Record<string, boolean>;
  search: string;
  scroll: number;
}

const states = new Map<string, TasksViewState>();

export function tasksViewState(key: string): TasksViewState {
  return states.get(key) ?? { selected: null, view: 'spec', opened: {}, closedInSearch: {}, search: '', scroll: 0 };
}

export function setTasksViewState(key: string, patch: Partial<TasksViewState>): void {
  states.set(key, { ...tasksViewState(key), ...patch });
}
