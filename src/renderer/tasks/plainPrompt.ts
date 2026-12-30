import type { SehSkill, SehTaskDto } from '../../shared/sehTasks';
import type { TaskMode } from './taskRules';

// The plain English prompts of the task actions in a project without seh (109). The log rows are written out, because
// an agent without seh cannot know the format by which a change is closed. The app recognises the first lines. Pure.

export interface PromptInput {
  key: string;
  skill: SehSkill;
  mode: TaskMode;
  // The status names in step order: todo, in progress, implemented, in review, done.
  statuses: readonly string[];
  spec: string;
  // False: there is no spec file yet, so the agent writes one first.
  hasSpec: boolean;
  // null: there is no prompt file.
  prompt: string | null;
  // null: the log is kept in the tracker, so no line is about it.
  log: string | null;
  // The task's worktree, when its files come from there.
  workIn: string | null;
  // The open changes (107), in log order.
  changes: readonly string[];
}

// The files a prompt names, absolute, before they are written as the session's harness can open them.
export interface PromptFiles {
  spec: string;
  prompt: string | null;
  log: string | null;
}

// `apart`: the task files are not in the repository (112), so a worktree holds none.
export function promptFiles(root: string, task: SehTaskDto, apart = false): PromptFiles {
  const place = apart ? root : (task.worktree?.dir ?? root);
  const { spec, prompt, log } = task.docs;
  return {
    spec: spec.absolutePath ?? `${place}/docs/features/${task.key}.feature.md`,
    prompt: prompt.state === 'file' ? prompt.absolutePath : null,
    log: task.tracker?.writes.log === true ? null : (log.absolutePath ?? `${place}/docs/feature-log/${task.key}.log.md`),
  };
}

// A control character would make the harness insertion refused; a line break is kept.
const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/g;

function changeLines(changes: readonly string[]): string[] {
  if (changes.length === 0) return [];
  return [
    'The spec was changed after the task was built. Changes to build:',
    ...changes.map((change) => `- ${change.replace(CONTROL, ' ').split('\n').map((line, i) => (i === 0 || line === '' ? line : `  ${line}`)).join('\n')}`),
  ];
}

const IMPLEMENTER_ROW = '| YYYY-MM-DD | implementer | implemented | summary |';
const REVIEWER_ROW = '| YYYY-MM-DD | reviewer | review | review: accepted — summary |';
const TABLE_HEAD = ['| date | agent | action | note |', '|------|-------|--------|------|'];
const newLog = ['If the log file does not exist, create it with these two lines above the row:', ...TABLE_HEAD];
const BUILD = 'Meet every requirement and acceptance criterion, and stay within the spec. Add or update tests and run the relevant ones.';
const CHECK =
  'Check each requirement and acceptance criterion in the code and tests. For each one give met or not met, with evidence (file and line, or test result).';
const REJECTING = 'When anything is not met, write rejected instead of accepted and list every criterion that is not met in the summary, on the same line:';

// "Plan it" of a task without a spec, in a project without seh (127): the content and first status of the plain prompt of
// a parked item (116).
export function planPrompt({ key, mode, statuses, spec, prompt, workIn }: Pick<PromptInput, 'key' | 'mode' | 'statuses' | 'spec' | 'prompt' | 'workIn'>): string {
  const lines = [`Write the spec of task ${key}.`];
  if (workIn !== null) lines.push(`Work in ${workIn}.`);
  lines.push(
    `The spec ${spec} does not exist. Write it there.${prompt === null ? '' : ` Follow ${prompt}.`}`,
    `Give it id, title, status (${statuses[0]}) and type in the frontmatter, then an abstract, requirements and acceptance criteria.`,
  );
  if (mode === 'interactive') lines.push('Show me the spec and get my approval before you write it.');
  lines.push('Implement nothing. Do not commit or push.');
  if (mode === 'critical') {
    lines.push('Ask me only about critical decisions: contradictory requirements, loss of data, a new dependency, or a missing fact that changes behaviour. Decide the rest and record your decisions in the spec.');
  } else if (mode === 'autonomous') lines.push('Do not ask questions; decide and record your decisions in the spec.');
  return lines.join('\n');
}

export function plainPrompt(input: PromptInput): string {
  const { key, skill, spec, prompt, log, changes } = input;
  const [todo, inProgress, implemented, , done] = input.statuses;
  const lines: string[] = [
    skill === 'doit' ? `Implement task ${key}.` : skill === 'checkit' ? `Review task ${key} against its spec.` : `Complete task ${key} from implementation to review.`,
  ];
  if (input.workIn !== null) lines.push(`Work in ${input.workIn}.`);

  const writeSpec = skill === 'runit' && !input.hasSpec;
  const follow = prompt === null ? '' : ` Follow ${prompt}.`;
  if (writeSpec) {
    lines.push(`The spec ${spec} does not exist. Write it first, with requirements, acceptance criteria and status "${todo}", and show it to me for approval before you implement.${follow}`);
  } else lines.push(`Spec: ${spec}.${skill === 'checkit' ? '' : follow}`);

  if (skill === 'checkit') {
    lines.push(`${CHECK} Do not fix anything.`, `If all are met, set the spec's status to "${done}"; otherwise set it to "${inProgress}".`);
    if (log !== null) lines.push(`Then add this row at the end of the table in ${log}, with today's date and a one-line summary. ${REJECTING}`, REVIEWER_ROW, ...newLog);
    lines.push('Do not commit or push.');
  } else {
    lines.push(...changeLines(changes));
    if (log !== null) lines.push(`If ${log} exists, read the last review in it. If that review rejected the work, fix what it names.`);
    lines.push(skill === 'runit' ? `First implement it. ${BUILD}` : BUILD);
    lines.push(`Set the spec's status to "${inProgress}" when you start and "${implemented}" when you finish.`);
    if (log !== null) {
      const when = skill === 'runit' ? 'When the implementation is finished' : 'When you finish';
      lines.push(`${when}, add this row at the end of the table in ${log}, with today's date and a one-line summary:`, IMPLEMENTER_ROW, ...newLog);
    }
    if (skill === 'runit') {
      const review = `Then review it separately, preferably with an agent that has a fresh context. ${CHECK} The review fixes nothing.`;
      lines.push(log === null ? review : `${review} After each review add this row to the same table. ${REJECTING}`);
      if (log !== null) lines.push(REVIEWER_ROW);
      const again = log === null ? `set "${implemented}" and review again` : `set "${implemented}", add the implementer row again and review again`;
      lines.push(`If something is not met, set the status to "${inProgress}", fix it, ${again}, until all are met. Then set the status to "${done}".`);
      lines.push('Do not commit or push. Report what you changed, the test and review results and anything left undone.');
    } else lines.push('Do not commit or push. Report what you changed, the test results and anything left undone.');
  }

  const where = log === null ? 'in your report' : 'in the log';
  if (input.mode === 'critical') {
    lines.push(`Ask me only about critical decisions: contradictory requirements, loss of data, a new dependency, or a missing fact that changes behaviour. Decide the rest and record your decisions ${where}.`);
  } else if (input.mode === 'autonomous') {
    lines.push(`Do not ask questions${writeSpec ? ' except for that approval' : ''}; decide and record your decisions ${where}.`);
  }
  return lines.join('\n');
}
