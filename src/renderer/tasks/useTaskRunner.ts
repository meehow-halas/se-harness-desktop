import { useRef, useState } from 'react';
import type { HarnessProfileDto, SessionDto, SessionStartDto, WorkspaceDto } from '../../shared/api';
import { ITEM_COMMAND_LIMIT, itemCommandText, itemPlainText } from '../../shared/itemPrompt';
import type { SehItemDto, SehSkill, SehSnapshotDto, SehTaskDto } from '../../shared/sehTasks';
import type { ItemRun } from './ItemActions';
import { STRINGS } from '../projects/strings';
import { quickStartFor } from '../sessions/quickStart';
import { viewportCells } from '../sessions/viewportCells';
import { useToasts } from '../ui/Toasts';
import { plainPrompt, planPrompt, promptFiles } from './plainPrompt';
import type { TaskRun } from './TaskActions';
import { commandInMessage, commandText, type TaskMode } from './taskRules';

// What running a task action needs from the view that holds the sessions.
export interface TaskRunnerView {
  openSessionId: string | null;
  // The harness profile of the open session (116).
  openSessionProfileId: string | null;
  // The workspaces already read; the chosen one is read again from `listProjectId` when it is not among them.
  knownWorkspaces: () => WorkspaceDto[];
  listProjectId: string | null;
  profiles: HarnessProfileDto[];
  profileName: (id: string) => string;
  // Starts a session and opens its view; null after a refused start, which it reports itself.
  startAndShow: (ws: WorkspaceDto, input: SessionStartDto) => Promise<SessionDto | null>;
  showStartFailure: (ws: WorkspaceDto, reason: string) => void;
  showHarness: (sessionId: string) => void;
  announce: (text: string) => void;
}

// The text an action inserts: a seh command, or without seh a plain prompt (109).
interface Inserted {
  text: string;
  // Set for a plain prompt.
  taskKey: string | null;
}

type Snapshot = Extract<SehSnapshotDto, { state: 'ok' }>;

// The seh directory and project of the task (112).
export type TaskSeh = Pick<NonNullable<Snapshot['seh']>, 'dir' | 'projectDir'> & { project: string };

// The plain prompt for a session: its paths are those the session's harness can open.
async function plainText(snapshot: Snapshot, task: SehTaskDto, skill: SehSkill, mode: TaskMode, sessionId: string, seh?: TaskSeh): Promise<string> {
  const files = promptFiles(snapshot.root, task, seh !== undefined && seh.projectDir !== snapshot.root);
  // In a seh directory the task files and the code are in different places, so the code directory is always named (112).
  const codeDir = task.worktree?.dir ?? seh?.projectDir ?? null;
  const absolute = [files.spec, ...(files.prompt === null ? [] : [files.prompt]), ...(files.log === null ? [] : [files.log]), ...(seh === undefined || codeDir === null ? [] : [codeDir])];
  const [spec, ...rest] = await window.seh.sessions.promptPaths(sessionId, absolute).catch(() => absolute);
  const input = {
    key: seh === undefined ? task.key : `${seh.project}/${task.key}`,
    mode,
    statuses: snapshot.groups,
    spec,
    prompt: files.prompt === null ? null : (rest.shift() ?? null),
    log: files.log === null ? null : (rest.shift() ?? null),
    workIn: seh === undefined ? codeDir : (rest.shift() ?? null),
  };
  if (skill === 'planit') return planPrompt(input);
  return plainPrompt({ ...input, skill, hasSpec: task.docs.spec.state !== 'missing', changes: task.changes });
}

// The text "Plan it" inserts for a session (116): its paths are those the session's harness can open.
async function itemText(snapshot: Snapshot, item: SehItemDto, mode: TaskMode, sessionId: string): Promise<string> {
  const { seh, root } = snapshot;
  const project = seh?.project ?? null;
  const absolute = [item.absolutePath, ...(snapshot.plain === undefined ? [] : [`${root}/docs/features`, `${root}/docs/archive/features`, ...(seh === undefined ? [] : [seh.projectDir, root])])];
  const [path, features, archived, repository, taskDir] = await window.seh.sessions.promptPaths(sessionId, absolute).catch(() => absolute);
  if (snapshot.plain === undefined) {
    return itemCommandText({ prefix: snapshot.prefix, path, project, noCommit: seh?.artifacts === true && item.outsideTaskDir === true, mode });
  }
  return itemPlainText({ path, seh: project === null ? null : { project, repository, taskDir }, features, archived, status: snapshot.groups[0] ?? 'todo', mode });
}

