import { isAbsolute } from 'node:path';
import { IPC, type OrchestrationViewDto, type SessionDto, type SessionStatusDto, type SessionStartDto } from '../../shared/api';
import type { IpcHandleTarget } from '../ipc';
import type { AttachManager } from './attach';
import type { SessionService } from './sessionService';
import type { Session } from './sessionStore';
import type { LivePane, ThumbnailService } from './thumbnails';
import { searchHistory } from './historySearch';
import { isRecord } from '../orchestration/json';
import { isSehSkill, type SehSkill } from '../../shared/sehTasks';

export interface SessionIpcTarget extends IpcHandleTarget {
  on(channel: string, listener: (event: unknown, ...args: unknown[]) => void): void;
}

// Sizes come from the renderer over IPC; anything that is not a positive integer is refused.
export function isSize(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 1000;
}

export function isSessionId(value: unknown): value is string {
  return typeof value === 'string' && value !== '';
}

// Only the lookups and actions the IPC layer uses; a test can supply exactly these.
export type SessionLookup = Pick<
  SessionService,
  'get' | 'attachCommand' | 'list' | 'start' | 'end' | 'resume' | 'restart' | 'rename' | 'capture' | 'jumpTo'
>;

// The thumbnail operations the IPC layer uses.
export type ThumbnailCapture = Pick<ThumbnailService, 'setVisible' | 'get' | 'captureNow'>;

// Store row → renderer DTO. A session whose tmux session is gone is `lost`; a killed one is `killed` (006 D14, D15).
export function toSessionDto(session: Session): SessionDto {
  const status: SessionStatusDto =
    session.exitReason === 'lost'
      ? 'lost'
      : session.exitReason === 'killed'
        ? 'killed'
        : session.status === 'running'
          ? 'running'
          : 'exited';
  return {
    id: session.id,
    workspaceId: session.workspaceId,
    directory: session.directory,
    harnessProfileId: session.harnessProfileId,
    name: session.name,
    status,
    exitCode: session.exitCode,
    createdAt: session.createdAt,
    endedAt: session.endedAt,
    // 036: an ended, not archived session with a stored coding-agent id can be resumed.
    resumable: session.deletedAt === null && session.status !== 'running' && session.agentSessionId !== null,
    // 087: a running session with a stored coding-agent id can restart its harness on that conversation.
    restartable: status === 'running' && session.deletedAt === null && session.agentSessionId !== null,
  };
}

// The pane of a session that is live (running, not ended): only these are captured or refreshed.
function livePane(sessions: SessionLookup, id: string): LivePane | null {
  const session = sessions.get(id);
  if (!session || session.status !== 'running' || session.exitReason !== null) return null;
  return { sessionId: session.id, tmuxName: session.tmuxName };
}

function requireSession(sessions: SessionLookup, id: string): Session {
  const session = sessions.get(id);
  if (!session) throw new Error(`Session ${id} does not exist`);
  return session;
}

// The orchestration facts of a session and its Send now (016 D2, D6); the wake engine is behind sendNow.
export interface OrchestrationIpcPort {
  view(sessionId: string): OrchestrationViewDto;
  sendNow(orchestratorId: string): Promise<void>;
}

// Sessions opened from a seh task's action (100): the name and the link to the task.
export interface SessionTaskPort {
  // `project`: in a seh directory (112).
  opened(sessionId: string, skill: SehSkill, taskKey: string, project?: string): Promise<void>;
  // `file`: the parked item the session was opened from (116).
  openedItem(sessionId: string, file: string, project: string | null): Promise<void>;
  // Puts a command into the harness input, never with Enter; false when it was not inserted.
  insert(sessionId: string, text: string, wait: boolean): Promise<boolean>;
}

function taskOf(value: unknown): { skill: SehSkill; key: string; project?: string } | null {
  if (value === undefined || value === null) return null;
  const { skill, key, project } = isRecord(value) ? value : {};
  if (!isSehSkill(skill) || typeof key !== 'string' || key === '') throw new Error('task must name a skill and a task key');
  if (project !== undefined && typeof project !== 'string') throw new Error('task.project must be a string');
  return { skill, key, ...(project === undefined ? {} : { project }) };
}

