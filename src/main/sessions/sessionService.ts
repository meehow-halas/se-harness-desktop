import { randomUUID } from 'node:crypto';
import { statSync } from 'node:fs';
import { SESSION_NOT_RUNNING } from '../../shared/api';
import type { HarnessProfile } from '../harness/profiles';
import type { TmuxGuard } from '../harness/service';
import { compareVersions, OMP_SESSION_ID_VERSION } from '../harness/versions';
import type { Project, Workspace } from '../projects/projectStore';
import { buildSessionCommand, effectiveValues } from './command';
import { harnessEnv } from '../status/harnessArgs';
import type { EventLog } from './eventLog';
import { hookCommands } from './eventLog';
import { deriveAutoName } from './sessionName';
import { type ExitReason, type NewSession, type Session, type SessionStore } from './sessionStore';
import type { NewSessionInput, TmuxServer } from './tmuxServer';
import type { ReconcileResult } from '../lifecycle/startupReport';

// True when the path exists and is a directory (006 D12: a session directory must exist when the session starts).
function isExistingDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

export interface SessionServiceDeps {
  store: SessionStore;
  tmux: TmuxServer;
  events: EventLog;
  profiles: { get(id: string): HarnessProfile | null };
  projects: { getWorkspace(id: string): Workspace | null; getProject(id: string): Project | null };
  guard: () => Promise<TmuxGuard>;
  // The session ended (exit, end, lost): the app stores its scrollback (014). Optional.
  onEnded?(sessionId: string): void;
  // An ended session runs again under the same id (Resume, Restart harness). Optional.
  onResumed?(sessionId: string): void;
  // Login-shell environment (001): PATH, LANG and LC_* are passed to every session.
  baseEnv: () => NodeJS.ProcessEnv;
  now?: () => string;
  newId?: () => string;
  // The coding agent's session id (036). Optional: a UUID v4 by default.
  newAgentId?: () => string;
  signal?: (pid: number, signal: NodeJS.Signals) => void;
  // How long End session waits for the pane to die after each signal.
  endGraceMs?: Readonly<Record<'term' | 'hup' | 'kill', number>>;
  // How long a dead pane without an exit status is waited for before its row ends without a code (default 2 s).
  unsettledPaneMs?: number;
  // The status endpoint (008): a session's variables and its tokens. Optional: without it sessions start as before.
  status?: SessionStatusPort;
  // The tmux `window-style` of the app theme at the time of a start (017). Optional.
  windowStyle?: () => string;
  // The effective session limit of a workspace (045); 0 means no limit. Optional: without it nothing is archived.
  sessionLimit?: (workspaceId: string, projectId: string) => number;
  // Soft-deletes one session to make room for a new one (045, 014). Optional.
  archive?: (session: Session, at: string) => Promise<void>;
  // Sessions were archived to make room for a new one (045). Optional.
  onAutoArchived?: (info: { workspaceId: string; count: number; limit: number }) => void;
  // A new session tile was recorded in a workspace whose frame held `tilesBefore` tiles (047). Optional.
  tileAdded?: (workspaceId: string, tilesBefore: number) => void;
  // A session was recorded with this working directory (111); awaited before the start answers. Optional.
  created?: (sessionId: string, directory: string) => Promise<void>;
}

export interface SessionStatusPort {
  // Directory of the `sehd` CLI (016), put first on the session's PATH.
  binDir?: string;
  // Issues the session's token and returns the session variables (SEHD_TOKEN, SEHD_SOCKET, SEHD_HOOK).
  environment(sessionId: string): Readonly<Record<string, string>>;
  // The session has ended: its token stops working.
  invalidate(sessionId: string): void;
  // Extra harness arguments for a session of this built-in kind (009: --settings / --hook injection). `launch` is how
  // the session's harness runs (037: omp's effective config is read with the same binary, env and cwd); may be async.
  harnessArgs?(builtIn: string | null, launch: HarnessLaunch): string[] | Promise<string[]>;
  // The tmux session was created: the status is `starting` (009).
  // `statusOff`: the session cannot be tracked (016 Cursor child without hook entries): shown as Status off.
  started?(sessionId: string, builtIn: string | null, provider: string | null, cwd: string, statusOff: boolean): void;
  // The session was resumed on its stored conversation (036): counters that the earlier run reported are no baseline.
  conversationResumed?(sessionId: string): void;
  // The app restarted and the session still runs (016): its hooks are tracked again, status `unknown` until the next event.
  resumed?(sessionId: string, builtIn: string | null, provider: string | null, cwd: string): void;
}

