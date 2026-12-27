import type { SessionStatus } from '../status/adapters';
import type { HarnessProfile } from '../harness/profiles';
import type { Session } from '../sessions/sessionStore';
import type { StartSessionInput } from '../sessions/sessionService';
import type { AgentLinks } from './agentLinks';
import type { TurnEnd } from './turns';
import { isRecord } from './json';
import { MAX_CHILDREN_DEFAULT, MAX_CHILDREN_KEY, clampMaxChildren as sharedClamp } from '../../shared/orchestration';

// The `sehd` commands (016) run here, in the main process, behind the 008 socket. The calling session comes from its
// token; a payload never names the caller. A refusal is a RefusedError: the reason goes back to the agent.
export class RefusedError extends Error {}

// Harnesses that may orchestrate (016 "Harnesses"). Cursor Agent stays off: it is WiP (010, hidden in the harness choices),
// and each `sehd` command needs a user approval there.
export const ORCHESTRATOR_HARNESSES: ReadonlySet<string> = new Set(['claude-code', 'omp']);

// Terminal size of a child started by an agent: no tile yet, so a fixed default.
export const CHILD_COLS = 120;
export const CHILD_ROWS = 40;

// The status of the wake event for an app restart with live children (016 app exit and restart).
export const RESTART_STATUS = 'restarted';
// Child statuses that wake the orchestrator (016 Q2: needs_input is not a wake event).
const WAKE_STATUSES: ReadonlySet<string> = new Set(['idle', 'error']);
// Longest `session wait` the app accepts (a day); longer waits are refused.
const MAX_WAIT_SECONDS = 86_400;

// One child event of a wake batch (016 `session wait` output).
export interface WakeEvent {
  child: string;
  name: string;
  status: string;
  exit_code: number | null;
}

export interface OrchestrationPorts {
  sessions: {
    get(id: string): Session | null;
    list(workspaceId: string): Session[];
    start(input: StartSessionInput): Promise<Session>;
  };
  profiles: { get(id: string): HarnessProfile | null };
  links: AgentLinks;
  turns: { get(sessionId: string): TurnEnd | null };
  statusOf(sessionId: string): SessionStatus | null;
  // Settings "Max child sessions per orchestrator", already clamped to 1–10 by the caller.
  maxChildren(): number;
  // The working directory a session starts in (its own, else its workspace's, else its project's).
  directoryOf(session: Session): string | null;
  // A child was started with this prompt (112); absent: nothing follows from it.
  started?(childId: string, callerId: string, prompt: string): Promise<void>;
  // True when the folder holds the app's Cursor hook entries (010). A Cursor child without them starts with Status off.
  cursorHooksInstalled(directory: string): boolean;
  // The wake queue of an orchestrator changed (the window shows the pending count again).
  changed?(orchestratorId: string): void;
  // Restart harness is stopping this session (087): neither that end nor a status it reports on the way is an event.
  stoppingForRestart?(sessionId: string): boolean;
}

// What the tile shows for a session in the orchestration relation (016 D1, D2, D10).
export interface OrchestrationView {
  orchestratorId: string | null;
  orchestratorName: string | null;
  orchestratorEnded: boolean;
  liveChildren: number;
  pendingEvents: number;
}

// Settings key for "Max child sessions per orchestrator" (016 Q1): default 10, range 1–10, anything else is the default.
export { MAX_CHILDREN_KEY, MAX_CHILDREN_DEFAULT };
export const clampMaxChildren = sharedClamp;

interface Waiter {
  resolve(events: WakeEvent[]): void;
}

export class OrchestrationCommands {
  // Starts run one at a time, so two concurrent starts cannot both pass the limit check (016 limits).
  private queue: Promise<unknown> = Promise.resolve();
  // Wake events not yet taken by `session wait`, per orchestrator, and the waits blocked on them.
  private readonly queued = new Map<string, WakeEvent[]>();
  private readonly waiting = new Map<string, Waiter[]>();
  // Children whose end was already queued (a harness exit can arrive from the status store and from the session end).
  private readonly endQueued = new Set<string>();

  constructor(private readonly ports: OrchestrationPorts) {}

