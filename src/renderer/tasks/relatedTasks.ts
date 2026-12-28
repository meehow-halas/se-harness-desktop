import { isTaskKey } from '../../shared/frontMatter';
import type { SehTaskDto } from '../../shared/sehTasks';
import { STRINGS } from '../projects/strings';

// The task a `depends` or `relates` entry names (121). Only listed tasks and registered names are asked: nothing is read.

export interface RelatedTask {
  // The other registered project of a seh directory; null: the shown one.
  project: string | null;
  // In the shown project the listed task's key, else the name the other project knows it by.
  key: string;
  // The accessible name and the tooltip of the link.
  label: string;
}

export interface RelatedContext {
  tasks: readonly SehTaskDto[];
  // The shown seh project and the registered names; null and empty outside a seh directory.
  project: string | null;
  projects: readonly string[];
  // The key of the task whose spec is shown.
  shown: string;
}

export function relatedTask(entry: string, { tasks, project, projects, shown }: RelatedContext): RelatedTask | null {
  let name = entry;
  const slash = project === null ? -1 : entry.indexOf('/');
  if (slash >= 0) {
    const named = entry.slice(0, slash);
    name = entry.slice(slash + 1);
    if (name === '') return null;
    if (named !== project) return projects.includes(named) ? { project: named, key: name, label: STRINGS.tasks.showEntry(entry) } : null;
  }
  const found = tasks.find((t) => isTaskKey(t, name));
  if (found === undefined || found.key === shown) return null;
  return { project: null, key: found.key, label: found.title === null ? STRINGS.tasks.showEntry(entry) : STRINGS.tasks.showEntryTitled(entry, found.title) };
}
