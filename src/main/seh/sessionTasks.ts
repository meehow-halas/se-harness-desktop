import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { isSehSkill, type SehSkill, type SehSnapshotDto, type SehTaskDto, type SehTaskSessionDto } from '../../shared/sehTasks';
import { relativeUnder } from '../../shared/revealPath';
import { leadingReference, resolveReference } from '../../shared/fileReference';
import { leadingShellPath } from '../../shared/shellQuote';
import type { Db } from '../db/database';
import { cutName, firstPromptLine, TASK_NAME_MAX_LENGTH } from '../sessions/sessionName';
import type { SessionStore } from '../sessions/sessionStore';
import { isTaskKey, readSehRepo, readSehSnapshot } from './sehProject';

// Session names from seh tasks and which sessions worked on a task (100).

const SKILL_WORD: Record<SehSkill, string> = { runit: 'Run', doit: 'Do', checkit: 'Check' };
const COMMAND = /^\/(\S+)\s+(\S+)/;
// The line "Insert prompt" gives for a prompt kept in the tracker (101).
const TRACKER_LINE = /^Read the implementation prompt of (\S+) \(.*\/(?:jira|ado)'? get \1\)$/;
// The first lines of the plain prompts of a project without seh (109).
const PLAIN_LINES: readonly (readonly [RegExp, SehSkill])[] = [
  [/^Implement task (.+)\.$/, 'doit'],
  [/^Review task (.+) against its spec\.$/, 'checkit'],
  [/^Complete task (.+) from implementation to review\.$/, 'runit'],
];
const PROMPT_FILE = /^docs\/(?:archive\/)?prompt\/([^/]+)\.prompt\.md$/;

// "Run 100 <title>", "Run ABC-7 <title>", or without a skill (a prompt path) "100 <title>".
export function taskSessionName(skill: SehSkill | null, task: Pick<SehTaskDto, 'key' | 'title' | 'tracker'>): string {
  const id = task.tracker?.key ?? /^\d+/.exec(task.key)?.[0] ?? null;
  // The basename already says what a missing number or title would.
  const label = id === null || (task.title === null && task.tracker === null) ? task.key : [id, task.title].filter(Boolean).join(' ');
  return cutName(skill === null ? label : `${SKILL_WORD[skill]} ${label}`, TASK_NAME_MAX_LENGTH);
}

export interface PromptTask {
  root: string;
  task: SehTaskDto;
  // null: the prompt starts with the task's prompt path.
  skill: SehSkill | null;
}

// Whether a prompt can name a task at all, read from its text alone: the project is read only then.
function candidate(prompt: string): { plain: { skill: SehSkill; key: string } } | { command: { name: string; key: string } } | { file: string } | { line: string } | null {
  const line = firstPromptLine(prompt);
  if (line === null) return null;
  for (const [form, skill] of PLAIN_LINES) {
    const key = form.exec(line)?.[1];
    if (key !== undefined) return { plain: { skill, key } };
  }
  const inserted = TRACKER_LINE.exec(line);
  if (inserted !== null) return { line: inserted[1] };
  // The forms sehd inserts: an `@` reference (105) or a plain absolute path.
  const file = leadingReference(line) ?? leadingShellPath(line);
  if (file !== null && file.endsWith('.prompt.md')) return { file };
  const command = COMMAND.exec(line);
  return command === null ? null : { command: { name: command[1], key: command[2] } };
}

async function realFile(file: string): Promise<string | null> {
  try {
    return await realpath(file);
  } catch {
    return null;
  }
}

type ReadSnapshot = (directory: string) => Promise<SehSnapshotDto>;

// The known task a submitted prompt is about: a runit, doit or checkit command on its first line, or the prompt path of a
// task in the seh directory or in that task's worktree. null for anything else. `directory` is the session's; `cwd` is where
// the harness worked when it took the prompt, the base of a relative reference (null: not reported).
export async function taskOfPrompt(directory: string, prompt: string, cwd: string | null, read: ReadSnapshot = readSehSnapshot): Promise<PromptTask | null> {
  const found = candidate(prompt);
  if (found === null) return null;
  let named: string | null = null;
  if ('file' in found) {
    named = resolveReference(found.file, cwd);
    if (named === null) return null;
  }
  if ('command' in found && !/(runit|doit|checkit)$/.test(found.command.name)) return null;
  const snapshot = await read(directory);
  if (snapshot.state !== 'ok') return null;
  const { root, prefix, tasks } = snapshot;
  if ('line' in found) {
    const task = tasks.find((t) => isTaskKey(t, found.line));
    return task === undefined ? null : { root, task, skill: null };
  }
  if ('plain' in found) {
    // Only where seh is not present: elsewhere the line is an ordinary prompt.
    const task = snapshot.plain === undefined ? undefined : tasks.find((t) => isTaskKey(t, found.plain.key));
    return task === undefined ? null : { root, task, skill: found.plain.skill };
  }
  if ('command' in found) {
    const { name, key } = found.command;
    // Without a config there is no seh here, so no seh command either.
    if (snapshot.plain !== undefined && snapshot.plain.reason !== 'not-installed') return null;
    const skill = name.startsWith(prefix) ? name.slice(prefix.length) : '';
    const task = tasks.find((t) => isTaskKey(t, key));
    return isSehSkill(skill) && task !== undefined ? { root, task, skill } : null;
  }
  const file = named === null ? null : await realFile(named);
  if (file === null) return null;
  const places = [{ root, key: null as string | null }, ...(await readSehRepo(root)).worktrees.map((w) => ({ root: w.root, key: w.name }))];
  for (const place of places) {
    const key = PROMPT_FILE.exec(relativeUnder(place.root, file) ?? '')?.[1];
    if (key === undefined || (place.key !== null && place.key !== key)) continue;
    const task = tasks.find((t) => t.key === key);
    if (task !== undefined) return { root, task, skill: null };
  }
  return null;
}

export class SessionTaskStore {
  constructor(private readonly db: Db) {}

  // True when the session was not linked to the task yet.
  link(sessionId: string, root: string, taskKey: string, at: string): boolean {
    return (
      this.db
        .prepare('INSERT OR IGNORE INTO session_tasks (session_id, seh_root, task_key, created_at) VALUES (?, ?, ?, ?)')
        .run(sessionId, root, taskKey, at).changes === 1
    );
  }

  // The tasks a session worked on.
  linksOf(sessionId: string): { root: string; taskKey: string }[] {
    return this.db.prepare('SELECT seh_root AS root, task_key AS taskKey FROM session_tasks WHERE session_id = ?').all(sessionId) as { root: string; taskKey: string }[];
  }

  // The running, not archived sessions of a seh project's tasks, oldest first.
  openSessions(root: string): SehTaskSessionDto[] {
    return this.db
      .prepare(
        `SELECT t.task_key AS taskKey, s.id, s.name, s.workspace_id AS workspaceId, w.name AS workspaceName, w.project_id AS projectId
           FROM session_tasks t
           JOIN sessions s ON s.id = t.session_id
           JOIN workspaces w ON w.id = s.workspace_id
          WHERE t.seh_root = ? AND s.status = 'running' AND s.deleted_at IS NULL AND w.deleted_at IS NULL
          ORDER BY s.created_at, s.id`,
      )
      .all(root) as SehTaskSessionDto[];
  }
}

export interface SessionTasksDeps {
  links: SessionTaskStore;
  names: Pick<SessionStore, 'setAutoName' | 'setCommandName'>;
  // The automatic name from an ordinary prompt (021).
  autoName(sessionId: string, prompt: string): boolean;
  directoryOf(sessionId: string): string | null;
  // A session name or a task's sessions changed.
  changed(): void;
  // The project with what was read from its tracker (101): its titles and the tasks opened by key.
  snapshot?: ReadSnapshot;
  now?(): string;
}

export class SessionTasks {
  // A session's opening and prompts are handled in the order they came.
  private readonly queues = new Map<string, Promise<void>>();

  constructor(private readonly deps: SessionTasksDeps) {}

  // A prompt was submitted in a session: a seh command or prompt path of a known task names it and links it to the task;
  // any other prompt names it as before (021). `cwd`: the directory the harness reported with this prompt.
  onPrompt(sessionId: string, prompt: string, cwd: string | null = null): Promise<void> {
    if (!this.queues.has(sessionId) && candidate(prompt) === null) {
      if (this.deps.autoName(sessionId, prompt)) this.deps.changed();
      return Promise.resolve();
    }
    return this.enqueue(sessionId, () => this.handle(sessionId, prompt, cwd));
  }

  // A session was opened from a task's action: it has the task's name before anything is submitted.
  opened(sessionId: string, skill: SehSkill, taskKey: string): Promise<void> {
    return this.enqueue(sessionId, () => this.handleOpened(sessionId, skill, taskKey));
  }

  private enqueue(sessionId: string, work: () => Promise<void>): Promise<void> {
    const before = this.queues.get(sessionId) ?? Promise.resolve();
    const run = before.then(work).catch((err: unknown) => console.warn(`Could not name ${sessionId} from its task:`, err));
    this.queues.set(sessionId, run);
    return run.finally(() => {
      if (this.queues.get(sessionId) === run) this.queues.delete(sessionId);
    });
  }

  private async handle(sessionId: string, prompt: string, cwd: string | null): Promise<void> {
    const directory = this.deps.directoryOf(sessionId);
    const found = directory === null ? null : await taskOfPrompt(directory, prompt, cwd, this.deps.snapshot).catch(() => null);
    const changed = found === null ? this.deps.autoName(sessionId, prompt) : this.apply(sessionId, found);
    if (changed) this.deps.changed();
  }

  private async handleOpened(sessionId: string, skill: SehSkill, taskKey: string): Promise<void> {
    const directory = this.deps.directoryOf(sessionId);
    if (directory === null) return;
    const snapshot = await (this.deps.snapshot ?? readSehSnapshot)(directory);
    if (snapshot.state !== 'ok') return;
    const task = snapshot.tasks.find((t) => t.key === taskKey);
    if (task !== undefined && this.apply(sessionId, { root: snapshot.root, task, skill })) this.deps.changed();
  }

  private apply(sessionId: string, { root, task, skill }: PromptTask): boolean {
    const name = taskSessionName(skill, task);
    const linked = this.deps.links.link(sessionId, root, task.key, this.deps.now?.() ?? new Date().toISOString());
    // A command replaces an automatic name, a prompt path only the default one.
    const named = skill === null ? this.deps.names.setAutoName(sessionId, name) : this.deps.names.setCommandName(sessionId, name);
    return named || linked;
  }

  sessionsOf(root: string): SehTaskSessionDto[] {
    return this.deps.links.openSessions(root);
  }
}
