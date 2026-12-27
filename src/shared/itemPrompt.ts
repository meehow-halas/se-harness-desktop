// The texts "Plan it" inserts for a parked item (116), and how the app recognises them when they are submitted. Pure.
// The item is named on the first line: `backlog item `<path>``, then in a seh directory ``for project `<name>` ``. The seh
// text holds no quotes, which omp drops from a command's arguments, and stays short: Claude Code folds a long paste.

export type ItemMode = 'interactive' | 'critical' | 'autonomous';

// The longest seh text Claude Code still takes as a command (measured with 2.1.357).
export const ITEM_COMMAND_LIMIT = 790;

export interface ItemCommandInput {
  prefix: string;
  path: string;
  // The chosen project, in a seh directory only.
  project: string | null;
  // With `artifacts`, for an item outside the project's task directory: seh commits no path outside it.
  noCommit: boolean;
  mode: ItemMode;
}

const named = (path: string, project: string | null): string => `backlog item \`${path}\`${project === null ? '' : ` for project \`${project}\``}`;

const CLOSE =
  'add `- YYYY-MM-DD: moved to plan <key>` (today, the key of each spec) at the end of its history section, in any language (only if none, add `## History`); move the file to the `docs/archive/backlog/` beside its `docs/backlog/`, adding -2, -3 to a taken name, overwriting nothing.';

export function itemCommandText({ prefix, path, project, noCommit, mode }: ItemCommandInput): string {
  const text = [
    `/${prefix}planit Plan a new task from the ${named(path, project)}.`,
    `Then, after all its specs are saved, close the item: ${CLOSE}`,
    ...(noCommit ? ['Do not pass the old or new item path to the commit of the spec.'] : []),
    'End with each spec key and whether the move is committed.',
  ].join(' ');
  return mode === 'interactive' ? text : `${text}\nMode: ${mode}`;
}

export interface ItemPromptInput {
  path: string;
  // In a seh directory: the project, its repository and its task directory.
  seh: { project: string; repository: string; taskDir: string } | null;
  // Where the new spec goes, and where finished ones are kept.
  features: string;
  archived: string;
  // The configured first status.
  status: string;
  mode: ItemMode;
}

export function itemPlainText({ path, seh, features, archived, status, mode }: ItemPromptInput): string {
  const lines = [`Write a spec from the ${named(path, seh?.project ?? null)}.`];
  if (seh !== null) lines.push(`The repository of project ${seh.project} is ${seh.repository} and its task directory is ${seh.taskDir}.`);
  lines.push(
    `Read the item. Write the spec in ${features} as <number>-<slug>.feature.md. Number it with three digits, from 001, after the highest number there and in ${archived}, and check the number again just before you write the file.`,
    `Give it id, title, status (${status}) and type in the frontmatter, then an abstract, requirements and acceptance criteria.`,
    'If the item holds several separate tasks, write one spec for each.',
  );
  if (mode === 'interactive') lines.push('Show me each spec and get my approval before you write it.');
  lines.push(
    `Then close the item, once every spec from it is saved: ${CLOSE}`,
    'Implement nothing. Do not commit or push. End with the key of each spec and whether the move of the item is committed.',
  );
  if (mode === 'critical') {
    lines.push('Ask me only about critical decisions: contradictory requirements, loss of data, a new dependency, or a missing fact that changes behaviour. Decide the rest and record your decisions in the spec.');
  } else if (mode === 'autonomous') lines.push('Do not ask questions; decide and record your decisions in the spec.');
  return lines.join('\n');
}

export interface SubmittedItem {
  // As the first line writes it: relative to where the agent works, or absolute.
  path: string;
  project: string | null;
  // The skill prefix of a seh command; null for a plain prompt.
  prefix: string | null;
}

const COMMAND_LINE = /^\/(\S*)planit Plan a new task from the backlog item `([^`]+)`(?: for project `([^`]+)`)?\./;
const PLAIN_LINE = /^Write a spec from the backlog item `([^`]+)`(?: for project `([^`]+)`)?\.$/;

// The item a submitted first line names; null for any other line.
export function submittedItem(line: string): SubmittedItem | null {
  const command = COMMAND_LINE.exec(line);
  if (command !== null) return { prefix: command[1], path: command[2], project: command[3] ?? null };
  const plain = PLAIN_LINE.exec(line);
  return plain === null ? null : { prefix: null, path: plain[1], project: plain[2] ?? null };
}
