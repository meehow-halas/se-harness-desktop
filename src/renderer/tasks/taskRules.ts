import type { SehSkill, SehTaskDto } from '../../shared/sehTasks';
import { STRINGS } from '../projects/strings';
import { trackerPart } from './trackerModel';

// The seh actions of a task (100): which ones its status gives, why one is disabled, and the command each inserts. Pure.
// The gates mirror seh's own; seh still enforces them.

export type TaskMode = 'interactive' | 'critical' | 'autonomous';

const DONE_STEP = 4;
// The skills by status step: todo, in progress, implemented, in review.
const STEP_SKILLS: readonly (readonly SehSkill[])[] = [['runit', 'doit'], ['runit', 'doit'], ['checkit'], ['checkit']];

// In the order their lines are shown; an action has only the first that applies.
const REASON_ORDER = ['ended', 'workspace', 'depends', 'design', 'prompt', 'starting'] as const;
export interface DisabledReason {
  kind: (typeof REASON_ORDER)[number];
  text: string;
}

export interface TaskAction {
  skill: SehSkill;
  label: string;
  reason: DisabledReason | null;
}

export interface ActionPlace {
  // Session view: the session has ended.
  ended: boolean;
  // Workspace and project views: why no workspace can take a new session; null when one can.
  noWorkspace: string | null;
  // A new session of this task is starting.
  starting: boolean;
}

// A prompt kept in the tracker counts unless it was read and is empty (101).
export function hasPrompt(task: SehTaskDto): boolean {
  const { state } = task.docs.prompt;
  return state === 'file' || (state === 'tracker' && task.tracker?.writes.prompt === true && trackerPart(task, 'prompt') !== '');
}

export const noPrompt = (task: SehTaskDto): DisabledReason | null => (hasPrompt(task) ? null : { kind: 'prompt', text: STRINGS.tasks.noPromptFile });

// A tracker item with a status seh does not map, or without a spec yet: seh finds the stage itself (101).
function runOnly(task: SehTaskDto): boolean {
  return (task.status.kind === 'unknown' && task.status.tracker === true) || (task.docs.spec.state === 'tracker' && trackerPart(task, 'spec') === '');
}

export function isFinished(task: SehTaskDto): boolean {
  return task.archived || (task.status.kind === 'group' && task.status.group === DONE_STEP);
}

// Why a task offers no actions; null when it does, and for a finished task, which says nothing.
function whyNone(task: SehTaskDto, configUnreadable: boolean): string | null {
  const text = STRINGS.tasks.noActions;
  if (configUnreadable) return text.config;
  if (task.docs.spec.state === 'missing' && task.status.kind !== 'unreadable') return text.spec;
  if (task.status.kind === 'unreadable') return text.unreadable;
  if (task.status.kind === 'unknown' && task.status.tracker !== true) return text.unknown(task.status.raw);
  return task.status.kind === 'none' ? text.none : null;
}

export function taskActions(task: SehTaskDto, configUnreadable: boolean, place: ActionPlace): { actions: TaskAction[]; none: string | null } {
  if (isFinished(task)) return { actions: [], none: null };
  const none = whyNone(task, configUnreadable);
  if (none !== null) return { actions: [], none };
  // A status kept in the tracker is not known here: runit finds the stage itself.
  // A built task with an open change offers what `todo` offers: the change is built before it is checked (107).
  const skills = task.status.kind === 'group' && !runOnly(task) ? STEP_SKILLS[task.changes.length > 0 ? 0 : task.status.group] : (['runit'] as const);
  const reasonFor = (skill: SehSkill): DisabledReason | null => {
    if (place.ended) return { kind: 'ended', text: STRINGS.tasks.sessionEnded };
    if (place.noWorkspace !== null) return { kind: 'workspace', text: place.noWorkspace };
    if (skill !== 'checkit' && task.unmetDepends.length > 0) return { kind: 'depends', text: STRINGS.tasks.needsDone(task.unmetDepends) };
    if (skill === 'doit' && task.needsDesign) return { kind: 'design', text: STRINGS.tasks.needsDesign };
    const prompt = skill === 'doit' ? noPrompt(task) : null;
    if (prompt !== null) return prompt;
    return place.starting ? { kind: 'starting', text: STRINGS.tasks.startingSession } : null;
  };
  return { actions: skills.map((skill) => ({ skill, label: STRINGS.tasks.actions[skill], reason: reasonFor(skill) })), none: null };
}

// One line per distinct reason: "<buttons>: <reason>", or the reason alone when it covers every button shown.
export function reasonLines(buttons: readonly { label: string; reason: DisabledReason | null }[]): { text: string; line: string }[] {
  return REASON_ORDER.flatMap((kind) => {
    const having = buttons.filter((b) => b.reason?.kind === kind);
    const text = having[0]?.reason?.text;
    if (text === undefined) return [];
    return [{ text, line: having.length === buttons.length ? text : `${having.map((b) => b.label).join(', ')}: ${text}` }];
  });
}

// The command is the first line, so seh recognises it; interactive is seh's default and adds nothing.
export function commandText(prefix: string, skill: SehSkill, key: string, mode: TaskMode): string {
  const command = `/${prefix}${skill} ${key}`;
  return mode === 'interactive' ? command : `${command}\nMode: ${mode}`;
}

// The whole command on one line, for a message.
export function commandInMessage(command: string): string {
  return command.replace('\n', ', ');
}