// The session's harness as it will run: resolved binary, the profile's own args, the command env, the directory.
export interface HarnessLaunch {
  command: string;
  args: readonly string[];
  env: Readonly<Record<string, string>>;
  cwd: string;
  // The session this start belongs to and its workspace (076: the artifact context is read for this view).
  sessionId?: string;
  workspaceId?: string;
}

export interface StartSessionInput {
  workspaceId: string;
  harnessProfileId?: string;
  // The session's working directory (006 D12). Empty: the workspace's directory, else the project's.
  directory?: string | null;
  name?: string;
  model?: string | null;
  initialPrompt?: string | null;
  cols: number;
  rows: number;
  env?: Readonly<Record<string, string>>;
  // Status off from the start (016 Cursor child without hook entries). Default false.
  statusOff?: boolean;
}

// Server options listed in 005 (`show-options`). set-clipboard is a server option; the rest are global.
export const SERVER_OPTIONS: readonly { scope: 'global' | 'server'; key: string; value: string }[] = [
  { scope: 'global', key: 'remain-on-exit', value: 'on' },
  { scope: 'global', key: 'mouse', value: 'on' },
  { scope: 'global', key: 'history-limit', value: '50000' },
  { scope: 'global', key: 'status', value: 'off' },
  { scope: 'server', key: 'set-clipboard', value: 'external' },
  { scope: 'global', key: 'window-size', value: 'latest' },
];

const PASSED_ENV_KEYS = (key: string): boolean => key === 'PATH' || key === 'LANG' || key.startsWith('LC_');

// A harness gets time to stop cleanly on SIGTERM. An interactive shell ignores it but exits on SIGHUP.
const END_GRACE_MS = { term: 5000, hup: 2000, kill: 2000 } as const;
const END_POLL_MS = 50;
// How long end() waits for tmux to report the exit status of the pane it stopped.
const END_SETTLE_MS = 5000;
const UNSETTLED_PANE_MS = 2000;

// The pane a resumed session runs in (036). Its pid, not its id, identifies it: a restarted tmux server reuses ids (%0).
interface ResumedPane {
  paneId: string;
  pid: number;
}

// Built-in harnesses whose CLI accepts `--session-id` and `--resume <uuid>` (036): Claude Code and omp.
export function agentIdFlagKind(builtIn: string | null): boolean {
  return builtIn === 'claude-code' || builtIn === 'omp';
}

// Whether a new session gets `--session-id`: omp rejects the flag below 19.4.2 (089). An unread version counts as older.
function takesNewSessionId(profile: Pick<HarnessProfile, 'builtIn' | 'detectedVersion'>): boolean {
  if (!agentIdFlagKind(profile.builtIn)) return false;
  if (profile.builtIn !== 'omp') return true;
  return profile.detectedVersion !== null && compareVersions(profile.detectedVersion, OMP_SESSION_ID_VERSION) >= 0;
}

export class SessionService {
  private readonly now: () => string;
  private readonly newId: () => string;
  private readonly newAgentId: () => string;
  private readonly signal: (pid: number, signal: NodeJS.Signals) => void;
  // Starts run one at a time, so each default name counts the rows the previous start inserted.
  private startQueue: Promise<unknown> = Promise.resolve();
  // Resumed tmux sessions of this app run (036), by tmux name: the new pane (id and pid), or null while it is unknown.
  // Once a name is here, only pane-died events of that exact pane end its row; a session-closed (from the replaced
  // session, which carries no pane id) never does. Reconciliation still finds a lost or dead resumed session.
  private readonly resumedPanes = new Map<string, ResumedPane | null>();
  // When reconciliation first saw each running session's pane dead without an exit status (by session id).
  private readonly unsettledSince = new Map<string, number>();
  // Restart harness (087): the call in flight per session, a count of restarts per session, the sessions being
  // restarted, those whose harness is being stopped for it, and those whose new start failed.
  private readonly restartRuns = new Map<string, Promise<Session>>();
  private readonly restartCount = new Map<string, number>();
  private readonly restarting = new Set<string>();
  private readonly stoppingForRestart = new Set<string>();
  private readonly failedStarts = new Set<string>();

