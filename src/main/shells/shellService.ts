import { createHash } from 'node:crypto';
import { existsSync, statSync } from 'node:fs';
import type { ShellScopeKind } from '../../shared/api';
import { resolveView } from '../worktrees/viewRoot';
import { buildSessionCommand } from '../sessions/command';
import { SERVER_OPTIONS } from '../sessions/sessionService';
import type { TmuxServer } from '../sessions/tmuxServer';

// In-app shell (029): one login shell per scope object (session, workspace, project), kept in the app's tmux server.
// A shell is not a session: no store row, no status, no hooks, no SEHD_* variables, no sehd bin dir on PATH.

export interface ShellScope {
  kind: ShellScopeKind;
  id: string;
  // A worktree (061): the requested path, validated when a shell starts. Absent: the scope's own shell.
  worktree?: string | null;
  // The seh project that lists the worktree (113).
  project?: string;
}

export type ShellState = 'absent' | 'running' | 'exited';

export interface ShellStart {
  tmuxName: string;
  // true: the live shell of this scope was shown, nothing was started.
  reused: boolean;
  cwd: string;
}

export interface ShellSessionLookup {
  directory: string | null;
  workspaceId: string;
}

export interface ShellWorkspaceLookup {
  directory: string | null;
  projectId: string;
}

export interface ShellProjectLookup {
  directory: string | null;
}

export interface ShellServiceDeps {
  tmux: Pick<TmuxServer, 'hasSession' | 'panes' | 'createSession' | 'killSession' | 'attachArgs' | 'sessionNames' | 'setWindowOption'>;
  sessions: { get(id: string): ShellSessionLookup | null };
  projects: {
    getWorkspace(id: string): ShellWorkspaceLookup | null;
    getProject(id: string): ShellProjectLookup | null;
  };
  // The app's login-shell environment (001). Only PATH, LANG and LC_* are passed on, as for sessions.
  baseEnv: () => NodeJS.ProcessEnv;
  // Shell candidates, in order: $SHELL, then the fallbacks.
  exists?: (path: string) => boolean;
}

const isPassedEnvKey = (key: string): boolean => key === 'PATH' || key === 'LANG' || key.startsWith('LC_');
const FALLBACK_SHELLS = ['/bin/zsh', '/bin/bash'] as const;

export function shellTmuxName(scope: ShellScope): string {
  const base = `seh-shell-${scope.kind}-${scope.id}`;
  if (!scope.worktree) return base;
  // A worktree's shell has its own tmux session: the hash of the requested path (validated again on start).
  return `${base}-wt${createHash('sha1').update(scope.worktree).digest('hex').slice(0, 12)}`;
}

