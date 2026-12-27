import { useRef, useState } from 'react';
import type { HarnessProfileDto, SessionDto, SessionStartDto, WorkspaceDto } from '../../shared/api';
import type { SehSkill } from '../../shared/sehTasks';
import { STRINGS } from '../projects/strings';
import { quickStartFor } from '../sessions/quickStart';
import { viewportCells } from '../sessions/viewportCells';
import { useToasts } from '../ui/Toasts';
import type { TaskRun } from './TaskActions';
import { commandInMessage, commandText } from './taskRules';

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

  // Puts a task command into a session's harness input, never with Enter (100). `starting`: a new session, once ready.
  async function insertTaskCommand(sessionId: string, command: string, starting: boolean): Promise<void> {
    const inserted = await window.seh.sessions.insertCommand(sessionId, command, starting).catch(() => false);
    if (!inserted) {
      const shown = commandInMessage(command);
      toasts.add({ text: starting ? STRINGS.tasks.notReady(shown) : STRINGS.tasks.commandRefused(shown), sticky: true, pinned: true });
      return;
    }
    showHarnessRef.current(sessionId);
    // Cleared first: the same words twice are announced twice.
    view.announce('');
    requestAnimationFrame(() => view.announce(STRINGS.tasks.commandInserted));
  }

  // The new session of a task action: started as "+" does, but a harness that cannot start is a message, not the dialog.
  async function startForTask(workspaceId: string, task: { skill: SehSkill; key: string }): Promise<SessionDto | null> {
    const known = view.knownWorkspaces().find((w) => w.id === workspaceId);
    const projectId = view.listProjectId;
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
    return view.startAndShow(ws, { ...plan.input, task });
  }

  // A task action (100): into the open session, or into a new one in the chosen workspace.
  async function runTask(sehRoot: string, prefix: string, { task, skill, mode, workspaceId }: TaskRun): Promise<void> {
    const command = commandText(prefix, skill, task.key, mode);
    if (workspaceId === null) {
      if (view.openSessionId !== null) await insertTaskCommand(view.openSessionId, command, false);
      return;
    }
    const key = startingTaskKey(sehRoot, task.key);
    if (startingTasksRef.current.has(key)) return;
    startingTasksRef.current.add(key);
    setStartingTasks([...startingTasksRef.current]);
    try {
      const session = await startForTask(workspaceId, { skill, key: task.key });
      if (session !== null) await insertTaskCommand(session.id, command, true);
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
