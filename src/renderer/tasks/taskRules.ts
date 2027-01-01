import type { SehItemDto, SehSkill, SehTaskDto } from '../../shared/sehTasks';
import { STRINGS } from '../projects/strings';
import { trackerPart } from './trackerModel';

// The seh actions of a task (100): which ones its status gives, why one is disabled, and the command each inserts. Pure.
// The gates mirror seh's own; seh still enforces them.

export type TaskMode = 'interactive' | 'critical' | 'autonomous';

const IN_PROGRESS_STEP = 1;
const DONE_STEP = 4;
// The skills by status step: todo, in progress, implemented, in review.
const STEP_SKILLS: readonly (readonly SehSkill[])[] = [['runit', 'doit'], ['runit', 'doit'], ['checkit'], ['checkit']];

// In the order their lines are shown; an action has only the first that applies.
const REASON_ORDER = ['ended', 'repo', 'directory', 'workspace', 'baseBranch', 'depends', 'design', 'prompt', 'starting', 'elsewhere'] as const;
export interface DisabledReason {
  kind: (typeof REASON_ORDER)[number];
  text: string;
}

// Whether a task has no plan yet (127). The actions, the mark, the row menu and the drag all ask this one rule.
export function isUnready(task: SehTaskDto, configUnreadable: boolean, plain = false): boolean {
  if (configUnreadable || isFinished(task)) return false;
  if (task.status.kind === 'unreadable' || task.status.kind === 'unknown') return false;
  // A tracker-kept part is missing only when it was read and is empty; nothing is read without seh.
  const missing = (part: 'spec' | 'prompt'): boolean => {
    const { state } = task.docs[part];
    return state === 'missing' || (state === 'tracker' && task.tracker?.writes[part] === true && trackerPart(task, part) === '');
  };
  if (plain) {
    const tracker = task.tracker;
    return !(tracker !== null && (tracker.writes.spec || tracker.writes.status || task.byKey)) && task.docs.spec.state === 'missing';
  }
  return missing('spec') || (task.status.kind === 'group' && task.status.group === 0 && missing('prompt'));
}

export interface TaskAction {
  skill: SehSkill;
  label: string;
  reason: DisabledReason | null;
  // "Resume" (130): `runit` under another name, for a task already in progress.
  resume?: true;
}

export interface ActionPlace {
  // Session view: the session has ended.
  ended: boolean;
  // Workspace and project views: why no workspace can take a new session; null when one can.
  noWorkspace: string | null;
  // A new session of this task is starting.
  starting: boolean;
  // seh is not present (109): the actions insert a plain prompt, so only what the files themselves say gates them.
  plain?: boolean;
  // A seh directory (112): a registered directory that cannot be used.
  directoryProblem?: string | null;
  // A seh project without git whose config sets `agents.baseBranch`, which seh refuses (123).
  baseBranch?: string | null;
  // Session view of a seh directory: its name, when the session was not started in it.
  startedElsewhere?: string | null;
}

// A prompt kept in the tracker counts unless it was read and is empty (101); without seh nothing reads it (109).
export function hasPrompt(task: SehTaskDto, plain = false): boolean {
  const { state } = task.docs.prompt;
  return state === 'file' || (!plain && state === 'tracker' && task.tracker?.writes.prompt === true && trackerPart(task, 'prompt') !== '');
}

// `refusedFor` (114): the project whose tracker-kept prompt the session's repository cannot read.
export function noPrompt(task: SehTaskDto, plain = false, refusedFor: string | null = null): DisabledReason | null {
  if (hasPrompt(task, plain)) {
    return refusedFor !== null && task.docs.prompt.state === 'tracker' ? { kind: 'repo', text: STRINGS.tasks.promptElsewhere(refusedFor) } : null;
  }
  const keptIn = plain && task.docs.prompt.state === 'tracker' ? task.tracker : null;
  return { kind: 'prompt', text: keptIn === null ? STRINGS.tasks.noPromptFile : STRINGS.tasks.promptKept(keptIn.name) };
}

// A tracker item with a status seh does not map, or without a spec yet: seh finds the stage itself (101).
function runOnly(task: SehTaskDto): boolean {
  return (task.status.kind === 'unknown' && task.status.tracker === true) || (task.docs.spec.state === 'tracker' && trackerPart(task, 'spec') === '');
}

export function isFinished(task: SehTaskDto): boolean {
  return task.archived || (task.status.kind === 'group' && task.status.group === DONE_STEP);
}

