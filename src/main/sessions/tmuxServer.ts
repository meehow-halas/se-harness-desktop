import { execFile, spawn } from 'node:child_process';

export interface TmuxResult {
  code: number;
  stdout: string;
  stderr: string;
  // tmux is not installed.
  notFound?: boolean;
}

export interface PaneInfo {
  sessionName: string;
  pid: number | null;
  dead: boolean;
  deadStatus: number | null;
  // The harness was killed by a signal: it has no exit status. A dead pane with neither is not settled yet: tmux
  // sets pane_dead when the pty closes, and the exit status only once it has reaped the process.
  deadSignalled: boolean;
  // tmux pane id (`%12`): unique on the server, so an event of a replaced pane can be told apart (036). Null: unknown.
  paneId: string | null;
}

export interface NewSessionInput {
  name: string;
  cols: number;
  rows: number;
  cwd: string;
  command: string;
  serverOptions: readonly { scope: 'global' | 'server'; key: string; value: string }[];
  hooks: readonly { event: 'pane-died' | 'session-closed'; command: string }[];
  // Session environment (008): holds the session token, so it never goes into command arguments (`ps` shows those). The
  // values travel in the tmux client's environment and `update-environment` copies them into the new session.
  env?: Readonly<Record<string, string>>;
}

// Global options that only newer tmux versions know (`since`: the first version, as major + minor / 100).
// pane-scrollbars (tmux 3.6): the history lives in tmux (the terminal shows tmux's screen, with no scrollback of its own),
// so tmux draws the vertical scrollbar of each pane.
export const OPTIONAL_GLOBAL_OPTIONS: readonly { key: string; value: string; since: number }[] = [
  { key: 'pane-scrollbars', value: 'on', since: 3.06 },
];

// pane-scrollbars-style came with pane-scrollbars (tmux 3.6).
const SCROLLBAR_STYLE_SINCE = 3.06;

// Shared by every TmuxServer: the binary is the same for the whole process.
let tmuxVersionRead: Promise<number | null> | null = null;

// `tmux 3.8`, `tmux 3.6a`, `tmux next-3.7` → 3.08, 3.06, 3.07; null when no version is found.
export function parseTmuxVersion(text: string): number | null {
  const m = /(\d+)\.(\d+)/.exec(text);
  return m ? Number(m[1]) + Number(m[2]) / 100 : null;
}

// Wraps the tmux CLI on the app's dedicated server (`tmux -L <socket>`). Arguments go as argv, never through a shell.
export class TmuxServer {
  // Why the last server check failed; null when tmux is not installed (003 reports that). Unset before any failure.
  lastFailure: string | null | undefined;

  constructor(readonly socket: string) {}

  private argv(args: readonly string[]): string[] {
    return ['-L', this.socket, ...args];
  }

  run(args: readonly string[]): Promise<TmuxResult> {
    return new Promise((resolve) => {
      execFile('tmux', this.argv(args), { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }, (err, stdout, stderr) => {
        // A failure to run tmux at all (no binary, no exit code) is -1: unknown, not "server missing".
        const code = err === null ? 0 : typeof err.code === 'number' ? err.code : -1;
        resolve({ code, stdout: String(stdout), stderr: String(stderr), notFound: (err?.code as unknown) === 'ENOENT' });
      });
    });
  }

  async exec(args: readonly string[]): Promise<string> {
    const r = await this.run(args);
    if (r.code !== 0) throw new Error(`tmux ${args[0]} failed: ${r.stderr.trim() || `exit ${r.code}`}`);
    return r.stdout;
  }

  // running / absent (tmux says no server on this socket) / unknown (tmux could not be run or answered otherwise).
  async serverState(): Promise<'running' | 'absent' | 'unknown'> {
    const r = await this.run(['list-sessions', '-F', '#{session_name}']);
    if (r.code === 0) return 'running';
    // Only "no socket" means absent; a permission or other connection error is unknown.
    if (/no server running|error connecting to .*No such file or directory/.test(r.stderr)) return 'absent';
    this.lastFailure = r.notFound ? null : r.stderr.trim() || 'tmux did not answer.';
    return 'unknown';
  }