function itemOf(value: unknown): { path: string; project: string | null } | null {
  if (value === undefined || value === null) return null;
  const { path, project } = isRecord(value) ? value : {};
  if (typeof path !== 'string' || !isAbsolute(path)) throw new Error('item must name an absolute path');
  if (project !== undefined && typeof project !== 'string') throw new Error('item.project must be a string');
  return { path, project: project ?? null };
}

// Output and exit events leave through the AttachManager's `emit` (set where it is constructed in main.ts).
export function registerSessionIpc(
  ipc: SessionIpcTarget,
  sessions: SessionLookup,
  attach: AttachManager,
  thumbs: ThumbnailCapture,
  orchestration: OrchestrationIpcPort,
  tasks: SessionTaskPort,
): void {
  // Every open and close takes a new generation. An open whose tmux lookup finishes after a newer open or a close is
  // stale: it must not attach, or it would leave a PTY client that nobody owns.
  let generation = 0;
  // The session whose open is still waiting on tmux. Closing a different session (the previous view) must not
  // cancel it.
  let pendingId: string | null = null;

  ipc.handle(IPC.sessionList, (_e, workspaceId) => {
    if (!isSessionId(workspaceId)) throw new Error('A workspace id is required');
    return sessions.list(workspaceId).map((s) => ({ ...toSessionDto(s), orchestration: orchestration.view(s.id) }));
  });

  ipc.handle(IPC.sessionSendNow, async (_e, id) => {
    if (!isSessionId(id)) throw new Error('A session id is required');
    await orchestration.sendNow(id);
  });

  ipc.handle(IPC.sessionStart, async (_e, input: unknown) => {
    if (typeof input !== 'object' || input === null) throw new Error('A session start request is required');
    const dto: Record<string, unknown> = { ...input };
    if (!isSessionId(dto.workspaceId)) throw new Error('A workspace id is required');
    if (dto.name !== undefined && dto.name !== null && typeof dto.name !== 'string') throw new Error('name must be a string');
    if (dto.harnessProfileId !== undefined && dto.harnessProfileId !== null && typeof dto.harnessProfileId !== 'string') {
      throw new Error('harnessProfileId must be a string');
    }
    if (dto.directory !== undefined && dto.directory !== null && typeof dto.directory !== 'string') {
      throw new Error('directory must be a string');
    }
    if (!isSize(dto.cols) || !isSize(dto.rows)) throw new Error('cols and rows must be whole numbers between 1 and 1000');
    const task = taskOf(dto.task);
    const item = itemOf(dto.item);
    const started = await sessions.start({
      workspaceId: dto.workspaceId,
      name: typeof dto.name === 'string' ? dto.name : undefined,
      harnessProfileId: typeof dto.harnessProfileId === 'string' ? dto.harnessProfileId : undefined,
      directory: typeof dto.directory === 'string' && dto.directory !== '' ? dto.directory : undefined,
      cols: dto.cols,
      rows: dto.rows,
    });
    const named = task !== null ? tasks.opened(started.id, task.skill, task.key, task.project) : item !== null ? tasks.openedItem(started.id, item.path, item.project) : null;
    if (named === null) return toSessionDto(started);
    // The session runs already: a name that could not be read is not a failed start.
    await named.catch((err: unknown) => console.warn(`Could not name ${started.id} from its ${task !== null ? 'task' : 'item'}:`, err));
    return toSessionDto(sessions.get(started.id) ?? started);
  });

  ipc.handle(IPC.sessionResume, async (_e, id, cols, rows) => {
    if (!isSessionId(id)) throw new Error('A session id is required');
    if (!isSize(cols) || !isSize(rows)) throw new Error('cols and rows must be whole numbers between 1 and 1000');
    return toSessionDto(await sessions.resume(id, { cols, rows }));
  });

  ipc.handle(IPC.sessionRestart, async (_e, id, cols, rows) => {
    if (!isSessionId(id)) throw new Error('A session id is required');
    if (!isSize(cols) || !isSize(rows)) throw new Error('cols and rows must be whole numbers between 1 and 1000');
    // The screen before the harness is stopped, as for End session.
    const pane = livePane(sessions, id);
    if (pane) await thumbs.captureNow(pane);
    return toSessionDto(await sessions.restart(id, { cols, rows }));
  });

  ipc.handle(IPC.sessionEnd, async (_e, id) => {
    if (!isSessionId(id)) throw new Error('A session id is required');
    // The screen as it was when the session was ended (006: stored on End session).
    const pane = livePane(sessions, id);
    if (pane) await thumbs.captureNow(pane);
    return toSessionDto(await sessions.end(id));
  });

  ipc.handle(IPC.sessionSearch, async (_e, id, query) => {
    if (!isSessionId(id)) throw new Error('A session id is required');
    if (typeof query !== 'string') throw new Error('A search text is required');
    requireSession(sessions, id);
    let history: string;
    try {
      history = await sessions.capture(id, 'history');
    } catch (err) {
      throw new Error(`The history could not be read. ${(err as Error).message}`);
    }
    return searchHistory(history, query);
  });

  ipc.handle(IPC.sessionJump, async (_e, id, line) => {
    if (!isSessionId(id)) throw new Error('A session id is required');
    if (typeof line !== 'number' || !Number.isInteger(line) || line < 0) throw new Error('A history line is required');
    await sessions.jumpTo(id, line);
  });

  ipc.handle(IPC.sessionRename, (_e, id, name) => {
    if (!isSessionId(id)) throw new Error('A session id is required');
    if (typeof name !== 'string') throw new Error('A session name is required');
    return toSessionDto(sessions.rename(id, name));
  });

  ipc.handle(IPC.sessionInsertCommand, (_e, id, text, wait) => {
    if (!isSessionId(id)) throw new Error('A session id is required');
    if (typeof text !== 'string' || text === '') throw new Error('A command is required');
    return tasks.insert(id, text, wait === true);
  });

  ipc.on(IPC.sessionVisible, (_e, ids) => {
    if (!Array.isArray(ids) || !ids.every(isSessionId)) return;
    const panes = ids.map((id) => livePane(sessions, id)).filter((p): p is LivePane => p !== null);
    thumbs.setVisible(panes);
  });

  ipc.handle(IPC.sessionThumbnails, (_e, ids) => {
    if (!Array.isArray(ids) || !ids.every(isSessionId)) throw new Error('A list of session ids is required');
    const out: Record<string, string | null> = {};
    for (const id of ids) out[id] = thumbs.get(id);
    return out;
  });

  ipc.handle(IPC.sessionOpen, async (_e, id, cols, rows) => {
    if (!isSessionId(id)) throw new Error('A session id is required');
    if (!isSize(cols) || !isSize(rows)) throw new Error('cols and rows must be whole numbers between 1 and 1000');
    const session = requireSession(sessions, id);
    // A lost session has no live terminal (006 D15): it never attaches.
    if (session.exitReason === 'lost') throw new Error('This session ended and has no live terminal.');
    const mine = ++generation;
    pendingId = id;
    const target = await sessions.attachCommand(id);
    if (mine !== generation) return;
    pendingId = null;
    attach.open(id, target, cols, rows);
  });

  // `on` listeners cannot reject: bad renderer input is dropped, never thrown into the main process.
  // An ended session is read-only (006 D14): its input is dropped here, whatever the renderer sends.
  ipc.on(IPC.sessionInput, (_e, id, data) => {
    if (!isSessionId(id) || typeof data !== 'string') return;
    if (sessions.get(id)?.status !== 'running') return;
    attach.input(id, data);
  });
  ipc.on(IPC.sessionResize, (_e, id, cols, rows) => {
    if (isSessionId(id) && isSize(cols) && isSize(rows)) attach.resize(id, cols, rows);
  });
  ipc.handle(IPC.sessionClose, async (_e, id) => {
    if (!isSessionId(id)) throw new Error('A session id is required');
    if (pendingId === id) {
      generation += 1;
      pendingId = null;
    }
    // Close view captures at once: the tile shows the screen as it was at close (006).
    const pane = livePane(sessions, id);
    if (pane && attach.openSessionId === id) await thumbs.captureNow(pane);
    attach.close(id);
  });
}