  // Request handler for the status socket: `name` is the sehd command, `callerId` the calling session.
  handle(callerId: string, name: string, payload: unknown): unknown | Promise<unknown> {
    if (name === 'session.start') return this.serial(() => this.start(callerId, payload));
    if (name === 'session.list') return this.list(callerId);
    if (name === 'session.get') return this.get(callerId, payload);
    if (name === 'session.wait') return this.wait(callerId, payload);
    throw new RefusedError(`unknown command ${name}`);
  }

  // A child's status changed (from the status store). Only idle and error are wake events here; an end is `childEnded`.
  childStatusChanged(childId: string, status: string): void {
    if (!WAKE_STATUSES.has(status) || this.ports.stoppingForRestart?.(childId) === true) return;
    const orchestrator = this.ports.links.orchestratorOf(childId);
    if (orchestrator === null || !this.orchestratorRunning(orchestrator)) return;
    const child = this.ports.sessions.get(childId);
    this.enqueue(orchestrator, [{ child: childId, name: child?.name ?? childId, status, exit_code: child?.exitCode ?? null }]);
  }

  // A child session ended, however it ended: a harness exit (status store `exited`), End session (`killed`) or a tmux
  // session that is gone (`lost`). The status store does not report the last two, so the session end is the source.
  // One event per child, for its orchestrator when that is running.
  childEnded(childId: string): void {
    if (this.endQueued.has(childId) || this.ports.stoppingForRestart?.(childId) === true) return;
    const orchestrator = this.ports.links.orchestratorOf(childId);
    if (orchestrator === null) return;
    this.endQueued.add(childId);
    if (!this.orchestratorRunning(orchestrator)) return;
    const child = this.ports.sessions.get(childId);
    this.enqueue(orchestrator, [{ child: childId, name: child?.name ?? childId, status: child?.exitReason ?? 'exited', exit_code: child?.exitCode ?? null }]);
  }

  // The app started again with live children under this orchestrator (016 restart wake): one event for the restart.
  queueRestart(orchestratorId: string): void {
    if (!this.orchestratorRunning(orchestratorId)) return;
    this.enqueue(orchestratorId, [{ child: '', name: '', status: RESTART_STATUS, exit_code: null }]);
  }

  // Queued events not yet taken by `session wait`: what the wake paste would deliver (016 pending indicator).
  pending(orchestratorId: string): WakeEvent[] {
    return [...(this.queued.get(orchestratorId) ?? [])];
  }

  // Takes every queued event (the wake paste). They are then not delivered again.
  take(orchestratorId: string): WakeEvent[] {
    const events = this.takeQueued(orchestratorId);
    if (events.length > 0) this.ports.changed?.(orchestratorId);
    return events;
  }

  // The tile's orchestration facts for a session: its orchestrator, and its own children and pending events.
  viewOf(sessionId: string): OrchestrationView {
    const orchestratorId = this.ports.links.orchestratorOf(sessionId);
    const orchestrator = orchestratorId === null ? null : this.ports.sessions.get(orchestratorId);
    return {
      orchestratorId,
      orchestratorName: orchestrator?.name ?? null,
      orchestratorEnded: orchestratorId !== null && orchestrator?.status !== 'running',
      liveChildren: this.ports.links.liveChildCount(sessionId),
      // Events of an orchestrator that is not running are never delivered: they are not counted as pending.
      pendingEvents: this.orchestratorRunning(sessionId) ? (this.queued.get(sessionId)?.length ?? 0) : 0,
    };
  }

  // Puts events back at the front after a paste failed.
  requeue(orchestratorId: string, events: WakeEvent[]): void {
    if (events.length === 0) return;
    this.queued.set(orchestratorId, [...events, ...(this.queued.get(orchestratorId) ?? [])]);
    this.deliverQueued(orchestratorId);
    this.ports.changed?.(orchestratorId);
  }

  // Orchestrators with a live child, at app start (after reconciliation): each gets one restart event.
  restartTargets(): string[] {
    return this.ports.links.orchestratorsWithLiveChildren();
  }

  // The orchestrator has ended (016: its queued events are dropped, its waits end with none; its children keep running).
  orchestratorEnded(orchestratorId: string): void {
    this.queued.delete(orchestratorId);
    for (let waiter = this.takeWaiter(orchestratorId); waiter !== undefined; waiter = this.takeWaiter(orchestratorId)) {
      waiter.resolve([]);
    }
    this.ports.changed?.(orchestratorId);
  }