// Why a task offers no actions; null when it does, and for a finished task, which says nothing.
function whyNone(task: SehTaskDto, configUnreadable: boolean, plain: boolean): string | null {
  const text = STRINGS.tasks.noActions;
  if (configUnreadable) return text.config;
  if (plain) {
    // Nothing is read from a tracker without seh, and a task with no spec file yet can still be run (109).
    const tracker = task.tracker;
    if (tracker !== null && (tracker.writes.spec || task.byKey)) return text.kept('spec', tracker.name);
    if (tracker?.writes.status) return text.kept('status', tracker.name);
    if (task.docs.spec.state === 'missing' && task.status.kind !== 'unreadable') return null;
  }
  if (task.docs.spec.state === 'missing' && task.status.kind !== 'unreadable') return text.spec;
  if (task.status.kind === 'unreadable') return text.unreadable;
  if (task.status.kind === 'unknown' && task.status.tracker !== true) return text.unknown(task.status.raw);
  return task.status.kind === 'none' ? text.none : null;
}

export function taskActions(task: SehTaskDto, configUnreadable: boolean, place: ActionPlace): { actions: TaskAction[]; none: string | null } {
  if (isFinished(task)) return { actions: [], none: null };
  const plain = place.plain === true;
  if (isUnready(task, configUnreadable, plain)) {
    // Disabled by the rules of a parked item: unmet `depends` do not stop planning (127).
    return { actions: [{ skill: 'planit', label: STRINGS.tasks.planIt, reason: placeReason(place) }], none: null };
  }
  const none = whyNone(task, configUnreadable, plain);
  if (none !== null) return { actions: [], none };
  // A task in progress is resumed, also with an open change (130): `runit` finds the stage itself.
  const resume = task.status.kind === 'group' && task.status.group === IN_PROGRESS_STEP;
  // A status kept in the tracker is not known here: runit finds the stage itself.
  // A built task with an open change offers what `todo` offers: the change is built before it is checked (107).
  const unwritten = plain && task.docs.spec.state === 'missing';
  const skills = !resume && task.status.kind === 'group' && !unwritten && !runOnly(task) ? STEP_SKILLS[task.changes.length > 0 ? 0 : task.status.group] : (['runit'] as const);
  const reasonFor = (skill: SehSkill): DisabledReason | null => {
    if (place.ended) return { kind: 'ended', text: STRINGS.tasks.sessionEnded };
    if (place.directoryProblem != null) return { kind: 'directory', text: place.directoryProblem };
    if (place.noWorkspace !== null) return { kind: 'workspace', text: place.noWorkspace };
    if (place.baseBranch != null) return { kind: 'baseBranch', text: place.baseBranch };
    if (skill !== 'checkit' && task.unmetDepends.length > 0) return { kind: 'depends', text: STRINGS.tasks.needsDone(task.unmetDepends) };
    if (!plain && skill === 'doit' && task.needsDesign) return { kind: 'design', text: STRINGS.tasks.needsDesign };
    const prompt = !plain && skill === 'doit' ? noPrompt(task) : null;
    if (prompt !== null) return prompt;
    if (place.starting) return { kind: 'starting', text: STRINGS.tasks.startingSession };
    // A plain prompt needs no skill, so it works wherever the session runs.
    return !plain && place.startedElsewhere != null ? { kind: 'elsewhere', text: STRINGS.tasks.startedElsewhere(place.startedElsewhere) } : null;
  };
  const action = (skill: SehSkill): TaskAction =>
    resume ? { skill, label: STRINGS.tasks.resume, reason: reasonFor(skill), resume } : { skill, label: STRINGS.tasks.actions[skill], reason: reasonFor(skill) };
  return { actions: skills.map(action), none: null };
}

export interface ItemReason {
  kind: 'config' | 'item' | 'ended' | 'directory' | 'workspace' | 'starting' | 'elsewhere';
  text: string;
}

// Why "Plan it" of a parked item is disabled (116); only the first that applies.
export function itemReason(item: Pick<SehItemDto, 'unreadable'>, configUnreadable: boolean, place: ActionPlace): ItemReason | null {
  if (configUnreadable) return { kind: 'config', text: STRINGS.tasks.itemConfigUnreadable };
  if (item.unreadable === true) return { kind: 'item', text: STRINGS.tasks.itemUnreadable };
  return placeReason(place);
}

// Why the place stops planning, whether of a parked item (116) or of an unready task (127).
function placeReason(place: ActionPlace): (ItemReason & DisabledReason) | null {
  if (place.ended) return { kind: 'ended', text: STRINGS.tasks.sessionEnded };
  if (place.directoryProblem != null) return { kind: 'directory', text: place.directoryProblem };
  if (place.noWorkspace !== null) return { kind: 'workspace', text: place.noWorkspace };
  if (place.starting) return { kind: 'starting', text: STRINGS.tasks.startingSession };
  // A plain prompt needs no skill, so it works wherever the session runs.
  return place.plain !== true && place.startedElsewhere != null ? { kind: 'elsewhere', text: STRINGS.tasks.startedElsewhere(place.startedElsewhere) } : null;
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
