// Open view (006): one `tmux attach` PTY at a time. Opening another session detaches the previous one by killing its
// PTY client; tmux keeps the session running. The PTY is injected so tests can stub only that boundary.

export interface PtyLike {
  onData(listener: (data: string) => void): { dispose(): void };
  onExit(listener: (event: { exitCode: number }) => void): { dispose(): void };
  write(data: string): void;
  resize(cols: number, rows: number): void;
  kill(signal?: string): void;
}

export interface PtySpawnOptions {
  name: string;
  cols: number;
  rows: number;
  cwd: string;
  env: Record<string, string>;
}

export type SpawnPty = (file: string, args: readonly string[], options: PtySpawnOptions) => PtyLike;

export interface AttachTarget {
  file: string;
  args: readonly string[];
}

export type AttachEvent =
  | { kind: 'data'; sessionId: string; data: string }
  | { kind: 'exit'; sessionId: string; exitCode: number };

export interface AttachManagerDeps {
  spawn: SpawnPty;
  env: () => Record<string, string>;
  cwd: () => string;
  emit: (event: AttachEvent) => void;
  // Text the user sent to an attached session (013: omp estimate counts it). Optional.
  onInput?: (sessionId: string, data: string) => void;
}

interface Current {
  sessionId: string;
  pty: PtyLike;
  subscriptions: { dispose(): void }[];
}

export class AttachManager {
  private current: Current | null = null;

  constructor(private readonly deps: AttachManagerDeps) {}

  get openSessionId(): string | null {
    return this.current?.sessionId ?? null;
  }

  // Opens the view for a session at the viewport size. The previous view, if any, is detached first.
  open(sessionId: string, target: AttachTarget, cols: number, rows: number): void {
    this.close();
    const pty = this.deps.spawn(target.file, target.args, {
      name: 'xterm-256color',
      cols,
      rows,
      cwd: this.deps.cwd(),
      env: { ...this.deps.env(), TERM: 'xterm-256color' },
    });
    const current: Current = { sessionId, pty, subscriptions: [] };
    this.current = current;
    current.subscriptions.push(
      pty.onData((data) => {
        if (this.current === current) this.deps.emit({ kind: 'data', sessionId, data });
      }),
    );
    current.subscriptions.push(
      pty.onExit(({ exitCode }) => {
        // Only the view that is still open reports its exit; a detached one was closed on purpose.
        if (this.current !== current) return;
        this.release(current);
        this.deps.emit({ kind: 'exit', sessionId, exitCode });
      }),
    );
  }

  // Input and resize go only to the open view of that session; anything else is ignored.
  input(sessionId: string, data: string): void {
    if (this.current?.sessionId !== sessionId) return;
    this.current.pty.write(data);
    this.deps.onInput?.(sessionId, data);
  }

  // A terminal report from the app itself (017: light / dark mode). Not user input, so onInput is not told.
  report(data: string): void {
    this.current?.pty.write(data);
  }

  resize(sessionId: string, cols: number, rows: number): void {
    if (this.current?.sessionId === sessionId) this.current.pty.resize(cols, rows);
  }

  // Detaches the open view (kills its PTY client). The tmux session keeps running. With a session id, only that
  // session's view is detached: a stale close from an older view never detaches a newer one.
  close(sessionId?: string): void {
    const current = this.current;
    if (!current) return;
    if (sessionId !== undefined && current.sessionId !== sessionId) return;
    this.release(current);
    current.pty.kill();
  }

  private release(current: Current): void {
    if (this.current === current) this.current = null;
    for (const sub of current.subscriptions) sub.dispose();
    current.subscriptions = [];
  }
}
