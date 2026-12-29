import type { SehItemDto, SehTaskDto } from '../../shared/sehTasks';
import { taskName } from './taskName';

// The order inside the groups of the Tasks list (125). Pure. Both sorts are stable over the order they are given, which
// is the tie-break: by number, newest first, for tasks; newest item first for Backlog.

export const SORT_KEYS = ['finished', 'created', 'modified', 'name'] as const;
export type SortKey = (typeof SORT_KEYS)[number];
export type SortDirection = 'asc' | 'desc';

export interface SortChoice {
  by: SortKey;
  dir: SortDirection;
}

export const DEFAULT_SORT: SortChoice = { by: 'finished', dir: 'desc' };

// The direction a newly picked criterion starts in.
export function startDirection(by: SortKey): SortDirection {
  return by === 'name' ? 'asc' : 'desc';
}

// A stored value; anything not valid is no choice.
export function parseSort(value: unknown): SortChoice {
  if (typeof value !== 'object' || value === null) return DEFAULT_SORT;
  const { by, dir } = value as Record<string, unknown>;
  const key = SORT_KEYS.find((k) => k === by);
  return key !== undefined && (dir === 'asc' || dir === 'desc') ? { by: key, dir } : DEFAULT_SORT;
}

const byName = (a: string, b: string): number => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'accent' });

// Those without a value come last in both directions.
function sorted<T, V>(list: readonly T[], value: (of: T) => V | null, compare: (a: V, b: V) => number, dir: SortDirection): T[] {
  const sign = dir === 'asc' ? 1 : -1;
  return [...list].sort((a, b) => {
    const [first, second] = [value(a), value(b)];
    if (first === null || second === null) return Number(first === null) - Number(second === null);
    return sign * compare(first, second);
  });
}

export function sortTasks(tasks: readonly SehTaskDto[], { by, dir }: SortChoice): SehTaskDto[] {
  if (by === 'name') return sorted(tasks, taskName, byName, dir);
  // `YYYY-MM-DD` orders as text.
  return sorted(tasks, (t) => t.dates[by], (a, b) => a.localeCompare(b), dir);
}

// Backlog has a name and a creation date only: under the other criteria it keeps its order.
export function sortItems(items: readonly SehItemDto[], { by, dir }: SortChoice): SehItemDto[] {
  if (by === 'name') return sorted(items, (i) => i.title, byName, dir);
  if (by === 'created') return sorted(items, (i) => (i.date === null ? null : Date.parse(i.date)), (a, b) => a - b, dir);
  return [...items];
}