  // The session was resumed: as a child, its next end is a new one.
  sessionResumed(sessionId: string): void {
    this.endQueued.delete(sessionId);
  }

  // An ended orchestrator takes no wake events (its children keep running; their events are not kept).
  private orchestratorRunning(orchestratorId: string): boolean {
    return this.ports.sessions.get(orchestratorId)?.status === 'running';
  }

  private enqueue(orchestrator: string, events: WakeEvent[]): void {
    this.queued.set(orchestrator, [...(this.queued.get(orchestrator) ?? []), ...events]);
    this.deliverQueued(orchestrator);
    this.ports.changed?.(orchestrator);
  }

  // A waiting `session wait` takes the queued events at once.
  private deliverQueued(orchestrator: string): void {
    const waiter = this.takeWaiter(orchestrator);
    if (waiter !== undefined) waiter.resolve(this.takeQueued(orchestrator));
  }

  private takeWaiter(orchestrator: string): Waiter | undefined {
    const list = this.waiting.get(orchestrator) ?? [];
    const waiter = list.shift();
    if (list.length === 0) this.waiting.delete(orchestrator);
    return waiter;
  }

  private async start(callerId: string, payload: unknown): Promise<{ id: string; name: string; warning?: string }> {
    const caller = this.liveCaller(callerId);
    if (caller.status !== 'running') throw new RefusedError('the calling session is not running');
    if (this.ports.links.orchestratorOf(callerId) !== null) throw new RefusedError('a child session cannot start sessions');
    const callerProfile = this.profileOf(caller);
    if (!ORCHESTRATOR_HARNESSES.has(callerProfile.builtIn ?? '')) {
      throw new RefusedError(`orchestration is not enabled for ${callerProfile.name}`);
    }
    const request = parseStart(payload);
    const cap = this.ports.maxChildren();
    const live = this.ports.links.liveChildCount(callerId);
    if (live >= cap) throw new RefusedError(`this session already has ${live} live child sessions (limit ${cap})`);

    const profileId = request.harness ?? caller.harnessProfileId;
    const profile = this.ports.profiles.get(profileId);
    if (!profile) throw new RefusedError(`harness profile ${profileId} does not exist`);
    // Without an initial prompt template the prompt is kept and delivered by the wake paste (016 wake delivery).
    const templated = profile.promptTemplate.trim() !== '';
    // A Cursor child needs the app's hook entries for its status; without them it starts with Status off and no dialog.
    const directory = this.ports.directoryOf(caller);
    const statusOff = profile.builtIn === 'cursor-agent' && directory !== null && !this.ports.cursorHooksInstalled(directory);
    const child = await this.ports.sessions.start({
      workspaceId: caller.workspaceId,
      harnessProfileId: profile.id,
      directory: caller.directory,
      name: request.name,
      model: request.model,
      initialPrompt: templated ? request.prompt : null,
      cols: CHILD_COLS,
      rows: CHILD_ROWS,
      statusOff,
    });
    // Linked after the start: a failed link leaves a running child that is not counted against the limit (known gap).
    this.ports.links.link(child.id, callerId, templated ? null : request.prompt);
    // The child runs already: a project that could not be told is not a failed start.
    await this.ports.started?.(child.id, callerId, request.prompt ?? '').catch((err: unknown) => console.warn(`Could not set the seh project of ${child.id}:`, err));
    if (!statusOff) return { id: child.id, name: child.name };
    return {
      id: child.id,
      name: child.name,
      warning: `Cursor status tracking is off for ${child.name}: the app's hook entries in ${directory} are missing or unreadable. Its status, and so its wake events, are off.`,
    };
  }

  private list(callerId: string): unknown[] {
    const caller = this.liveCaller(callerId);
    return this.ports.sessions.list(caller.workspaceId).map((s) => this.describe(s));
  }

  private get(callerId: string, payload: unknown): unknown {
    const caller = this.liveCaller(callerId);
    const id = isRecord(payload) && typeof payload.id === 'string' ? payload.id : '';
    const target = id === '' ? null : this.ports.sessions.get(id);
    if (!target || target.deletedAt !== null || target.workspaceId !== caller.workspaceId) {
      throw new RefusedError(`no session ${id} in this workspace`);
    }
    // last_reply: the turn-end hook's reply text; null when the harness sends none (Cursor Agent).
    return { ...this.describe(target), last_reply: this.ports.turns.get(target.id)?.lastReply ?? null };
  }

