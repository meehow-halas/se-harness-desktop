import type { Db } from '../db/database';
import type { TmuxResult } from './tmuxServer';

// Tile thumbnails (006). Source: `capture-pane -e -p` (visible screen only, with colours). Refresh: one batched
// `list-panes` for activity, then one chained tmux command for the visible panes that changed. Output of the chain is
// split on a marker printed after each capture (tmux prints it with display-message -p).

// Plain ASCII: tmux display-message -p does not pass control characters through, so a control-character marker
// would never be found.
export function markerFor(tmuxName: string): string {
  return `__SEH_CAPTURE_END_${tmuxName}__`;
}

// `#{session_name}|#{window_activity}` per line → session name → activity. Malformed lines are skipped.
export function parseActivity(stdout: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const line of stdout.split('\n')) {
    const bar = line.indexOf('|');
    if (bar <= 0) continue;
    out.set(line.slice(0, bar), line.slice(bar + 1));
  }
  return out;
}

// One argv for all panes: `capture-pane -e -p -t =<name>: ; display-message -p <marker>` per pane, joined with `;`.
export function buildCaptureChain(tmuxNames: readonly string[]): string[] {
  const args: string[] = [];
  tmuxNames.forEach((name, i) => {
    if (i > 0) args.push(';');
    args.push('capture-pane', '-e', '-p', '-t', `=${name}:`, ';', 'display-message', '-p', markerFor(name));
  });
  return args;
}

// Splits the chain's stdout per pane, in the order the panes were given. A pane whose marker is missing is absent.
export function splitCaptures(stdout: string, tmuxNames: readonly string[]): Map<string, string> {
  const out = new Map<string, string>();
  let rest = stdout;
  for (const name of tmuxNames) {
    const marker = markerFor(name);
    const idx = rest.indexOf(marker);
    if (idx < 0) continue;
    out.set(name, rest.slice(0, idx));
    rest = rest.slice(idx + marker.length);
    if (rest.startsWith('\n')) rest = rest.slice(1);
  }
  return out;
}

export interface LivePane {
  sessionId: string;
  tmuxName: string;
}

export interface ThumbnailUpdate {
  sessionId: string;
  text: string;
}

export interface ThumbnailTmux {
  run(args: readonly string[]): Promise<TmuxResult>;
}

export class ThumbnailStore {
  constructor(private readonly db: Db) {}

  get(sessionId: string): { text: string; capturedAt: string } | null {
    const row = this.db
      .prepare('SELECT text, captured_at FROM session_thumbnails WHERE session_id = ?')
      .get(sessionId) as { text: string; captured_at: string } | undefined;
    return row ? { text: row.text, capturedAt: row.captured_at } : null;
  }

  // One row per session, overwritten (006: stored on close view, end and app exit).
  upsert(sessionId: string, text: string, capturedAt: string): void {
    this.db
      .prepare(
        `INSERT INTO session_thumbnails (session_id, text, captured_at) VALUES (?, ?, ?)
         ON CONFLICT(session_id) DO UPDATE SET text = excluded.text, captured_at = excluded.captured_at`,
      )
      .run(sessionId, text, capturedAt);
  }
}

export interface ThumbnailServiceDeps {
  tmux: ThumbnailTmux;
  store: ThumbnailStore;
  now: () => string;
}

export class ThumbnailService {
  // Last activity seen per tmux session. A pane is captured again only when its activity changed.
  private readonly lastActivity = new Map<string, string>();
  // Last thumbnail per session, in memory. The 2 s refresh writes nothing to the database.
  private readonly memory = new Map<string, string>();
  private visible: LivePane[] = [];

  constructor(private readonly deps: ThumbnailServiceDeps) {}

  // The live tiles on screen. Ended and lost sessions are never passed here (no capture for them).
  setVisible(panes: readonly LivePane[]): void {
    this.visible = [...panes];
  }

  // Last thumbnail: in memory, else the stored one (after a restart), else null (placeholder).
  get(sessionId: string): string | null {
    const live = this.memory.get(sessionId);
    if (live !== undefined) return live;
    return this.deps.store.get(sessionId)?.text ?? null;
  }

  // One refresh tick. Returns the panes whose screen was captured. A failed tmux call changes nothing. A tick that
  // starts while one is still running gets that tick's result: two rounds never overlap.
  tick(): Promise<ThumbnailUpdate[]> {
    if (this.inFlight === null) {
      this.inFlight = this.runTick().finally(() => {
        this.inFlight = null;
      });
    }
    return this.inFlight;
  }

  private inFlight: Promise<ThumbnailUpdate[]> | null = null;

  private async runTick(): Promise<ThumbnailUpdate[]> {
    if (this.visible.length === 0) return [];
    const startedAt = Math.floor(Date.now() / 1000);
    const listed = await this.deps.tmux.run(['list-panes', '-a', '-F', '#{session_name}|#{window_activity}']);
    if (listed.code !== 0) return [];
    const activity = parseActivity(listed.stdout);
    const changed = this.visible.filter((p) => {
      const now = activity.get(p.tmuxName);
      return now !== undefined && now !== this.lastActivity.get(p.tmuxName);
    });
    if (changed.length === 0) return [];
    const names = changed.map((p) => p.tmuxName);
    const captured = await this.deps.tmux.run(buildCaptureChain(names));
    if (captured.code !== 0) return [];
    const texts = splitCaptures(captured.stdout, names);
    const updates: ThumbnailUpdate[] = [];
    for (const pane of changed) {
      const text = texts.get(pane.tmuxName);
      if (text === undefined) continue;
      // Activity has 1 s resolution: output after this capture, in the same second, keeps the value. Such a pane is not
      // recorded, so the next tick captures it again.
      const seen = activity.get(pane.tmuxName) ?? '';
      if (Number(seen) >= startedAt) this.lastActivity.delete(pane.tmuxName);
      else this.lastActivity.set(pane.tmuxName, seen);
      this.memory.set(pane.sessionId, text);
      updates.push({ sessionId: pane.sessionId, text });
    }
    return updates;
  }

  // Captures one pane now (close view, end, app exit) and stores it. Returns null when tmux did not answer.
  async captureNow(pane: LivePane): Promise<string | null> {
    const captured = await this.deps.tmux.run(buildCaptureChain([pane.tmuxName]));
    if (captured.code !== 0) return null;
    const text = splitCaptures(captured.stdout, [pane.tmuxName]).get(pane.tmuxName);
    if (text === undefined) return null;
    this.memory.set(pane.sessionId, text);
    this.deps.store.upsert(pane.sessionId, text, this.deps.now());
    return text;
  }
}
