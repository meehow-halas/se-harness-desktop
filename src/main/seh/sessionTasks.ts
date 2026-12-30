import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { isSehSkill, type SehItemSessionDto, type SehPlain, type SehSkill, type SehSnapshotDto, type SehTaskDto, type SehTaskSessionDto } from '../../shared/sehTasks';
import { submittedItem, type SubmittedItem } from '../../shared/itemPrompt';
import { relativeUnder } from '../../shared/revealPath';
import { isTaskKey } from '../../shared/frontMatter';
import { leadingReference, resolveReference } from '../../shared/fileReference';
import { leadingShellPath } from '../../shared/shellQuote';
import type { Db } from '../db/database';
import { cutName, firstPromptLine, TASK_NAME_MAX_LENGTH } from '../sessions/sessionName';
import type { SessionStore } from '../sessions/sessionStore';
import { itemAt, itemOfPrompt, type PlannedItem } from './sehItems';
import { readSehRepo, readSehSnapshot } from './sehProject';

// Session names from seh tasks and which sessions worked on a task (100), and the same for parked items (116).

const SKILL_WORD: Record<SehSkill, string> = { runit: 'Run', doit: 'Do', checkit: 'Check', planit: 'Plan' };
const COMMAND = /^\/(\S+)\s+(\S+)/;
// The line "Insert prompt" gives for a prompt kept in the tracker (101).
const TRACKER_LINE = /^Read the implementation prompt of (\S+) \(.*\/(?:jira|ado)'? get \1\)$/;
// The same line in a seh directory (114): the project and the key, each said twice.
const SEH_TRACKER_LINE = /^Read the implementation prompt of ([^\s/]+)\/(\S+) \(.*\/(?:jira|ado)'? --project \1 get \2\)$/;
// The first lines of the plain prompts of a project without seh (109).
const PLAIN_LINES: readonly (readonly [RegExp, SehSkill])[] = [
  [/^Implement task (.+)\.$/, 'doit'],
  [/^Review task (.+) against its spec\.$/, 'checkit'],
  [/^Complete task (.+) from implementation to review\.$/, 'runit'],
  [/^Write the spec of task (.+)\.$/, 'planit'],
];
const PROMPT_FILE = /^docs\/(?:archive\/)?prompt\/([^/]+)\.prompt\.md$/;

// "Run 100 <title>", "Run ABC-7 <title>", or without a skill (a prompt path) "100 <title>".
// `project`: said in a seh directory with several projects, first, so it survives truncation (112).
export function taskSessionName(skill: SehSkill | null, task: Pick<SehTaskDto, 'key' | 'title' | 'tracker'>, project: string | null = null): string {
  const id = task.tracker?.key ?? /^\d+/.exec(task.key)?.[0] ?? null;
  // The basename already says what a missing number or title would.
  const own = id === null || (task.title === null && task.tracker === null) ? task.key : [id, task.title].filter(Boolean).join(' ');
  const label = project === null ? own : `${project}/${own}`;
  return cutName(skill === null ? label : `${SKILL_WORD[skill]} ${label}`, TASK_NAME_MAX_LENGTH);
}

export interface PromptTask {
  root: string;
  task: SehTaskDto;
  // null: the prompt starts with the task's prompt path.
  skill: SehSkill | null;
  // In a seh directory (112); `several`: its registry has more than one project.
  seh?: { dir: string; project: string; several: boolean };
}

// A registered project of a seh directory, as a prompt is matched against it (112).
export interface SehPromptProject {
  name: string;
  prefix: string;
  plain: SehPlain['reason'] | null;
  // Its task directory, and its repository.
  root: string;
  dir: string;
  tasks: SehTaskDto[];
}

export interface SehPrompts {
  sehDir: string;
  projects: SehPromptProject[];
}

// A bare key that more than one project holds.
export interface AmbiguousKey {
  key: string;
  projects: string[];
}

// Whether a prompt can name a task at all, read from its text alone: the project is read only then.
function candidate(prompt: string): { item: SubmittedItem } | { plain: { skill: SehSkill; key: string } } | { command: { name: string; key: string; rest: string[] } } | { file: string } | { line: string; qualified?: true } | null {
  const line = firstPromptLine(prompt);
  if (line === null) return null;
  const item = submittedItem(line);
  if (item !== null) return { item };
  for (const [form, skill] of PLAIN_LINES) {
    const key = form.exec(line)?.[1];
    if (key !== undefined) return { plain: { skill, key } };
  }
  const inserted = TRACKER_LINE.exec(line);
  if (inserted !== null) return { line: inserted[1] };
  const named = SEH_TRACKER_LINE.exec(line);
  if (named !== null) return { line: `${named[1]}/${named[2]}`, qualified: true };
  // The forms sehd inserts: an `@` reference (105) or a plain absolute path.
  const file = leadingReference(line) ?? leadingShellPath(line);
  if (file !== null && file.endsWith('.prompt.md')) return { file };
  const command = COMMAND.exec(line);
  return command === null ? null : { command: { name: command[1], key: command[2], rest: line.slice(command[0].length).split(/[\s,]+/).filter(Boolean) } };
}

async function realFile(file: string): Promise<string | null> {
  try {
    return await realpath(file);
  } catch {
    return null;
  }
}

type ReadSnapshot = (directory: string) => Promise<SehSnapshotDto>;

const isSkillCommand = (name: string): boolean => /(runit|doit|checkit|planit)$/.test(name);

// The task whose prompt file `file` (resolved) is, among those of one project.
async function taskOfFile(file: string, root: string, repo: string, tasks: readonly SehTaskDto[]): Promise<SehTaskDto | null> {
  const places = [{ root, key: null as string | null }, ...(await readSehRepo(repo)).worktrees.map((w) => ({ root: w.root, key: w.name }))];
  for (const place of places) {
    const key = PROMPT_FILE.exec(relativeUnder(place.root, file) ?? '')?.[1];
    if (key === undefined || (place.key !== null && place.key !== key)) continue;
    const task = tasks.find((t) => t.key === key);
    if (task !== undefined) return task;
  }
  return null;
}

// The task a prompt is about in a seh directory (112): `<project>/<key>`, or a bare key that one project holds. A bare
// key that several hold is told apart by nothing: it is given back, for a prompt that is a task command or prompt.
export async function sehTaskOfPrompt(seh: SehPrompts, prompt: string, cwd: string | null): Promise<{ found: PromptTask | null; ambiguous: AmbiguousKey[] }> {
  const none = { found: null, ambiguous: [] };
  const read = candidate(prompt);
  if (read === null || 'item' in read || ('command' in read && !isSkillCommand(read.command.name))) return none;
  const taskIn = (project: SehPromptProject, task: SehTaskDto, skill: SehSkill | null): PromptTask => ({
    root: project.root,
    task,
    skill,
    seh: { dir: seh.sehDir, project: project.name, several: seh.projects.length > 1 },
  });
  if ('file' in read) {
    const named = resolveReference(read.file, cwd);
    const file = named === null ? null : await realFile(named);
    if (file === null) return none;
    for (const project of seh.projects) {
      const task = await taskOfFile(file, project.root, project.dir, project.tasks);
      if (task !== null) return { found: taskIn(project, task, null), ambiguous: [] };
    }
    return none;
  }
  // The skill a project's form of this prompt runs; undefined when it is no such prompt for that project.
  const skillFor = (project: SehPromptProject): SehSkill | null | undefined => {
    if ('line' in read) return null;
    // A plain prompt counts only where seh is not present; without a config there is no seh command either.
    if ('plain' in read) return project.plain === null ? undefined : read.plain.skill;
    if (project.plain !== null && project.plain !== 'not-installed') return undefined;
    const { name } = read.command;
    const skill = name.startsWith(project.prefix) ? name.slice(project.prefix.length) : '';
    return isSehSkill(skill) ? skill : undefined;
  };
  const holdersOf = (typed: string) => {
    const slash = typed.indexOf('/');
    const key = typed.slice(slash + 1);
    const pool = slash < 0 ? seh.projects : seh.projects.filter((p) => p.name === typed.slice(0, slash));
    return pool.flatMap((project) => {
      const task = project.tasks.find((t) => isTaskKey(t, key));
      return task === undefined ? [] : [{ project, task }];
    });
  };
  const typed = 'plain' in read ? read.plain.key : 'command' in read ? read.command.key : read.line;
  // A command can name several tasks: each ambiguous one is said.
  const keys = 'command' in read ? [...new Set([typed, ...read.command.rest])] : [typed];
  const ambiguous = keys.flatMap((key): AmbiguousKey[] => {
    const holders = key.includes('/') ? [] : holdersOf(key);
    return holders.length > 1 && !('line' in read) && holders.some((h) => skillFor(h.project) !== undefined) ? [{ key, projects: holders.map((h) => h.project.name) }] : [];
  });
  const holders = holdersOf(typed);
  const skill = holders.length === 1 ? skillFor(holders[0].project) : undefined;
  return { found: skill === undefined ? null : taskIn(holders[0].project, holders[0].task, skill), ambiguous };
}

// The known task a submitted prompt is about: a runit, doit, checkit or planit command on its first line, or the prompt path of a
// task in the seh directory or in that task's worktree. null for anything else. `directory` is the session's; `cwd` is where
// the harness worked when it took the prompt, the base of a relative reference (null: not reported).
export async function taskOfPrompt(directory: string, prompt: string, cwd: string | null, read: ReadSnapshot = readSehSnapshot): Promise<PromptTask | null> {
  const found = candidate(prompt);
  if (found === null || 'item' in found) return null;
  let named: string | null = null;
  if ('file' in found) {
    named = resolveReference(found.file, cwd);
    if (named === null) return null;
  }
  if ('command' in found && !isSkillCommand(found.command.name)) return null;
  const snapshot = await read(directory);
  if (snapshot.state !== 'ok') return null;
  const { root, prefix, tasks } = snapshot;
  if ('line' in found) {
    // A line that names a project is one of a seh directory only.
    if (found.qualified) return null;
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
  const task = await taskOfFile(file, root, root, tasks);
  return task === null ? null : { root, task, skill: null };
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

  // The running, not archived sessions linked under these directories, oldest first.
  private running(roots: readonly string[]): (SehTaskSessionDto & { folder: string })[] {
    return this.db
      .prepare(
        `SELECT t.seh_root AS folder, t.task_key AS taskKey, s.id, s.name, s.workspace_id AS workspaceId, w.name AS workspaceName, w.project_id AS projectId
           FROM session_tasks t
           JOIN sessions s ON s.id = t.session_id
           JOIN workspaces w ON w.id = s.workspace_id
          WHERE t.seh_root IN (${roots.map(() => '?').join(', ')}) AND s.status = 'running' AND s.deleted_at IS NULL AND w.deleted_at IS NULL
          ORDER BY s.created_at, s.id`,
      )
      .all(...roots) as (SehTaskSessionDto & { folder: string })[];
  }

  // The sessions of the items in these backlog folders (116). An item's link is kept like a task's, under its folder and
  // by its file name; equal file names in two backlogs are two items.
  openItemSessions(...folders: string[]): SehItemSessionDto[] {
    return this.running(folders).map(({ taskKey, folder, ...session }) => ({ ...session, item: path.join(folder, taskKey) }));
  }

  // The sessions of a seh project's tasks. A project of a seh directory has its links under more than one directory,
  // because its files can move (112).
  openSessions(...roots: string[]): SehTaskSessionDto[] {
    const rows = this.running(roots).map(({ folder: _folder, ...session }) => session);
    return [...new Map(rows.map((r) => [`${r.id}\0${r.taskKey}`, r])).values()];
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
  // A seh directory (112): its projects, for a directory inside one; null elsewhere.
  seh?(directory: string): Promise<SehPrompts | null>;
  // A prompt named a bare key that several projects hold.
  ambiguous?(sessionId: string, keys: AmbiguousKey[]): void;
  // The seh project a new session starts with, and the one a session shows.
  startsWith?(sessionId: string, sehDir: string, project: string): void;
  shownBy?(sessionId: string, sehDir: string): string | null;
}

export interface NamedTask {
  sehDir: string;
  project: string;
  key: string;
}

export class SessionTasks {
  // A session's opening and prompts are handled in the order they came.
  private readonly queues = new Map<string, Promise<void>>();
  // The task each session last named, in a seh directory (112); not kept over a restart.
  private readonly named = new Map<string, NamedTask>();
  // omp reports one prompt twice: the message about it is said once.
  private readonly said = new Map<string, { prompt: string; at: number }>();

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
  opened(sessionId: string, skill: SehSkill, taskKey: string, project?: string): Promise<void> {
    return this.enqueue(sessionId, () => this.handleOpened(sessionId, skill, taskKey, project));
  }

  namedBy(sessionId: string): NamedTask | null {
    return this.named.get(sessionId) ?? null;
  }

  // A session an agent started (112): it starts with the project of the task its prompt names, else with its parent's.
  async startedBy(childId: string, callerId: string, prompt: string): Promise<void> {
    const directory = this.deps.directoryOf(childId);
    const seh = directory === null ? null : ((await this.deps.seh?.(directory)) ?? null);
    if (seh === null) return;
    const { found } = await sehTaskOfPrompt(seh, prompt, directory);
    const project = found?.seh?.project ?? this.deps.shownBy?.(callerId, seh.sehDir) ?? null;
    if (project !== null) this.deps.startsWith?.(childId, seh.sehDir, project);
  }

  private enqueue(sessionId: string, work: () => Promise<void>): Promise<void> {
    const before = this.queues.get(sessionId) ?? Promise.resolve();
    const run = before.then(work).catch((err: unknown) => console.warn(`Could not name ${sessionId} from its task:`, err));
    this.queues.set(sessionId, run);
    return run.finally(() => {
      if (this.queues.get(sessionId) === run) this.queues.delete(sessionId);
    });
  }

  // A session was opened from a parked item: its name and link, and in a seh directory its project (116).
  openedItem(sessionId: string, file: string, project: string | null): Promise<void> {
    return this.enqueue(sessionId, async () => {
      const directory = this.deps.directoryOf(sessionId);
      if (directory === null) return;
      const item = await itemAt(directory, file, project);
      if (item === null) return;
      if (item.seh !== null) this.deps.startsWith?.(sessionId, item.seh.dir, item.seh.project);
      if (this.applyItem(sessionId, item)) this.deps.changed();
    });
  }

  // Never names a task, so no notice about one comes or goes (116).
  private applyItem(sessionId: string, { folder, fileName, title, seh }: PlannedItem): boolean {
    const name = cutName(`Plan ${seh?.several ? `${seh.project}/` : ''}${title}`, TASK_NAME_MAX_LENGTH);
    const linked = this.deps.links.link(sessionId, folder, fileName, this.deps.now?.() ?? new Date().toISOString());
    const named = this.deps.names.setCommandName(sessionId, name);
    return named || linked;
  }

  private async handle(sessionId: string, prompt: string, cwd: string | null): Promise<void> {
    const directory = this.deps.directoryOf(sessionId);
    const read = candidate(prompt);
    if (directory !== null && read !== null && 'item' in read) {
      const item = await itemOfPrompt(directory, read.item, cwd).catch(() => null);
      if (item === null ? this.deps.autoName(sessionId, prompt) : this.applyItem(sessionId, item)) this.deps.changed();
      return;
    }
    let found: PromptTask | null = null;
    if (directory !== null && read !== null && !('command' in read && !isSkillCommand(read.command.name))) {
      const seh = (await this.deps.seh?.(directory).catch(() => null)) ?? null;
      if (seh === null) found = await taskOfPrompt(directory, prompt, cwd, this.deps.snapshot).catch(() => null);
      else {
        // A project that cannot be read leaves the prompt to the automatic name, as in an ordinary project.
        const result = await sehTaskOfPrompt(seh, prompt, cwd).catch(() => ({ found: null, ambiguous: [] }));
        found = result.found;
        if (result.ambiguous.length > 0) {
          this.sayAmbiguous(sessionId, prompt, result.ambiguous);
          // Nothing is linked or named for such a prompt.
          if (found === null) return;
        }
      }
    }
    const changed = found === null ? this.deps.autoName(sessionId, prompt) : this.apply(sessionId, found);
    if (changed) this.deps.changed();
  }

  private sayAmbiguous(sessionId: string, prompt: string, keys: AmbiguousKey[]): void {
    const at = Date.now();
    const last = this.said.get(sessionId);
    this.said.set(sessionId, { prompt, at });
    if (last === undefined || last.prompt !== prompt || at - last.at > 2000) this.deps.ambiguous?.(sessionId, keys);
  }

  private async handleOpened(sessionId: string, skill: SehSkill, taskKey: string, project?: string): Promise<void> {
    const directory = this.deps.directoryOf(sessionId);
    if (directory === null) return;
    const seh = (await this.deps.seh?.(directory)) ?? null;
    // In a seh directory a task is one of a project, and no tracker is read.
    if (seh !== null && project === undefined) return;
    let found: PromptTask | null = null;
    if (seh !== null && project !== undefined) {
      // The session starts with its task's project, also when the task cannot be read any more.
      this.deps.startsWith?.(sessionId, seh.sehDir, project);
      const of = seh.projects.find((p) => p.name === project);
      const task = of?.tasks.find((t) => t.key === taskKey);
      if (of !== undefined && task !== undefined) found = { root: of.root, task, skill, seh: { dir: seh.sehDir, project, several: seh.projects.length > 1 } };
    } else {
      const snapshot = await (this.deps.snapshot ?? readSehSnapshot)(directory);
      const task = snapshot.state === 'ok' ? snapshot.tasks.find((t) => t.key === taskKey) : undefined;
      if (snapshot.state === 'ok' && task !== undefined) found = { root: snapshot.root, task, skill };
    }
    if (found !== null && this.apply(sessionId, found)) this.deps.changed();
  }

  private apply(sessionId: string, { root, task, skill, seh }: PromptTask): boolean {
    const name = taskSessionName(skill, task, seh?.several ? seh.project : null);
    const linked = this.deps.links.link(sessionId, root, task.key, this.deps.now?.() ?? new Date().toISOString());
    // A command replaces an automatic name, a prompt path only the default one.
    const named = skill === null ? this.deps.names.setAutoName(sessionId, name) : this.deps.names.setCommandName(sessionId, name);
    let moved = false;
    if (seh !== undefined) {
      const last = this.named.get(sessionId);
      moved = last?.sehDir !== seh.dir || last.project !== seh.project || last.key !== task.key;
      this.named.set(sessionId, { sehDir: seh.dir, project: seh.project, key: task.key });
    }
    return named || linked || moved;
  }

  sessionsOf(...roots: string[]): SehTaskSessionDto[] {
    return this.deps.links.openSessions(...roots);
  }

  itemSessionsOf(...folders: string[]): SehItemSessionDto[] {
    return this.deps.links.openItemSessions(...folders);
  }
}
