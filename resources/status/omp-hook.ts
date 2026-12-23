// omp status hook (009). Loaded per session with `omp --hook <this file>`; it does not touch ~/.omp.
// Each mapped event is sent to the sehd-hook helper as `sehd-hook omp <event>`, with the event's data as JSON on stdin.
// The helper always exits 0 and never blocks omp; a missing SEHD_HOOK (not started by the app) makes this a no-op.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, statSync, watch, type FSWatcher } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

// tool_approval_resolved (060): omp emits it when an approval is answered; without it the status stays needs_input until agent_end.
const OMP_EVENTS = ['agent_start', 'agent_end', 'tool_approval_requested', 'tool_approval_resolved', 'session_shutdown'] as const;
// Registered below with their own handlers: before_agent_start (021) and input (100) send the prompt text, the events above
// send no text. session_start (037) sends only the directory (105).

function send(event: string, data: Record<string, unknown>): void {
  const hook = process.env.SEHD_HOOK;
  if (!hook) return;
  const child = spawn(hook, ['omp', event], { stdio: ['pipe', 'ignore', 'ignore'] });
  child.on('error', () => undefined);
  child.stdin.on('error', () => undefined);
  child.stdin.end(JSON.stringify(data));
}

function fieldsOf(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

// The numbers of one model response (013): model, provider, tokens and omp's own cost. No message text leaves omp.
function usageOf(message: unknown): Record<string, unknown> | null {
  const m = fieldsOf(message);
  if (m.role !== 'assistant' || typeof m.usage !== 'object' || m.usage === null) return null;
  const u = fieldsOf(m.usage);
  const ttl = fieldsOf(u.cttl);
  return {
    model: m.model,
    provider: m.provider,
    input: u.input,
    output: u.output,
    cacheRead: u.cacheRead,
    cacheWrite: u.cacheWrite,
    cacheWrite5m: ttl.ephemeral5m,
    cacheWrite1h: ttl.ephemeral1h,
    costUsd: fieldsOf(u.cost).total,
  };
}

// An omp subagent runs in the same process with its own copy of this module, and its events carry the parent's session
// token. Its session file lies in a directory named after the parent's session file.
function isSubagent(ctx: unknown): boolean {
  const manager = fieldsOf(ctx).sessionManager as { getSessionFile?: () => unknown } | undefined;
  const file = manager?.getSessionFile?.();
  return typeof file === 'string' && existsSync(`${dirname(file)}.jsonl`);
}

// The directory omp works in (105): sehd bases the file references it inserts on it. A subagent may work elsewhere, so
// its directory is never sent.
function directoryOf(ctx: unknown): { cwd?: string } {
  const { cwd } = fieldsOf(ctx);
  return typeof cwd === 'string' && !isSubagent(ctx) ? { cwd } : {};
}

// 037: the branch line. Read from the HEAD file of this checkout's git directory (no git process, node built-ins only).
// `.git` is a directory, or a file `gitdir: <path>` (a linked worktree); the walk starts at the project directory.
function gitDirOf(start: string): string | null {
  let dir = start;
  for (;;) {
    const dotGit = join(dir, '.git');
    try {
      const stat = statSync(dotGit);
      if (stat.isDirectory()) return dotGit;
      if (stat.isFile()) {
        const match = /^gitdir:\s*(.+)$/m.exec(readFileSync(dotGit, 'utf8'));
        return match ? resolve(dir, match[1].trim()) : null;
      }
    } catch {
      // No .git entry here: go up one level.
    }
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

// `⑂ <name>`, or `⑂ detached <sha7>` (Q7: the glyph of omp's own git segment); null when HEAD cannot be read (no line).
function branchLine(gitDir: string): string | null {
  try {
    const head = readFileSync(join(gitDir, 'HEAD'), 'utf8').trim();
    const ref = /^ref:\s*refs\/heads\/(.+)$/.exec(head);
    if (ref?.[1]) return `\u2442 ${ref[1]}`;
    if (/^[0-9a-f]{40,64}$/i.test(head)) return `\u2442 detached ${head.slice(0, 7)}`;
    return null;
  } catch {
    return null;
  }
}

type StatusUi = { setStatus?: (key: string, text: string | undefined) => void; theme?: unknown };

// Q7: the line in the theme's muted colour when the hook context has a theme API (`ui.theme.fg(colour, text)`, omp
// 19.4.8); without one, or when it fails, plain text: never raw ANSI codes of our own.
function muted(ui: StatusUi, text: string): string {
  try {
    const theme = ui.theme;
    if (typeof theme !== 'object' || theme === null) return text;
    const fg: unknown = (theme as { fg?: unknown }).fg;
    if (typeof fg !== 'function') return text;
    const out: unknown = fg.call(theme, 'muted', text);
    return typeof out === 'string' ? out : text;
  } catch {
    return text;
  }
}

function statusUiOf(ctx: unknown): StatusUi | undefined {
  const ui = fieldsOf(ctx).ui;
  return typeof ui === 'object' && ui !== null ? (ui as StatusUi) : undefined;
}

// The directory watch: git replaces HEAD by rename, so the directory is watched and only its HEAD events are read. Several
// events for one change are merged by a short timer (unref, so it does not keep omp alive); setStatus runs only on change.
const BRANCH_STATUS_KEY = 'seh-git-branch';
// omp draws hook statuses from column 0, below its status bar, which starts one column in: the line is indented to match.
// omp trims the status text (sanitizeStatusText), so a plain space is dropped; U+2800 (Braille blank) is one empty cell
// that trim and the control-character filters keep.
const BRANCH_INDENT = '\u2800';
const BRANCH_DEBOUNCE_MS = 100;

// Returns the stop function: closes the watcher and drops a pending debounce timer, so no setStatus follows the stop.
function startBranchWatch(gitDir: string, ui: StatusUi): () => void {
  let shown: string | null = null;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const refresh = (): void => {
    if (stopped) return;
    const line = branchLine(gitDir);
    if (line === null || line === shown) return;
    shown = line;
    ui.setStatus?.(BRANCH_STATUS_KEY, BRANCH_INDENT + muted(ui, line));
  };
  refresh();
  let watcher: FSWatcher | null = null;
  try {
    watcher = watch(gitDir, { persistent: false }, (_event, name) => {
      if (name !== null && name !== 'HEAD') return;
      if (timer !== undefined) clearTimeout(timer);
      timer = setTimeout(refresh, BRANCH_DEBOUNCE_MS);
      timer.unref?.();
    });
    watcher.on('error', () => undefined);
  } catch {
    watcher = null;
  }
  return () => {
    stopped = true;
    if (timer !== undefined) clearTimeout(timer);
    watcher?.close();
  };
}

export default function sehStatusHook(pi: { on: (event: string, handler: (e: unknown, ctx?: unknown) => void) => void }): void {
  let stopBranchWatch: (() => void) | null = null;
  // 037: one watcher per session, started on session_start; never in a subagent (it shares this process).
  pi.on('session_start', (_e: unknown, ctx?: unknown) => {
    if (isSubagent(ctx)) return;
    send('session_start', directoryOf(ctx));
    stopBranchWatch?.();
    stopBranchWatch = null;
    const ui = statusUiOf(ctx);
    const cwd = fieldsOf(ctx).cwd;
    const gitDir = gitDirOf(typeof cwd === 'string' ? cwd : process.cwd());
    if (ui === undefined || gitDir === null) return;
    stopBranchWatch = startBranchWatch(gitDir, ui);
  });
  // Collected per response and sent with agent_end: each hook call is its own process, so a separate usage event could
  // arrive after agent_end. agent_end's own `messages` holds the earlier turns too, so it is not summed.
  let usage: Record<string, unknown>[] = [];
  pi.on('message_end', (e: unknown) => {
    const one = usageOf(fieldsOf(e).message);
    if (one) usage.push(one);
  });
  // A typed line that starts with "/" (100): omp expands a slash command before before_agent_start, so the typed text is sent
  // from its input event, and the expanded text of that prompt is not sent.
  let slashTyped = false;
  pi.on('input', (e: unknown, ctx?: unknown) => {
    const { text } = fieldsOf(e);
    if (isSubagent(ctx)) return;
    slashTyped = typeof text === 'string' && text.trimStart().startsWith('/');
    if (slashTyped) send('input', { prompt: text, ...directoryOf(ctx) });
  });
  // The user's prompt (021 auto name): omp's before_agent_start for a typed prompt (reason 'prompt'). Only the prompt text is
  // sent; a subagent's prompt does not name the session.
  pi.on('before_agent_start', (e: unknown, ctx?: unknown) => {
    const event = fieldsOf(e);
    if (event.reason !== 'prompt' || typeof event.prompt !== 'string' || isSubagent(ctx)) return;
    const typed = slashTyped;
    slashTyped = false;
    if (!typed) send('before_agent_start', { prompt: event.prompt, ...directoryOf(ctx) });
  });
  for (const event of OMP_EVENTS) {
    pi.on(event, (e: unknown, ctx?: unknown) => {
      if (event === 'agent_start') usage = [];
      // A subagent starting, ending or shutting down says nothing about the session: only its usage (013) and its
      // approval requests and their answers (the session does wait for the user, then goes on) are sent.
      const approval = event === 'tool_approval_requested' || event === 'tool_approval_resolved';
      if (!approval && isSubagent(ctx)) {
        if (event === 'agent_end' && usage.length > 0) send('subagent_usage', { usage });
        if (event === 'agent_end') usage = [];
        return;
      }
      if (event === 'session_shutdown') {
        stopBranchWatch?.();
        stopBranchWatch = null;
      }
      // agent_end adds willContinue (status mapping) and usage (013) to the directory every event carries.
      const data = event === 'agent_end' ? { willContinue: fieldsOf(e).willContinue ?? null, usage } : {};
      send(event, { ...data, ...directoryOf(ctx) });
      if (event === 'agent_end') usage = [];
    });
  }
}
