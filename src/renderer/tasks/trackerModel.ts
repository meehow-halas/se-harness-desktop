import type { SehSnapshotDto, SehTaskDto, SehTaskTrackerDto, SehTrackerContentDto, SehTrackerDto, SehTrackerFailure } from '../../shared/sehTasks';
import { quotePathForShell } from '../../shared/shellQuote';
import { STRINGS } from '../projects/strings';

// The tracker side of the Tasks pane (101). Pure.

export type TrackerPart = 'spec' | 'prompt' | 'log';
export const TRACKER_PARTS: readonly TrackerPart[] = ['spec', 'prompt', 'log'];

// A part of the item as last read: what the app read itself, else what the user asked for.
export function trackerPart(task: SehTaskDto, part: TrackerPart): string | null {
  return task.tracker?.read.content?.[part] ?? task.tracker?.item.content?.[part] ?? null;
}

export function hasLocalDocument(task: SehTaskDto): boolean {
  return TRACKER_PARTS.some((part) => task.docs[part].state === 'file');
}

// "Update from <tracker>": a bound task with a local document, or a task opened by key.
export function canUpdate(task: SehTaskDto): boolean {
  return task.tracker !== null && (task.byKey || hasLocalDocument(task));
}

// Said while the item is read again and its content stays on screen (122): in the update view and for a task opened
// by key. Without content the skeleton says it.
export function rereadingLine(task: SehTaskDto, view: TrackerPart | 'tests', updateView: boolean): string | null {
  const tracker = task.tracker;
  if (tracker === null || !tracker.item.reading) return null;
  let shown = false;
  if (updateView) shown = tracker.item.content !== null;
  else if (task.byKey && view !== 'tests') {
    const read = tracker.writes[view] ? tracker.read : tracker.item;
    shown = read.content !== null || !read.reading;
  }
  return shown ? STRINGS.tasks.readingFrom(tracker.name) : null;
}

export function failureText(failure: SehTrackerFailure, tracker: string, key: string): string {
  const text = STRINGS.tasks.failures;
  switch (failure.kind) {
    case 'consent':
      return text.consent(tracker);
    case 'credentials':
      return text.credentials(tracker);
    case 'network':
      return text.network(tracker);
    case 'script-missing':
      return text.scriptMissing;
    case 'refused':
      return text.refused;
    case 'program':
      return text.program(failure.program ?? '');
    case 'not-found':
      return text.notFound(key, tracker);
    case 'timeout':
      return text.timeout(tracker);
    case 'other':
      return text.other(tracker);
  }
}

export interface FailureLine {
  id: string;
  text: string;
  line: string | null;
}

// The background reads that failed: one line per cause, the keys not found on one.
export function failureLines(snapshot: Extract<SehSnapshotDto, { state: 'ok' }>): FailureLine[] {
  const tracker = snapshot.tracker;
  if (tracker === null || tracker.consent !== 'allowed') return [];
  const lines = new Map<string, FailureLine>();
  const notFound: string[] = [];
  for (const task of snapshot.tasks) {
    const failure = task.tracker?.read.failure;
    if (!failure || failure.kind === 'consent' || task.tracker === null) continue;
    if (failure.kind === 'not-found') {
      notFound.push(task.tracker.key);
      continue;
    }
    const text = failureText(failure, tracker.name, task.tracker.key);
    const id = `${failure.kind}:${failure.line ?? ''}`;
    lines.set(id, { id, text, line: failure.line });
  }
  if (notFound.length > 0) lines.set('not-found', { id: 'not-found', text: STRINGS.tasks.failures.notFoundMany(tracker.name, notFound), line: null });
  return [...lines.values()];
}

// The line "Insert prompt" gives for a prompt kept in the tracker: a command the agent runs, not the text. In a seh
// directory it names the project (114).
export function trackerPromptLine(
  snapshot: { tracker: Pick<SehTrackerDto, 'name' | 'scripts'> | null; seh?: { project: string | null } },
  task: Pick<SehTaskDto, 'key' | 'byKey'> & { tracker: Pick<SehTaskTrackerDto, 'key'> | null },
): string | null {
  const tracker = snapshot.tracker;
  if (tracker === null || task.tracker === null) return null;
  const name = task.byKey ? task.tracker.key : task.key;
  const script = `${quotePathForShell(tracker.scripts)}/${tracker.name === 'Jira' ? 'jira' : 'ado'}`;
  const project = snapshot.seh?.project ?? null;
  if (project === null) return `Read the implementation prompt of ${name} (${script} get ${name})`;
  return `Read the implementation prompt of ${project}/${name} (${script} --project ${project} get ${name})`;
}

export function readTime(readAt: string): string {
  return new Date(readAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export type TrackerContent = SehTrackerContentDto;