  constructor(private readonly deps: SessionServiceDeps) {
    this.now = deps.now ?? (() => new Date().toISOString());
    this.newId = deps.newId ?? (() => randomUUID());
    this.newAgentId = deps.newAgentId ?? (() => randomUUID());
    this.signal = deps.signal ?? ((pid, sig) => process.kill(pid, sig));
  }

  get(id: string): Session | null {
    return this.deps.store.get(id);
  }

  list(workspaceId: string): Session[] {
    return this.deps.store.listForWorkspace(workspaceId);
  }

  start(input: StartSessionInput): Promise<Session> {
    const run = this.startQueue.then(() => this.startOne(input));
    this.startQueue = run.catch(() => undefined);
    return run;
  }

  private async startOne(input: StartSessionInput): Promise<Session> {
    const guard = await this.deps.guard();
    if (!guard.allowed) throw new Error(`${guard.reason} ${guard.command}`);

    const workspace = this.deps.projects.getWorkspace(input.workspaceId);
    if (!workspace) throw new Error(`Workspace ${input.workspaceId} does not exist`);
    const project = this.deps.projects.getProject(workspace.projectId);
    const override = input.directory ?? null;
    if (override !== null && !isExistingDirectory(override)) throw new Error(`The directory does not exist: ${override}`);
    const cwd = override ?? workspace.directory ?? project?.directory ?? null;
    if (cwd === null) throw new Error('The workspace has no directory to start the session in');

    const profile = this.deps.profiles.get(input.harnessProfileId ?? workspace.harnessProfileId);
    if (!profile) throw new Error('The harness profile does not exist');
    if (profile.resolvedPath === null) throw new Error(`${profile.name} is not found on this machine`);

    const values = effectiveValues({
      templates: { model: profile.modelTemplate, prompt: profile.promptTemplate },
      model: input.model ?? null,
      prompt: input.initialPrompt ?? null,
    });
    const givenName = input.name?.trim() ? input.name.trim() : null;
    const name = givenName ?? `${profile.name} ${this.deps.store.countForWorkspace(workspace.id) + 1}`;

    const passed = this.passedEnv();
    // 036: Claude Code and omp get an app-chosen session id, so the conversation can be resumed later.
    const agentSessionId = takesNewSessionId(profile) ? this.newAgentId() : null;
    const env = { ...passed, ...profile.env, ...(input.env ?? {}), ...harnessEnv(profile.builtIn) };
    const id = this.newId();
    const hookArgs =
      (await this.deps.status?.harnessArgs?.(profile.builtIn, { command: profile.resolvedPath, args: profile.args, env, cwd, sessionId: id, workspaceId: workspace.id })) ?? [];
    const command = buildSessionCommand({
      command: profile.resolvedPath,
      args: [...profile.args, ...hookArgs, ...(agentSessionId !== null ? ['--session-id', agentSessionId] : [])],
      env,
      templates: { model: profile.modelTemplate, prompt: profile.promptTemplate },
      model: values.model,
      prompt: values.prompt,
    });

    const tmuxName = `seh-${id}`;
    const statusEnv = this.deps.status?.environment(id) ?? {};
    try {
      await this.deps.tmux.createSession({
        name: tmuxName,
        cols: input.cols,
        rows: input.rows,
        cwd,
        command,
        serverOptions: this.serverOptions(),
        hooks: hookCommands(this.deps.events.file),
        env: statusEnv,
      });
    } catch (err) {
      this.deps.status?.invalidate(id);
      throw err;
    }

    // 045: archived once the new tmux session exists, so a refused tmux start archives nothing. Accepted (C2.4): if the
    // row insert below fails afterwards, the archived sessions stay archived while the start is refused.
    await this.archiveOverLimit(workspace);

    const row: NewSession = {
      id,
      workspaceId: workspace.id,
      harnessProfileId: profile.id,
      name,
      nameSource: givenName === null ? 'default' : 'user',
      model: values.model,
      initialPrompt: values.prompt,
      tmuxName,
      createdAt: this.now(),
      directory: override,
      agentSessionId,
    };
    try {
      const tilesBefore = this.deps.store.listForWorkspace(workspace.id).length;
      const inserted = this.deps.store.insert(row);
      // The frame layout is cosmetic: a failure there must not fail a start that has already recorded its session.
      try {
        this.deps.tileAdded?.(workspace.id, tilesBefore);
      } catch {
        // Keep the frame as it is; the session is recorded.
      }
      // A session without a given name takes its name from the initial prompt at start (021).
      const autoName = givenName === null && input.initialPrompt != null ? deriveAutoName(input.initialPrompt) : null;
      const session = autoName !== null && this.deps.store.setAutoName(id, autoName) ? this.require(id) : inserted;
      // Only a recorded session is marked starting: a failed insert leaves no status behind (009).
      this.deps.status?.started?.(id, profile.builtIn, profile.provider, cwd, input.statusOff === true);
      // What is fixed at creation must not fail a recorded start.
      await this.deps.created?.(id, cwd).catch((err: unknown) => console.warn(`Could not set up the views of ${id}:`, err));
      return session;
    } catch (err) {
      this.deps.status?.invalidate(id);
      // Never leave an unrecorded tmux session of this app behind; say so if it could not be removed.
      const killed = await this.deps.tmux.killSession(tmuxName);
      if (killed.code !== 0) {
        throw new Error(`${(err as Error).message}; tmux session ${tmuxName} was not removed: ${killed.stderr.trim() || `exit ${killed.code}`}`);
      }
      throw err;
    }
  }

