import type { SehSnapshotDto, SehTaskDto } from '../../shared/sehTasks';
import { STRINGS } from '../projects/strings';
import { isUnready, noPrompt, taskActions, type ActionPlace } from './taskRules';
import { trackerPromptLine } from './trackerModel';

// What a row of the Tasks tab puts into the harness, by a drag or by "Insert path into session" (127). Pure.

export type RowInsert =
  | { kind: 'file'; path: string; name: string }
  // A prompt kept in the tracker: the line of "Insert prompt".
  | { kind: 'line'; text: string; name: string }
  | { kind: 'none'; reason: string };

export function fileInsert(path: string): RowInsert {
  return { kind: 'file', path, name: path.slice(path.lastIndexOf('/') + 1) };
}

// Which actions a status offers does not depend on where they would run.
const ANYWHERE: ActionPlace = { ended: false, noWorkspace: null, starting: false };

// The prompt of a task that is about to be built, else the spec; the other of the two when the chosen one is missing.
export function taskInsert(
  snapshot: Extract<SehSnapshotDto, { state: 'ok' }>,
  task: SehTaskDto,
  refusedFor: string | null = null,
): RowInsert {
  const configUnreadable = snapshot.configError !== null;
  const plain = snapshot.plain !== undefined;
  const builds =
    !isUnready(task, configUnreadable, plain) &&
    taskActions(task, configUnreadable, { ...ANYWHERE, plain }).actions.some((a) => a.skill === 'runit' || a.skill === 'doit');
  const cannot = noPrompt(task, plain, refusedFor);
  for (const part of builds ? (['prompt', 'spec'] as const) : (['spec', 'prompt'] as const)) {
    const doc = task.docs[part];
    if (doc.state === 'file' && doc.absolutePath !== null) return fileInsert(doc.absolutePath);
    if (part === 'prompt' && doc.state === 'tracker' && cannot === null) {
      const text = trackerPromptLine(snapshot, task);
      if (text !== null) return { kind: 'line', text, name: task.key };
    }
  }
  return { kind: 'none', reason: cannot?.kind === 'repo' ? cannot.text : STRINGS.tasks.noFileToInsert };
}