  // null when tmux did not answer: the caller must not treat that as "no sessions".
  async sessionNames(): Promise<Set<string> | null> {
    const r = await this.run(['list-sessions', '-F', '#{session_name}']);
    if (r.code !== 0) return null;
    return new Set(r.stdout.split('\n').filter((line) => line !== ''));
  }

  // tmux turns tabs in -F output into "_", so fields are separated by "|" (generated session names never contain it).
  // null when tmux did not answer (same meaning as sessionNames).
  async panes(): Promise<PaneInfo[] | null> {
    const r = await this.run(['list-panes', '-a', '-F', '#{session_name}|#{pane_pid}|#{pane_dead}|#{pane_dead_status}|#{pane_id}|#{pane_dead_signal}']);
    // No server on this socket yet is "no panes", not "tmux did not answer" (same rule as serverState).
    if (r.code !== 0 && /no server running|error connecting to .*No such file or directory/.test(r.stderr)) return [];
    if (r.code !== 0) return null;
    return r.stdout
      .split('\n')
      .filter((line) => line !== '')
      .map((line) => {
        const [sessionName = '', pid = '', dead = '', status = '', paneId = '', signal = ''] = line.split('|');
        return {
          sessionName,
          pid: /^\d+$/.test(pid) ? Number(pid) : null,
          dead: dead === '1',
          deadStatus: /^\d+$/.test(status) ? Number(status) : null,
          deadSignalled: signal !== '',
          paneId: /^%\d+$/.test(paneId) ? paneId : null,
        };
      });
  }