function isExistingDirectory(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

export class ShellService {
  private readonly exists: (path: string) => boolean;
  // One operation per scope at a time: a second "Open shell" waits for the first and then reuses its shell.
  private readonly queues = new Map<string, Promise<void>>();

  constructor(private readonly deps: ShellServiceDeps) {
    this.exists = deps.exists ?? existsSync;
  }

  // The directory the scope's shell starts in (029): session → its directory, else its workspace's, else its project's.
  // The renderer's rule is shellDirectoryOf in src/renderer/shells/shellDirectory.ts: change both together.
  cwdFor(scope: ShellScope): string | null {
    if (scope.kind === 'project') return this.deps.projects.getProject(scope.id)?.directory ?? null;
    if (scope.kind === 'workspace') {
      const workspace = this.deps.projects.getWorkspace(scope.id);
      if (!workspace) throw new Error(`Workspace ${scope.id} does not exist`);
      return workspace.directory ?? this.deps.projects.getProject(workspace.projectId)?.directory ?? null;
    }
    const session = this.deps.sessions.get(scope.id);
    if (!session) throw new Error(`Session ${scope.id} does not exist`);
    if (session.directory !== null) return session.directory;
    return this.cwdFor({ kind: 'workspace', id: session.workspaceId });
  }

  // Liveness: the tmux session exists and its pane runs. A dead pane (remain-on-exit) is `exited`; no tmux session is `absent`.
  // null when tmux did not answer: the caller must not treat that as absent.
  async state(scope: ShellScope): Promise<ShellState | null> {
    const name = shellTmuxName(scope);
    const panes = await this.deps.tmux.panes();
    if (panes === null) return null;
    const pane = panes.find((p) => p.sessionName === name);
    if (!pane) return 'absent';
    return pane.dead ? 'exited' : 'running';
  }

  // Opens the scope's shell: shows the live one, or starts a new one (also after the previous one exited).
  // `directory` (046) replaces the scope's cwd for a new shell only; a running shell is shown as it is.
  start(scope: ShellScope, directory?: string): Promise<ShellStart> {
    return this.queued(shellTmuxName(scope), () => this.startOne(scope, directory));
  }

  // Start and end of one scope run one at a time, so an end never overtakes a start still in progress.
  private queued<T>(key: string, task: () => Promise<T>): Promise<T> {
    const run = (this.queues.get(key) ?? Promise.resolve()).catch(() => undefined).then(task);
    const tail = run.then(
      () => undefined,
      () => undefined,
    );
    this.queues.set(key, tail);
    void tail.then(() => {
      if (this.queues.get(key) === tail) this.queues.delete(key);
    });
    return run;
  }

  private async startOne(scope: ShellScope, directory?: string): Promise<ShellStart> {
    const cwd = scope.worktree ? await this.worktreeCwd(scope) : (directory ?? this.cwdFor(scope));
    if (cwd === null || cwd === '') throw new Error('No directory set');
    if (!isExistingDirectory(cwd)) throw new Error(`Can't start a shell: the folder ${cwd} no longer exists.`);

    const name = shellTmuxName(scope);
    const state = await this.state(scope);
    if (state === null) throw new Error('tmux did not answer; no shell was started.');
    if (state === 'running') {
      await this.useAppBackground(name);
      return { tmuxName: name, reused: true, cwd };
    }
    if (state === 'exited') {
      // The dead pane is replaced by a new shell; the old session is removed first.
      const removed = await this.deps.tmux.killSession(name);
      if (removed.code !== 0) throw new Error(`The exited shell could not be removed: ${removed.stderr.trim() || `exit ${removed.code}`}`);
    }

    await this.deps.tmux.createSession({
      name,
      cols: 80,
      rows: 24,
      cwd,
      command: this.command(),
      serverOptions: SERVER_OPTIONS,
      hooks: [],
    });
    await this.useAppBackground(name);
    return { tmuxName: name, reused: false, cwd };
  }

  // The worktree's real path, only if git lists it for the scope's repository (061). Otherwise the start is refused.
  private async worktreeCwd(scope: ShellScope): Promise<string> {
    const defaultRoot = this.cwdFor(scope);
    if (defaultRoot === null || defaultRoot === '') throw new Error('No directory set');
    return (await resolveView(defaultRoot, scope.project, scope.worktree, 'repo')).root;
  }

  // The server-wide window-style paints every cell of a session with the app theme's terminal colours. A shell's window
  // uses the default colours instead, so the side pane's own terminal background shows (its --term-bg). A refusal
  // leaves the server style in place: the shell still works.
  private async useAppBackground(name: string): Promise<void> {
    await this.deps.tmux.setWindowOption(name, 'window-style', 'default').catch(() => undefined);
  }

  // The login shell, run through `exec env …` like a session command. No SEHD_* and no sehd bin dir.
  command(): string {
    const base = this.deps.baseEnv();
    const env: Record<string, string> = {};
    for (const [key, value] of Object.entries(base)) {
      if (value !== undefined && isPassedEnvKey(key)) env[key] = value;
    }
    const shell = this.loginShell(base.SHELL);
    return buildSessionCommand({
      command: shell,
      args: ['-l'],
      env,
      templates: { model: '', prompt: '' },
      model: null,
      prompt: null,
    });
  }

  loginShell(preferred: string | undefined): string {
    const candidates = [preferred, ...FALLBACK_SHELLS];
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && candidate.startsWith('/') && this.exists(candidate)) return candidate;
    }
    throw new Error('No login shell was found (checked $SHELL, /bin/zsh, /bin/bash).');
  }

  // Attach target for the shell view (the open-view PTY). Only a live shell can be attached.
  async attachCommand(scope: ShellScope): Promise<{ file: string; args: string[] }> {
    const name = shellTmuxName(scope);
    const state = await this.state(scope);
    if (state === 'absent') throw new Error('The shell is not running.');
    if (state === null) throw new Error('tmux did not answer; the shell cannot be attached.');
    return { file: 'tmux', args: this.deps.tmux.attachArgs(name) };
  }

  // Ends the shell (SIGHUP to its processes, via kill-session). A missing shell is already ended.
  // A session's end (archive, restore, delete) also ends the terminals it opened in worktrees (061): they belong to the
  // session and would otherwise run on in tmux with nothing to close them.
  async end(scope: ShellScope): Promise<void> {
    await this.endName(shellTmuxName(scope));
    if (scope.kind !== 'session' || scope.worktree) return;
    const names = await this.deps.tmux.sessionNames();
    if (names === null) throw new Error('tmux did not answer; the worktree shells of the session were not ended.');
    const prefix = `seh-shell-session-${scope.id}-wt`;
    for (const name of names) {
      if (name.startsWith(prefix)) await this.endName(name);
    }
  }

  private endName(name: string): Promise<void> {
    return this.queued(name, async () => {
      const has = await this.deps.tmux.hasSession(name);
      if (has === null) throw new Error(`tmux did not answer; the shell ${name} was not ended.`);
      if (has === false) return;
      const killed = await this.deps.tmux.killSession(name);
      if (killed.code !== 0) throw new Error(`The shell could not be ended: ${killed.stderr.trim() || `exit ${killed.code}`}`);
    });
  }

  // Ends every shell the tmux server runs (quit with "end sessions"). Returns how many were ended.
  async endAll(): Promise<number> {
    const names = await this.deps.tmux.sessionNames();
    if (names === null) throw new Error('tmux did not answer; the shells were not ended.');
    let ended = 0;
    for (const name of names) {
      if (!/^seh-shell-(session|workspace|project)-/.test(name)) continue;
      await this.endName(name);
      ended += 1;
    }
    return ended;
  }
}
