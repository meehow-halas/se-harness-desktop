import { describe, expect, it } from 'vitest';
import { DEFAULT_SORT, parseSort, SORT_KEYS, startDirection, type SortChoice } from '../../src/renderer/tasks/taskSort';
import { taskRows } from '../../src/renderer/tasks/tasksModel';
import type { SehItemDto, SehSnapshotDto, SehTaskDto } from '../../src/shared/sehTasks';

// The order inside the groups of the Tasks list (125).

type Snapshot = Extract<SehSnapshotDto, { state: 'ok' }>;

const task = (key: string, title: string | null, created: string | null, modified: string | null, finished: string | null, group = 4): SehTaskDto =>
  ({ key, title, status: { kind: 'group', group, raw: 'x' }, archived: false, tracker: null, dates: { created, modified, finished } }) as unknown as SehTaskDto;

// In the snapshot's order: by number, newest first.
const TASKS = [
  task('007', 'beta 10', null, null, null),
  task('006', 'Beta 2', '2026-01-03', '2026-02-01', '2026-02-01'),
  task('005', 'gamma', '2026-01-01', '2026-03-01', '2026-03-01'),
  task('004', null, '2026-01-03', '2026-02-01', '2026-02-01'),
  task('003', 'alpha', '2026-01-02', '2026-01-09', null),
  task('002', 'open b', '2026-04-02', '2026-04-02', null, 0),
  task('001', 'open a', '2026-04-01', '2026-04-03', null, 0),
];

const item = (title: string, date: string | null): SehItemDto => ({ title, date, fileName: title, absolutePath: `/${title}`, tags: [], type: '', shared: false }) as unknown as SehItemDto;
// In the snapshot's order: newest first, without a date last.
const ITEMS = [item('note 2', '2026-05-02'), item('Note 10', '2026-05-01'), item('apple', null)];

const snapshot = (groups: string[]): Snapshot => ({ state: 'ok', groups, tasks: TASKS, items: ITEMS, tracker: null }) as unknown as Snapshot;
const GROUPS = ['todo', 'wip', 'built', 'review', 'done'];

function read(sort: SortChoice, groups = GROUPS, search = ''): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const row of taskRows(snapshot(groups), search, { 'step:4': true }, {}, true, sort)) {
    if (row.type === 'group') out[row.group] = [];
    else if (row.type === 'task') (out[row.group ?? 'flat'] ??= []).push(row.task.key);
    else if (row.type === 'item') out[row.group].push(row.item.title);
  }
  return out;
}

const PRESENT = ['note 2', 'Note 10', 'apple'];

describe('the order inside groups', () => {
  it.each<[SortChoice, string[], string[], string[]]>([
    [{ by: 'finished', dir: 'desc' }, ['005', '006', '004', '007', '003'], ['002', '001'], PRESENT],
    [{ by: 'finished', dir: 'asc' }, ['006', '004', '005', '007', '003'], ['002', '001'], PRESENT],
    [{ by: 'created', dir: 'desc' }, ['006', '004', '003', '005', '007'], ['002', '001'], ['note 2', 'Note 10', 'apple']],
    [{ by: 'created', dir: 'asc' }, ['005', '003', '006', '004', '007'], ['001', '002'], ['Note 10', 'note 2', 'apple']],
    [{ by: 'modified', dir: 'desc' }, ['005', '006', '004', '003', '007'], ['001', '002'], PRESENT],
    [{ by: 'modified', dir: 'asc' }, ['003', '006', '004', '005', '007'], ['002', '001'], PRESENT],
    // "004" has no title: its key is its name.
    [{ by: 'name', dir: 'asc' }, ['004', '003', '006', '007', '005'], ['001', '002'], ['apple', 'note 2', 'Note 10']],
    [{ by: 'name', dir: 'desc' }, ['005', '007', '006', '003', '004'], ['002', '001'], ['Note 10', 'note 2', 'apple']],
  ])('%o', (sort, done, todo, backlog) => {
    const rows = read(sort);
    expect(Object.keys(rows)).toEqual(['backlog', 'step:0', 'step:4']);
    expect(rows).toEqual({ backlog, 'step:0': todo, 'step:4': done });
  });

  it('is Finished, newest first, without a choice', () => {
    expect(read(DEFAULT_SORT)['step:4']).toEqual(['005', '006', '004', '007', '003']);
  });

  it('sorts the flat list of an unreadable config, and search results', () => {
    expect(read({ by: 'name', dir: 'asc' }, []).flat).toEqual(['004', '003', '006', '007', '005', '001', '002']);
    expect(read({ by: 'created', dir: 'asc' }, GROUPS, 'beta')['step:4']).toEqual(['006', '007']);
  });
});

describe('the choice', () => {
  it('starts dates newest first and names at A', () => {
    expect(SORT_KEYS.map(startDirection)).toEqual(['desc', 'desc', 'desc', 'asc']);
  });

  it('takes a stored value only when it is valid', () => {
    expect(parseSort({ by: 'name', dir: 'desc' })).toEqual({ by: 'name', dir: 'desc' });
    for (const bad of [undefined, null, 'name', { by: 'size', dir: 'asc' }, { by: 'name', dir: 'up' }, {}]) expect(parseSort(bad)).toEqual({ by: 'finished', dir: 'desc' });
  });
});