  // true / false (definitely gone: no session or no server) / null (tmux did not answer: unknown).
  async hasSession(name: string): Promise<boolean | null> {
    const r = await this.run(['has-session', '-t', `=${name}`]);
    if (r.code === 0) return true;
    if (/can't find session|no server running|No such file or directory/.test(r.stderr)) return false;
    return null;
  }

  // The pane's visible text (009: trust dialog check). null when tmux did not answer or the session is gone.
  async paneText(name: string): Promise<string | null> {
    const r = await this.run(['capture-pane', '-p', '-t', `=${name}:`]);
    return r.code === 0 ? r.stdout : null;
  }

  // The window's last activity time (009: the 60 s idle rule checks that output keeps changing). null when unknown.
  async windowActivity(name: string): Promise<number | null> {
    const r = await this.run(['display-message', '-p', '-t', `=${name}:`, '#{window_activity}']);
    if (r.code !== 0) return null;
    const value = r.stdout.trim();
    return /^\d+$/.test(value) ? Number(value) : null;
  }

  // One tmux invocation: the server (when absent) starts with the first command, which runs with stdio ignored.
  // Options and hooks come before new-session in the same chain, so they are set before the harness can exit.
  async createSession(input: NewSessionInput): Promise<void> {
    const chain: string[] = ['start-server'];
    for (const opt of input.serverOptions) {
      chain.push(';', 'set-option', opt.scope === 'server' ? '-s' : '-g', opt.key, opt.value);
    }
    // Options of newer tmux versions join the chain only where tmux knows them: an unknown option would stop the start.
    for (const [key, value] of await this.newerOptions()) chain.push(';', 'set-option', '-g', key, value);
    for (const hook of input.hooks) {
      chain.push(';', 'set-hook', '-g', hook.event, hook.command);
    }
    const env = input.env ?? {};
    const keys = Object.keys(env);
    // Fixed indexes: repeated session starts overwrite the entries instead of growing the list.
    keys.forEach((key, i) => chain.push(';', 'set-option', '-g', `update-environment[${100 + i}]`, key));
    chain.push(
      ';',
      'new-session',
      '-d',
      '-s',
      input.name,
      '-x',
      String(input.cols),
      '-y',
      String(input.rows),
      '-c',
      input.cwd,
      input.command,
    );
    // A server started by this chain copied the client's environment into its global one: remove the values there.
    for (const key of keys) chain.push(';', 'set-environment', '-g', '-u', key);
    return new Promise<void>((resolve, reject) => {
      const child = spawn('tmux', this.argv(chain), { stdio: 'ignore', env: { ...process.env, ...env } });
      child.on('error', reject);
      child.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`tmux could not start session ${input.name} (exit ${code})`));
      });
    });
  }

  // The installed tmux version (`tmux -V`), read once per process; null when it cannot be read.
  private version(): Promise<number | null> {
    tmuxVersionRead ??= new Promise((resolve) => {
      execFile('tmux', ['-V'], { encoding: 'utf8' }, (err, stdout) => resolve(err === null ? parseTmuxVersion(String(stdout)) : null));
    });
    return tmuxVersionRead;
  }

  // Options of newer tmux versions for a server that is already running (started by an earlier app run): without it,
  // they would wait for the next session start. With no server there is nothing to set.
  async applyNewerOptions(): Promise<void> {
    if ((await this.serverState()) !== 'running') return;
    for (const [key, value] of await this.newerOptions()) await this.run(['set-option', '-g', key, value]);
  }

  // The scrollbar colours of the app theme (tmux 3.6+): kept for the next server start and set on a running server.
  async setScrollbarStyle(style: string): Promise<void> {
    this.scrollbarStyle = style;
    const version = await this.version();
    if (version === null || version < SCROLLBAR_STYLE_SINCE) return;
    if ((await this.serverState()) !== 'running') return;
    await this.run(['set-option', '-g', 'pane-scrollbars-style', style]);
  }

  private scrollbarStyle: string | null = null;

  // The options of newer tmux versions this tmux knows, as key / value pairs.
  private async newerOptions(): Promise<[string, string][]> {
    const version = await this.version();
    if (version === null) return [];
    const options: [string, string][] = OPTIONAL_GLOBAL_OPTIONS.filter((opt) => version >= opt.since).map((opt) => [opt.key, opt.value]);
    if (this.scrollbarStyle !== null && version >= SCROLLBAR_STYLE_SINCE) options.push(['pane-scrollbars-style', this.scrollbarStyle]);
    return options;
  }

  // The app theme's terminal colours (017) for every window of a running server. With no server there is nothing to
  // set: the next start sets it.
  async setWindowStyle(style: string): Promise<void> {
    if ((await this.serverState()) !== 'running') return;
    await this.exec(['set-option', '-g', 'window-style', style]);
  }

  // One window option of a session's window (`set-option -w`), for example a shell's own window-style.
  setWindowOption(name: string, key: string, value: string): Promise<TmuxResult> {
    return this.run(['set-option', '-w', '-t', `=${name}:`, key, value]);
  }

  killSession(name: string): Promise<TmuxResult> {
    return this.run(['kill-session', '-t', `=${name}`]);
  }

  // `colours` keeps the escape sequences (`-e`): the caller reads the attributes (wake checks for dim text).
  capture(name: string, history: boolean, colours = false): Promise<string> {
    // "=name:" is the exact session's active pane (a bare "=name" is a session target, not a pane).
    const target = `=${name}:`;
    const escapes = colours ? ['-e'] : [];
    const args = history
      ? ['capture-pane', '-p', ...escapes, '-J', '-S', '-', '-E', '-', '-t', target]
      : ['capture-pane', '-p', ...escapes, '-t', target];
    return this.exec(args);
  }

  // Jumps to history line `line` (0 = oldest, numbered as capture-pane numbers it): copy-mode on the pane, then the
  // scroll offset that puts that line at the top. tmux's goto-line sets the offset (lines up from the bottom), so the
  // offset is history_size - line.
  async copyModeAt(name: string, line: number): Promise<void> {
    const target = `=${name}:`;
    const history = Number((await this.exec(['display', '-p', '-t', target, '#{history_size}'])).trim());
    if (!Number.isInteger(history) || history < 0) throw new Error(`tmux did not report the history size of ${name}`);
    const offset = Math.min(Math.max(history - line, 0), history);
    await this.exec(['copy-mode', '-t', target]);
    await this.exec(['send-keys', '-t', target, '-X', 'goto-line', String(offset)]);
  }

  attachArgs(name: string): string[] {
    // -E: attaching must not apply `update-environment`, which would drop the session variables the client lacks.
    // -T RGB: the xterm view draws true colour, which tmux cannot tell from TERM; without it colours are rounded (017).
    return this.argv(['-u', '-T', 'RGB', 'attach-session', '-E', '-t', `=${name}`]);
  }
}