  // 045: makes room for one more active session in the workspace. Idle sessions are archived oldest first; running ones
  // only when no idle one is left (all running: the oldest of all). Returns how many were archived.
  private async archiveOverLimit(workspace: Workspace): Promise<number> {
    const limit = this.deps.sessionLimit?.(workspace.id, workspace.projectId) ?? 0;
    if (limit === 0 || !this.deps.archive) return 0;
    const active = this.deps.store.listForWorkspace(workspace.id);
    const excess = active.length + 1 - limit;
    if (excess <= 0) return 0;
    const idle = active.filter((session) => session.status !== 'running');
    const running = active.filter((session) => session.status === 'running');
    const victims = [...idle, ...running].slice(0, excess);
    // One victim that cannot be archived does not stop the others or the start (the new session takes its place).
    let archived = 0;
    for (const session of victims) {
      try {
        await this.deps.archive(session, this.now());
        archived += 1;
      } catch (err) {
        console.warn(`Could not archive ${session.id} to make room for a new session:`, err);
      }
    }
    if (archived > 0) this.deps.onAutoArchived?.({ workspaceId: workspace.id, count: archived, limit });
    return archived;
  }

  private serverOptions(): NewSessionInput['serverOptions'] {
    const style = this.deps.windowStyle?.();
    return style === undefined ? SERVER_OPTIONS : [...SERVER_OPTIONS, { scope: 'global', key: 'window-style', value: style }];
  }

  // End session: signals the harness process only. The tmux session and its dead pane stay (remain-on-exit).
  // SIGTERM, then SIGHUP, then SIGKILL, until the pane is dead; throws when it is still alive after all three.
  // The exit is recorded when the pane dies (pane-died event or reconciliation), as reason killed.
  end(id: string): Promise<Session> {
    return this.stop(id);
  }