const startingItemKey = (item: SehItemDto): string => `item\n${item.realPath}`;

const startingTaskKey = (sehRoot: string, taskKey: string): string => `${sehRoot}\n${taskKey}`;

// The task actions of the Tasks tab (100).
export function useTaskRunner(view: TaskRunnerView) {
  const toasts = useToasts();
  // Read through a ref: a command is inserted after a wait, when an earlier render's view may be gone.
  const showHarnessRef = useRef(view.showHarness);
  showHarnessRef.current = view.showHarness;

  // New sessions of tasks that are starting (100), by seh root and task; the ref blocks a second press before the render.
  const [startingTasks, setStartingTasks] = useState<readonly string[]>([]);
  const startingTasksRef = useRef(new Set<string>());

  // A text that did not go in is too long to show (109, 116): the message offers to copy it, and again if that fails.
  function offerCopy(message: string, text: string, said: { button: string; copied: string; failed: string }): void {
    const copy = (): void => {
      void window.seh.clipboard.writeText(text).then(
        () => toasts.show({ text: said.copied, retry: null }),
        () => offerCopy(said.failed, text, said),
      );
    };
    toasts.add({ text: message, sticky: true, pinned: true, action: { label: said.button, run: copy } });
  }

  const offerPrompt = (message: string, text: string, taskKey: string): void =>
    offerCopy(message, text, { button: STRINGS.tasks.copyPrompt, copied: STRINGS.tasks.promptCopied, failed: STRINGS.tasks.promptCopyFailed(taskKey) });

  // Shows the harness that took the text and says so. Cleared first: the same words twice are announced twice.
  function inserted(sessionId: string, said: string): void {
    showHarnessRef.current(sessionId);
    view.announce('');
    requestAnimationFrame(() => view.announce(said));
  }

  // Puts a task command or prompt into a session's harness input, never with Enter (100). `starting`: a new session, once ready.
  async function insertTaskCommand(sessionId: string, { text, taskKey }: Inserted, starting: boolean): Promise<void> {
    const done = await window.seh.sessions.insertCommand(sessionId, text, starting).catch(() => false);
    if (!done) {
      if (taskKey !== null) {
        offerPrompt(starting ? STRINGS.tasks.promptNotReady(taskKey) : STRINGS.tasks.promptRefused(taskKey), text, taskKey);
        return;
      }
      const shown = commandInMessage(text);
      toasts.add({ text: starting ? STRINGS.tasks.notReady(shown) : STRINGS.tasks.commandRefused(shown), sticky: true, pinned: true });
      return;
    }
    inserted(sessionId, taskKey === null ? STRINGS.tasks.commandInserted : STRINGS.tasks.promptInserted);
  }

  // The same for the text of a parked item (116); `profileId`: of the session that gets it.
  async function insertItemText(sessionId: string, profileId: string | null, text: string, item: SehItemDto, prefix: string | null, starting: boolean): Promise<void> {
    const done = await window.seh.sessions.insertCommand(sessionId, text, starting).catch(() => false);
    if (!done) {
      offerCopy(starting ? STRINGS.tasks.planNotReady(item.title) : STRINGS.tasks.planRefused(item.title), text, {
        button: STRINGS.tasks.copyRequest,
        copied: STRINGS.tasks.requestCopied,
        failed: STRINGS.tasks.requestCopyFailed(item.title),
      });
      return;
    }
    inserted(sessionId, prefix === null ? STRINGS.tasks.promptInserted : STRINGS.tasks.commandInserted);
    // Said after the insertion: it can still be read before Enter.
    if (prefix !== null && text.length > ITEM_COMMAND_LIMIT && view.profiles.find((p) => p.id === profileId)?.builtIn === 'claude-code') {
      toasts.add({ text: STRINGS.tasks.requestLong(prefix), sticky: true, pinned: true });
    }
  }

  // The new session of a task or item action: started as "+" does, but a harness that cannot start is a message, not the dialog.
  async function startFor(workspaceId: string, link: Pick<SessionStartDto, 'task' | 'item'>, listed: string | null, directory?: string): Promise<SessionDto | null> {
    const known = view.knownWorkspaces().find((w) => w.id === workspaceId);
    const projectId = listed ?? view.listProjectId;
    const ws = known ?? (projectId === null ? undefined : (await window.seh.projects.listWorkspaces(projectId).catch(() => [])).find((w) => w.id === workspaceId));
    if (ws === undefined) {
      toasts.show({ text: STRINGS.sessionNotStarted(STRINGS.tasks.workspaceGone), retry: null, sticky: true });
      return null;
    }
    const plan = quickStartFor(ws, view.profiles, viewportCells());
    if (plan.kind === 'dialog') {
      view.showStartFailure(ws, ws.directoryMissing ? STRINGS.directoryMissing : STRINGS.tasks.harnessMissing(view.profileName(ws.harnessProfileId)));
      return null;
    }
    // In a seh directory a task's session starts there, whatever directory its workspace has (112).
    return view.startAndShow(ws, { ...plan.input, ...link, ...(directory === undefined ? {} : { directory }) });
  }

  // A task action (100): into the open session, or into a new one in the chosen workspace.
  // `plain`: the snapshot of a project without seh (109).
  async function runTask(sehRoot: string, prefix: string, { task, skill, mode, workspaceId, projectId }: TaskRun, plain?: Snapshot, seh?: TaskSeh): Promise<void> {
    // The one place where a command or a plain prompt is chosen (109).
    const textFor = async (sessionId: string): Promise<Inserted> =>
      plain === undefined
        ? { text: commandText(prefix, skill, seh === undefined ? task.key : `${seh.project}/${task.key}`, mode), taskKey: null }
        : { text: await plainText(plain, task, skill, mode, sessionId, seh), taskKey: seh === undefined ? task.key : `${seh.project}/${task.key}` };
    if (workspaceId === null) {
      if (view.openSessionId !== null) await insertTaskCommand(view.openSessionId, await textFor(view.openSessionId), false);
      return;
    }
    await whileStarting(startingTaskKey(sehRoot, task.key), async () => {
      const link = { task: { skill, key: task.key, ...(seh === undefined ? {} : { project: seh.project }) } };
      const session = await startFor(workspaceId, link, projectId ?? null, seh?.dir);
      if (session !== null) await insertTaskCommand(session.id, await textFor(session.id), true);
    });
  }

  // One new session at a time for a task or an item.
  async function whileStarting(key: string, run: () => Promise<void>): Promise<void> {
    if (startingTasksRef.current.has(key)) return;
    startingTasksRef.current.add(key);
    setStartingTasks([...startingTasksRef.current]);
    try {
      await run();
    } finally {
      startingTasksRef.current.delete(key);
      setStartingTasks([...startingTasksRef.current]);
    }
  }

  // "Plan it" of a parked item (116). The project is the one shown at the press.
  async function runItem(snapshot: Snapshot, { item, mode, workspaceId, projectId }: ItemRun): Promise<void> {
    const prefix = snapshot.plain === undefined ? snapshot.prefix : null;
    if (workspaceId === null) {
      const id = view.openSessionId;
      if (id !== null) await insertItemText(id, view.openSessionProfileId, await itemText(snapshot, item, mode, id), item, prefix, false);
      return;
    }
    await whileStarting(startingItemKey(item), async () => {
      const project = snapshot.seh?.project ?? undefined;
      const session = await startFor(workspaceId, { item: { path: item.absolutePath, ...(project === undefined ? {} : { project }) } }, projectId ?? null, snapshot.seh?.dir);
      if (session !== null) await insertItemText(session.id, session.harnessProfileId, await itemText(snapshot, item, mode, session.id), item, prefix, true);
    });
  }

  return {
    isStarting: (sehRoot: string, taskKey: string): boolean => startingTasks.includes(startingTaskKey(sehRoot, taskKey)),
    runTask,
    isPlanning: (item: SehItemDto): boolean => startingTasks.includes(startingItemKey(item)),
    runItem,
  };
}
