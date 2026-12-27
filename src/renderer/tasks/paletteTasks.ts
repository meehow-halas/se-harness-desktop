import type { SehSnapshotDto, SehTaskDto } from '../../shared/sehTasks';
import type { PaletteItem } from '../projects/shortcutTargets';
import { STRINGS } from '../projects/strings';
import { changedChips, DONE_STEP, originChips, statusChip } from './tasksModel';

// The command palette's Tasks group (102): the tab's tasks as palette rows. Pure.

type Snapshot = Extract<SehSnapshotDto, { state: 'ok' }>;

function isDone(task: SehTaskDto): boolean {
  return task.status.kind === 'group' && task.status.group === DONE_STEP;
}

// Every row has exactly one, also where the tab's group header says the status.
function paletteStatus(task: SehTaskDto): string {
  return task.status.kind === 'group' ? task.status.raw : (statusChip(task) ?? STRINGS.tasks.noStatus);
}

// Neither done nor archived, in the tab's order. None when the config is unreadable: without the status strings a done
// task could be listed.
export function paletteTaskItems(snapshot: Snapshot): PaletteItem[] {
  if (snapshot.configError !== null) return [];
  return snapshot.tasks
    .filter((task) => !task.archived && !isDone(task))
    .map((task) => ({
      id: `task:${task.key}`,
      group: 'Tasks',
      name: task.title ?? task.key,
      context: task.title === null ? '' : task.key,
      searchFields: [task.key, task.title, task.tracker?.key].filter((f): f is string => typeof f === 'string'),
      // The status chip is first: the row truncates it, the others never.
      chips: [paletteStatus(task), ...changedChips(task), ...originChips(task)],
      ...(task.changes.length > 0 ? { changed: true } : {}),
    }));
}