  // `onSignal` runs once, right before the first signal: not at all when the harness had already ended by itself.
  private async stop(id: string, onSignal?: () => void): Promise<Session> {
    const session = this.running(id);
    const panes = await this.deps.tmux.panes();
    // tmux did not answer: the session is not ended, and the caller must know that.
    if (panes === null) throw new Error(`tmux did not answer; session ${id} was not ended`);
    const pane = panes.find((p) => p.sessionName === session.tmuxName);
    if (!pane || pane.dead || pane.pid === null) {
      await this.reconcile();
      return this.require(id);
    }
    // The session may have ended while the pane list was read: then its pid may be gone or reused, so do nothing.
    if (this.require(id).status !== 'running') return this.require(id);
    onSignal?.();
    this.deps.store.setKillRequested(id);
    const grace = this.deps.endGraceMs ?? END_GRACE_MS;
    const steps = [
      ['SIGTERM', grace.term],
      ['SIGHUP', grace.hup],
      ['SIGKILL', grace.kill],
    ] as const;
    for (const [signal, waitMs] of steps) {
      try {
        this.signal(pane.pid, signal);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'ESRCH') throw err;
      }
      if (await this.paneStopped(id, session.tmuxName, pane.pid, waitMs)) return this.settledAfterStop(id);
    }
    throw new Error('The process is still running, or tmux did not confirm that it stopped.');
  }

  // The pane is gone or dead, but its exit event may not be drained yet, or tmux may not have read the exit status of
  // a pane that just died. A row left running would be invisible to reconciliation once the caller archives it
  // (listLive skips archived rows), so it is recorded here: reconciled until it ends, for a short while.
  private async settledAfterStop(id: string): Promise<Session> {
    const deadline = Date.now() + END_SETTLE_MS;
    while (this.require(id).status === 'running') {
      await this.reconcile();
      if (this.require(id).status !== 'running' || Date.now() >= deadline) break;
      await new Promise((resolve) => setTimeout(resolve, END_POLL_MS));
    }
    return this.require(id);
  }

  // Resume (036): restarts the harness on its stored conversation in the same session row. Goes through the start queue.
  resume(id: string, size: { cols: number; rows: number }): Promise<Session> {
    const run = this.startQueue.then(() => this.resumeOne(id, size));
    this.startQueue = run.catch(() => undefined);
    return run;
  }

  // Restart harness (087): stops the harness like End session and starts it again like Resume, as one queued step. A
  // second call for a session whose restart is in flight gets the same result.
  restart(id: string, size: { cols: number; rows: number }): Promise<Session> {
    const inFlight = this.restartRuns.get(id);
    if (inFlight) return inFlight;
    const run = this.startQueue.then(() => this.restartOne(id, size)).finally(() => this.restartRuns.delete(id));
    this.restartRuns.set(id, run);
    this.startQueue = run.catch(() => undefined);
    return run;
  }

  // True while restart is stopping this session's harness: that end is not an event for its orchestrator (087).
  isStoppingForRestart(id: string): boolean {
    return this.stoppingForRestart.has(id);
  }

  private async restartOne(id: string, size: { cols: number; rows: number }): Promise<Session> {
    const session = this.require(id);
    if (session.deletedAt !== null) throw new Error('This session is archived and cannot be restarted.');
    if (session.status !== 'running') throw new Error(SESSION_NOT_RUNNING);
    if (session.agentSessionId === null) throw new Error('This session has no stored conversation to resume.');
    this.restartCount.set(id, (this.restartCount.get(id) ?? 0) + 1);
    this.restarting.add(id);
    try {
      let signalled = false;
      let stopped: Session;
      try {
        stopped = await this.stop(id, () => {
          signalled = true;
          this.stoppingForRestart.add(id);
        });
      } finally {
        this.stoppingForRestart.delete(id);
      }
      if (stopped.status === 'running') throw new Error('The process is still running, or tmux did not confirm that it stopped.');
      if (!signalled) throw new Error(SESSION_NOT_RUNNING);
      try {
        return await this.resumeOne(id, size);
      } catch (err) {
        // The row stays `killed`, also when its tmux session was already removed: a `lost` one would resume on open.
        this.failedStarts.add(id);
        throw err;
      }
    } finally {
      this.restarting.delete(id);
    }
  }

  private async resumeOne(id: string, size: { cols: number; rows: number }): Promise<Session> {
    const session = this.deps.store.get(id);
    if (!session) throw new Error(`Session ${id} does not exist`);
    if (session.deletedAt !== null) throw new Error('This session is archived and cannot be resumed.');
    if (session.status === 'running') throw new Error('This session is still running.');
    if (session.agentSessionId === null) throw new Error('This session has no stored conversation to resume.');
    const agentSessionId = session.agentSessionId;

    const guard = await this.deps.guard();
    if (!guard.allowed) throw new Error(`${guard.reason} ${guard.command}`);

    const workspace = this.deps.projects.getWorkspace(session.workspaceId);
    if (!workspace) throw new Error('The workspace of this session does not exist.');
    const project = this.deps.projects.getProject(workspace.projectId);
    const cwd = session.directory ?? workspace.directory ?? project?.directory ?? null;
    if (cwd === null || !isExistingDirectory(cwd)) throw new Error(`The session directory does not exist: ${cwd ?? '(none)'}`);

    const profile = this.deps.profiles.get(session.harnessProfileId);
    if (!profile) throw new Error('The harness profile does not exist.');
    if (!agentIdFlagKind(profile.builtIn)) throw new Error(`${profile.name} cannot resume a conversation.`);
    if (profile.resolvedPath === null) throw new Error(`${profile.name} is not found on this machine.`);

    const passed = this.passedEnv();
    // Only the profile env: the env of the original start (input.env) is not stored, and resume does not replay it.
    const env = { ...passed, ...profile.env, ...harnessEnv(profile.builtIn) };
    const hookArgs =
      (await this.deps.status?.harnessArgs?.(profile.builtIn, { command: profile.resolvedPath, args: profile.args, env, cwd, sessionId: id, workspaceId: workspace.id })) ?? [];
    const command = buildSessionCommand({
      command: profile.resolvedPath,
      args: [...profile.args, ...hookArgs, '--resume', agentSessionId],
      env,
      templates: { model: profile.modelTemplate, prompt: profile.promptTemplate },
      model: session.model,
      // Never the initial prompt on a resume (036).
      prompt: null,
    });

    // A dead tmux session of this row (remain-on-exit) is replaced under the same name. Its result is not checked: a
    // lost session has no tmux session to kill, and createSession reports a name that is still taken.
    await this.deps.tmux.killSession(session.tmuxName);
    // The old pane's pane-died event may still be queued. The row is ended, so drainEvents skips it now; once the row
    // is reopened it would end the new session with the old exit.
    this.drainEvents();
    try {
      await this.deps.tmux.createSession({
        name: session.tmuxName,
        cols: size.cols,
        rows: size.rows,
        cwd,
        command,
        serverOptions: this.serverOptions(),
        hooks: hookCommands(this.deps.events.file),
        env: this.deps.status?.environment(id) ?? {},
      });
    } catch (err) {
      this.deps.status?.invalidate(id);
      throw new Error(`The session could not be started: ${(err as Error).message}`);
    }
    // The new pane's id is needed before the row is running again (036, review C1.1). Until it is read, no pane-died counts.
    this.resumedPanes.set(session.tmuxName, null);
    this.resumedPanes.set(session.tmuxName, await this.newPane(session.tmuxName));
    this.deps.store.reopen(id);
    this.failedStarts.delete(id);
    this.deps.onResumed?.(id);
    // Resumable sessions are Claude Code and omp (never status off, which is the cursor-agent child case): tracked.
    this.deps.status?.started?.(id, profile.builtIn, profile.provider, cwd, false);
    this.deps.status?.conversationResumed?.(id);
    return this.require(id);
  }

  // The id and pid of the pane of a just created tmux session. tmux answers at once; a few tries cover a slow answer. Null
  // when either cannot be read: the resumed row then takes no pane-died, and reconciliation decides.
  private async newPane(tmuxName: string): Promise<ResumedPane | null> {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const pane = (await this.deps.tmux.panes())?.find((p) => p.sessionName === tmuxName);
      if (pane?.paneId && pane.pid !== null) return { paneId: pane.paneId, pid: pane.pid };
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    return null;
  }

  // Environment every harness start gets (001 login-shell variables, 016 sehd on PATH).
  private passedEnv(): Record<string, string> {
    const passed: Record<string, string> = {};
    for (const [key, value] of Object.entries(this.deps.baseEnv())) {
      if (value !== undefined && PASSED_ENV_KEYS(key)) passed[key] = value;
    }
    const binDir = this.deps.status?.binDir;
    if (binDir !== undefined) passed.PATH = passed.PATH ? `${binDir}:${passed.PATH}` : binDir;
    return passed;
  }

  // Waits until the signalled process no longer runs in the pane. False when that was not seen in time.
  private async paneStopped(id: string, tmuxName: string, pid: number, waitMs: number): Promise<boolean> {
    const deadline = Date.now() + waitMs;
    for (;;) {
      const panes = await this.deps.tmux.panes();
      // Events or reconciliation may have ended the session meanwhile.
      if (this.require(id).status !== 'running') return true;
      if (panes !== null && !panes.some((p) => p.sessionName === tmuxName && p.pid === pid && !p.dead)) return true;
      if (Date.now() >= deadline) return false;
      await new Promise((resolve) => setTimeout(resolve, END_POLL_MS));
    }
  }

  // A session with a default name takes its name from the first qualifying prompt reported by a harness hook (021).
  // Returns true when the name was set; an auto or user name is never replaced.
  autoNameFromPrompt(id: string, prompt: string): boolean {
    const derived = deriveAutoName(prompt);
    return derived !== null && this.deps.store.setAutoName(id, derived);
  }

  rename(id: string, name: string): Session {
    const trimmed = name.trim();
    if (trimmed === '') throw new Error('A session name cannot be empty');
    this.require(id);
    this.deps.store.rename(id, trimmed);
    return this.require(id);
  }

  // Every live session's status, as one string: compared before and after an exit check to tell the window (006).
  statesFingerprint(): string {
    return JSON.stringify(this.deps.store.listLive().map((s) => [s.id, s.status, s.exitReason]));
  }

  // Running sessions as panes, taken before an exit check so their screen can be stored after it (006).
  runningPanes(): { sessionId: string; tmuxName: string }[] {
    return this.deps.store
      .listLive()
      .filter((s) => s.status === 'running' && s.exitReason === null)
      .map((s) => ({ sessionId: s.id, tmuxName: s.tmuxName }));
  }

  // Reads the hook event file and applies its events to running sessions.
  // A pane-died event counts for a resumed name only when it names the resumed pane's pid (an event without a pid never does).
  private isResumedPane(tmuxName: string, panePid: number | null): boolean {
    const pane = this.resumedPanes.get(tmuxName);
    return pane !== null && pane !== undefined && panePid === pane.pid;
  }

  drainEvents(): void {
    for (const event of this.deps.events.drain()) {
      const session = this.deps.store.listLive().find((s) => s.tmuxName === event.sessionName);
      if (!session || session.status !== 'running') continue;
      // A resumed name (036): only the resumed pane's own exit ends the row; the replaced session's events are ignored.
      const resumed = this.resumedPanes.has(session.tmuxName);
      if (event.kind === 'pane-died') {
        if (resumed && !this.isResumedPane(session.tmuxName, event.panePid)) continue;
        this.endRow(session.id, { exitCode: event.exitStatus, exitReason: session.killRequested ? 'killed' : null });
      } else {
        if (resumed) continue;
        this.endRow(session.id, { exitCode: null, exitReason: 'lost' });
      }
    }
  }

  // After the first reconciliation of an app start: running sessions whose tmux session still exists are tracked again.
  // `only`: the sessions that were running at app start, when the check ran later (007 Retry).
  async resumeSurvivors(only?: readonly string[]): Promise<void> {
    const running = this.deps.store.listLive().filter((s) => s.status === 'running' && (only === undefined || only.includes(s.id)));
    if (running.length === 0) return;
    const names = await this.deps.tmux.sessionNames();
    if (names === null) return;
    for (const session of running) {
      if (!names.has(session.tmuxName)) continue;
      const workspace = this.deps.projects.getWorkspace(session.workspaceId);
      const project = workspace ? this.deps.projects.getProject(workspace.projectId) : null;
      const cwd = session.directory ?? workspace?.directory ?? project?.directory ?? null;
      const profile = this.deps.profiles.get(session.harnessProfileId);
      if (profile === null || cwd === null) continue;
      this.deps.status?.resumed?.(session.id, profile.builtIn, profile.provider, cwd);
    }
  }

  // Reconciliation: events first, then the server's own state. Missing server or missing tmux session → lost.
  async reconcile(): Promise<ReconcileResult> {
    this.drainEvents();
    // Snapshot before any await: a session started during the tmux queries is not in it, so it is never judged lost.
    const snapshot = this.deps.store.listLive();
    const state = await this.deps.tmux.serverState();
    // Unknown (tmux could not be run): change nothing; losing sessions is not reversible.
    if (state === 'unknown') {
      const reason = this.deps.tmux.lastFailure;
      return { ok: false, reason: reason === undefined ? 'tmux did not answer.' : reason };
    }
    const serverUp = state === 'running';
    const names = serverUp ? await this.deps.tmux.sessionNames() : new Set<string>();
    const panes = serverUp ? await this.deps.tmux.panes() : [];
    // A failed query is unknown, not "no sessions": change nothing.
    if (names === null || panes === null) return { ok: false, reason: 'tmux did not answer.' };
    for (const seen of snapshot) {
      // Re-read: events or another operation may have ended the session during the awaits above.
      const session = this.deps.store.get(seen.id);
      if (!session || session.deletedAt !== null || session.status !== seen.status) continue;
      const present = names.has(session.tmuxName);
      if (!present) {
        this.markGone(session);
        continue;
      }
      const pane = panes.find((p) => p.sessionName === session.tmuxName);
      if (session.status === 'running' && pane?.dead) {
        // tmux sets pane_dead when the pty closes and the exit status when it has reaped the process. Between the two
        // the status is unknown: the row waits for the pane-died event or the next reconciliation. tmux 3.4 on Linux
        // sometimes never records a status (a fast-exiting process under load: dead, no status, no signal): after the
        // wait the row ends without a code, as it must not stay running for good.
        if (pane.deadStatus === null && !pane.deadSignalled) {
          const since = this.unsettledSince.get(session.id) ?? Date.now();
          this.unsettledSince.set(session.id, since);
          if (Date.now() - since < (this.deps.unsettledPaneMs ?? UNSETTLED_PANE_MS)) continue;
        }
        this.unsettledSince.delete(session.id);
        this.endRow(session.id, { exitCode: pane.deadStatus, exitReason: session.killRequested ? 'killed' : null });
      }
    }
    return { ok: true };
  }

  // The open view's PTY client ended: has-session for that session only.
  async onViewClosed(id: string): Promise<Session | null> {
    const before = this.deps.store.get(id);
    if (!before || before.deletedAt !== null) return before;
    const restarts = this.restartCount.get(id);
    const present = await this.deps.tmux.hasSession(before.tmuxName);
    // Unknown (tmux did not answer): change nothing.
    // A restart replaces the tmux session: an answer from before or during one says nothing about the new one (087).
    if (present === null || this.restarting.has(id) || this.restartCount.get(id) !== restarts) return this.deps.store.get(id);
    // Re-read: events may have ended the session during the await; markGone works from the current row.
    const current = this.deps.store.get(id);
    if (current && current.deletedAt === null && !present) this.markGone(current);
    return this.deps.store.get(id);
  }

  async attachCommand(id: string): Promise<{ file: string; args: string[] }> {
    const session = this.require(id);
    return { file: 'tmux', args: this.deps.tmux.attachArgs(session.tmuxName) };
  }

  async capture(id: string, mode: 'screen' | 'history'): Promise<string> {
    return this.deps.tmux.capture(this.require(id).tmuxName, mode === 'history');
  }

  // History search jump (006 D17): copy-mode on the pane at that history line. An ended session's dead pane can be
  // searched and jumped in; a lost one has no pane.
  async jumpTo(id: string, line: number): Promise<void> {
    const session = this.require(id);
    if (session.exitReason === 'lost') throw new Error('This session ended and has no live terminal.');
    try {
      await this.deps.tmux.copyModeAt(session.tmuxName, line);
    } catch (err) {
      // The pane may be gone: reconcile so the list shows it, then say what happened in plain words.
      await this.reconcile();
      throw new Error(`The session's terminal could not be reached. ${(err as Error).message}`);
    }
  }

  // Every end of a session goes through here, so its token is invalidated with it (008).
  private endRow(id: string, outcome: { exitCode: number | null; exitReason: ExitReason | null }): void {
    this.deps.store.end(id, outcome, this.now());
    this.deps.status?.invalidate(id);
    // The session has ended: its scrollback is stored from the dead pane (014). Errors do not change the end.
    this.deps.onEnded?.(id);
  }

  private markGone(session: Session): void {
    if (session.status === 'running') {
      this.endRow(session.id, { exitCode: null, exitReason: 'lost' });
    } else if (session.exitReason !== 'lost' && !this.restarting.has(session.id) && !this.failedStarts.has(session.id)) {
      this.deps.store.markLost(session.id, this.now());
    }
  }

  private require(id: string): Session {
    const session = this.deps.store.get(id);
    if (!session) throw new Error(`Session ${id} does not exist`);
    return session;
  }

  private running(id: string): Session {
    const session = this.require(id);
    if (session.status !== 'running') throw new Error(`Session ${id} has already ended`);
    return session;
  }
}
