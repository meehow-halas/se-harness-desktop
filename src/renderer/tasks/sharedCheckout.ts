import type { SehTaskContextDto, SehTaskDto, SehTaskSessionDto } from '../../shared/sehTasks';
import { isFinished } from './taskRules';

// Without seh nothing gives a task its own checkout (109): the open sessions of unfinished tasks that work where a task
// would. Pure.

export interface Collision {
  // The first such session in sidebar order, and how many more there are.
  first: SehTaskSessionDto;
  more: number;
}

const taskOf = (tasks: readonly SehTaskDto[], key: string): SehTaskDto | undefined => tasks.find((t) => t.key === key || t.tracker?.key === key);

// `checkout`: where the prompt would be worked on; `exclude`: the session that gets it.
export function collision(
  tasks: readonly SehTaskDto[],
  sessions: SehTaskContextDto['sessions'],
  checkout: string | undefined,
  exclude: string | null,
): Collision | null {
  if (checkout === undefined) return null;
  const found = new Map<string, SehTaskSessionDto>();
  for (const session of [...sessions].sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0))) {
    if (session.id === exclude || found.has(session.id)) continue;
    const task = taskOf(tasks, session.taskKey);
    if (task === undefined || isFinished(task)) continue;
    // Its prompt's `Work in` directory when it names one, else where the session is.
    if ((task.worktree?.checkout ?? session.checkout) === checkout) found.set(session.id, session);
  }
  const [first, ...rest] = [...found.values()];
  return first === undefined ? null : { first, more: rest.length };
}
