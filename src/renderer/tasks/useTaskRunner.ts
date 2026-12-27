import { useRef, useState } from 'react';
import type { HarnessProfileDto, SessionDto, SessionStartDto, WorkspaceDto } from '../../shared/api';
import type { SehSkill, SehSnapshotDto, SehTaskDto } from '../../shared/sehTasks';
import { STRINGS } from '../projects/strings';
import { quickStartFor } from '../sessions/quickStart';
import { viewportCells } from '../sessions/viewportCells';
import { useToasts } from '../ui/Toasts';
import { plainPrompt, promptFiles } from './plainPrompt';
import type { TaskRun } from './TaskActions';
import { commandInMessage, commandText, type TaskMode } from './taskRules';

// What running a task action needs from the view that holds the sessions.
export interface TaskRunnerView {
  openSessionId: string | null;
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
  return plainPrompt({
    key: seh === undefined ? task.key : `${seh.project}/${task.key}`,
    skill,
    mode,
    statuses: snapshot.groups,
    spec,
    hasSpec: task.docs.spec.state !== 'missing',
    prompt: files.prompt === null ? null : (rest.shift() ?? null),
    log: files.log === null ? null : (rest.shift() ?? null),
    workIn: seh === undefined ? codeDir : (rest.shift() ?? null),
    changes: task.changes,
  });
}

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

  // A prompt that did not go in is too long to show (109): the message offers to copy it, and again if that fails.
  function offerPrompt(message: string, text: string, taskKey: string): void {
    const copy = (): void => {
      void window.seh.clipboard.writeText(text).then(
        () => toasts.show({ text: STRINGS.tasks.promptCopied, retry: null }),
        () => offerPrompt(STRINGS.tasks.promptCopyFailed(taskKey), text, taskKey),
      );
    };
    toasts.add({ text: message, sticky: true, pinned: true, action: { label: STRINGS.tasks.copyPrompt, run: copy } });
  }

  // Puts a task command or prompt into a session's harness input, never with Enter (100). `starting`: a new session, once ready.
  async function insertTaskCommand(sessionId: string, { text, taskKey }: Inserted, starting: boolean): Promise<void> {
    const inserted = await window.seh.sessions.insertCommand(sessionId, text, starting).catch(() => false);
    if (!inserted) {
      if (taskKey !== null) {
        offerPrompt(starting ? STRINGS.tasks.promptNotReady(taskKey) : STRINGS.tasks.promptRefused(taskKey), text, taskKey);
        return;
      }
      const shown = commandInMessage(text);
      toasts.add({ text: starting ? STRINGS.tasks.notReady(shown) : STRINGS.tasks.commandRefused(shown), sticky: true, pinned: true });
      return;
    }
    showHarnessRef.current(sessionId);
    // Cleared first: the same words twice are announced twice.
    view.announce('');
    requestAnimationFrame(() => view.announce(taskKey === null ? STRINGS.tasks.commandInserted : STRINGS.tasks.promptInserted));
  }

  // The new session of a task action: started as "+" does, but a harness that cannot start is a message, not the dialog.
  async function startForTask(workspaceId: string, task: { skill: SehSkill; key: string; project?: string }, listed: string | null, directory?: string): Promise<SessionDto | null> {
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
    return view.startAndShow(ws, { ...plan.input, task, ...(directory === undefined ? {} : { directory }) });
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
    const key = startingTaskKey(sehRoot, task.key);
    if (startingTasksRef.current.has(key)) return;
    startingTasksRef.current.add(key);
    setStartingTasks([...startingTasksRef.current]);
    try {
      const session = await startForTask(workspaceId, { skill, key: task.key, ...(seh === undefined ? {} : { project: seh.project }) }, projectId ?? null, seh?.dir);
      if (session !== null) await insertTaskCommand(session.id, await textFor(session.id), true);
    } finally {
      startingTasksRef.current.delete(key);
      setStartingTasks([...startingTasksRef.current]);
    }
  }

  return {
    isStarting: (sehRoot: string, taskKey: string): boolean => startingTasks.includes(startingTaskKey(sehRoot, taskKey)),
    runTask,
  };
}
