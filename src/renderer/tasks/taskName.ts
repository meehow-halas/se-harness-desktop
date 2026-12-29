import type { SehTaskDto } from '../../shared/sehTasks';

// The name of a task's row (117): its key only without a title.
export function taskName(task: SehTaskDto): string {
  return task.title ?? task.key;
}