  // Blocks until the caller's next wake events, then returns them all and marks them taken (not pasted later).
  // Without a timeout it waits for an event; on timeout it returns an empty list.
  private wait(callerId: string, payload: unknown): Promise<WakeEvent[]> {
    this.liveCaller(callerId);
    const seconds = parseTimeout(payload);
    if (this.queued.has(callerId)) return Promise.resolve(this.takeQueued(callerId));
    return new Promise<WakeEvent[]>((resolve) => {
      let timer: ReturnType<typeof setTimeout> | null = null;
      const waiter: Waiter = {
        resolve: (events) => {
          if (timer !== null) clearTimeout(timer);
          resolve(events);
        },
      };
      const list = this.waiting.get(callerId) ?? [];
      list.push(waiter);
      this.waiting.set(callerId, list);
      if (seconds !== undefined) {
        timer = setTimeout(() => {
          this.removeWaiter(callerId, waiter);
          resolve([]);
        }, seconds * 1000);
      }
    });
  }

  private takeQueued(orchestrator: string): WakeEvent[] {
    const events = this.queued.get(orchestrator) ?? [];
    this.queued.delete(orchestrator);
    return events;
  }

  private removeWaiter(orchestrator: string, waiter: Waiter): void {
    const list = this.waiting.get(orchestrator) ?? [];
    const next = list.filter((w) => w !== waiter);
    if (next.length === 0) this.waiting.delete(orchestrator);
    else this.waiting.set(orchestrator, next);
  }

  // The fields of `sehd session list` / `get` (016).
  private describe(s: Session): Record<string, unknown> {
    const profile = this.ports.profiles.get(s.harnessProfileId);
    return {
      id: s.id,
      name: s.name,
      harness: profile?.builtIn ?? s.harnessProfileId,
      status: s.status === 'running' ? (this.ports.statusOf(s.id) ?? 'unknown') : 'exited',
      lifecycle: { state: s.status, exit_code: s.exitCode, reason: s.exitReason },
      orchestrator: this.ports.links.orchestratorOf(s.id),
      started_at: s.createdAt,
      last_turn_end: this.ports.turns.get(s.id)?.endedAt ?? null,
    };
  }

  private liveCaller(callerId: string): Session {
    const caller = this.ports.sessions.get(callerId);
    if (!caller || caller.deletedAt !== null) throw new RefusedError('the calling session does not exist');
    return caller;
  }

  private profileOf(session: Session): HarnessProfile {
    const profile = this.ports.profiles.get(session.harnessProfileId);
    if (!profile) throw new RefusedError('the calling session has no harness profile');
    return profile;
  }

  private serial<T>(run: () => Promise<T>): Promise<T> {
    const next = this.queue.then(run);
    this.queue = next.catch(() => undefined);
    return next;
  }
}

interface StartRequest {
  prompt: string;
  name: string | undefined;
  harness: string | undefined;
  model: string | null;
}

function parseStart(payload: unknown): StartRequest {
  if (!isRecord(payload)) throw new RefusedError('start needs a JSON object');
  if (typeof payload.prompt !== 'string' || payload.prompt.trim() === '') throw new RefusedError('start needs a non-empty prompt');
  const optionalString = (key: string): string | undefined => {
    const value = payload[key];
    if (value === undefined || value === null) return undefined;
    if (typeof value !== 'string') throw new RefusedError(`${key} must be a string`);
    return value;
  };
  return {
    prompt: payload.prompt,
    name: optionalString('name'),
    harness: optionalString('harness'),
    model: optionalString('model') ?? null,
  };
}

function parseTimeout(payload: unknown): number | undefined {
  if (!isRecord(payload) || payload.timeout === undefined || payload.timeout === null) return undefined;
  const seconds = payload.timeout;
  if (typeof seconds !== 'number' || !(seconds > 0) || seconds > MAX_WAIT_SECONDS) {
    throw new RefusedError(`timeout must be a number of seconds from 0 to ${MAX_WAIT_SECONDS}`);
  }
  return seconds;
}

