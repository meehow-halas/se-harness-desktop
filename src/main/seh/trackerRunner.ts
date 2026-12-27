import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';
import type { SehTrackerFailure, SehTrackerFailureKind } from '../../shared/sehTasks';

// Runs `.seh/scripts/jira|ado get` (101): no shell, at most four at once, never two for one task, 30 seconds each. A call
// is ended by ending the programs the script started (curl, node), so the script fails and its own cleanup runs.

export const MAX_CALLS = 4;
export const CALL_TIMEOUT_MS = 30_000;
// How long a script has to finish its cleanup before the next, harder step.
export const KILL_GRACE_MS = 2_000;
const MAX_OUTPUT = 8 * 1024 * 1024;

export interface TrackerContent {
  summary: string;
  status: string;
  spec: string;
  prompt: string;
  log: string;
}

export type CallResult = { ok: true; content: TrackerContent } | { ok: false; failure: SehTrackerFailure };

// The output of `get`. Content may itself hold marker lines, so a section ends only at its end marker followed by the
// next section's begin marker, and the log at the last end marker.
export function parseGetOutput(output: string): TrackerContent | null {
  const text = output.replace(/\r\n/g, '\n').replace(/\n+$/, '');
  const specAt = text.indexOf('\nBEGIN spec\n');
  if (!text.startsWith('OK\n') || specAt < 0 || !text.endsWith('\nEND log')) return null;
  const head = text.slice(0, specAt);
  const field = (name: string): string => new RegExp(`^${name}: ?(.*)$`, 'm').exec(head)?.[1].trim() ?? '';
  let rest = text.slice(specAt + '\nBEGIN spec\n'.length, -'\nEND log'.length);
  const cut = (mark: string): string | null => {
    const at = rest.indexOf(mark);
    if (at < 0) return null;
    const part = rest.slice(0, at);
    rest = rest.slice(at + mark.length);
    return part;
  };
  const spec = cut('\nEND spec\nBEGIN prompt\n');
  const prompt = spec === null ? null : cut('\nEND prompt\nBEGIN log\n');
  if (spec === null || prompt === null) return null;
  return { summary: field('summary'), status: field('status'), spec: spec.trim(), prompt: prompt.trim(), log: rest.trim() };
}

// Why a call failed, from the script's own BLOCKED line (standard error is never read into a message).
export function failureOf(output: string, code: number | string | null): SehTrackerFailure {
  const line = output.split('\n').find((l) => l.startsWith('BLOCKED:'))?.trim() ?? null;
  const fail = (kind: SehTrackerFailureKind, detail: string | null = line, program: string | null = null): SehTrackerFailure => ({ kind, line: detail, program });
  if (line === null) return fail('other', code === null ? null : `exit ${code}`);
  const missing = /^BLOCKED: (curl|node) is not available/.exec(line);
  if (missing) return fail('program', line, missing[1]);
  if (/token is missing|is not connected|URL or user is missing|organization URL or project is missing/.test(line)) return fail('credentials');
  if (/request failed/.test(line)) return fail('network');
  if (/ HTTP 404\b/.test(line)) return fail('not-found');
  return fail('refused');
}

// The processes below `pid` that started none of their own.
function leavesOf(pid: number): number[] {
  let table: string;
  try {
    table = execFileSync('/bin/ps', ['-A', '-o', 'pid=,ppid='], { encoding: 'utf8' });
  } catch {
    return [];
  }
  const children = new Map<number, number[]>();
  for (const row of table.split('\n')) {
    const [child, parent] = row.trim().split(/\s+/).map(Number);
    if (child > 0) children.set(parent, [...(children.get(parent) ?? []), child]);
  }
  const leaves: number[] = [];
  const walk = (at: number): void => {
    for (const child of children.get(at) ?? []) {
      if (children.has(child)) walk(child);
      else leaves.push(child);
    }
  };
  walk(pid);
  return leaves;
}

function signal(pid: number, name: NodeJS.Signals): void {
  try {
    process.kill(pid, name);
  } catch {
    // Already gone.
  }
}

// Ends a running script. Its helpers go first; the script itself only when that did not end it.
function terminate(child: ChildProcess, grace: number): void {
  const pid = child.pid;
  if (pid === undefined) return;
  const running = (): boolean => child.exitCode === null && child.signalCode === null;
  for (const leaf of leavesOf(pid)) signal(leaf, 'SIGTERM');
  const later = (ms: number, step: () => void): void => {
    setTimeout(() => {
      if (running()) step();
    }, ms).unref();
  };
  later(grace, () => {
    for (const leaf of leavesOf(pid)) signal(leaf, 'SIGTERM');
  });
  later(grace * 2, () => signal(-pid, 'SIGTERM'));
  later(grace * 3, () => signal(-pid, 'SIGKILL'));
}

export interface CallRequest {
  // One call per id at a time, and one queued per id and request words.
  id: string;
  // The seh directory: the script's copy and working directory.
  root: string;
  // The registered project of a seh directory, named to the script (114).
  project?: string;
  // What the consent is tied to, when it is not the directory (114).
  consent?: string;
  script: 'jira' | 'ado';
  key: string;
  // `--user-request` words, only for a click that names them.
  userRequest: string | null;
  // The open views that want it; null: it is not dropped when a view closes.
  owners: Set<string> | null;
  // Checked right before the start: false when reading is no longer allowed.
  allowed(): Promise<boolean>;
  started(): void;
  done(result: CallResult | null): void;
}

export interface RunnerDeps {
  env(): NodeJS.ProcessEnv;
  timeoutMs?: number;
  graceMs?: number;
}

export class TrackerRunner {
  private queue: CallRequest[] = [];
  private readonly running = new Map<string, { request: CallRequest; child: ChildProcess | null; cancelled: boolean }>();

  constructor(private readonly deps: RunnerDeps) {}

  // `first`: the task the user opened goes ahead of the others.
  add(request: CallRequest, first = false): void {
    const at = this.queue.findIndex((q) => q.id === request.id && q.userRequest === request.userRequest);
    if (at >= 0) {
      const [queued] = this.queue.splice(at, 1);
      queued.owners = queued.owners === null || request.owners === null ? null : new Set([...queued.owners, ...request.owners]);
      this.queue.splice(first ? 0 : at, 0, queued);
      request.done(null);
    } else {
      const running = this.running.get(request.id);
      // A call already on its way answers the same question.
      if (running !== undefined && !running.cancelled && running.request.userRequest === request.userRequest) {
        request.done(null);
        return;
      }
      if (first) this.queue.unshift(request);
      else this.queue.push(request);
    }
    this.pump();
  }

  has(id: string, userRequest: string | null): boolean {
    const running = this.running.get(id);
    return this.queue.some((q) => q.id === id && q.userRequest === userRequest) || (running !== undefined && running.request.userRequest === userRequest);
  }

  // A view closed: calls only it wanted are not started.
  drop(owner: string): void {
    const unwanted: CallRequest[] = [];
    for (const request of this.queue) {
      if (request.owners?.delete(owner) && request.owners.size === 0) unwanted.push(request);
    }
    this.forget((request) => unwanted.includes(request));
  }

  // Takes calls out of the queue, then tells each: `has` no longer sees them.
  private forget(dropped: (request: CallRequest) => boolean): void {
    const out = this.queue.filter(dropped);
    this.queue = this.queue.filter((request) => !out.includes(request));
    for (const request of out) request.done(null);
  }

  // Withdrawn consent: its queued calls are forgotten and running ones ended, with no result. `consent`: a directory,
  // or the consent of a seh directory's projects.
  cancel(consent: string): void {
    const of = (request: CallRequest): boolean => (request.consent ?? request.root) === consent;
    this.forget(of);
    for (const call of this.running.values()) {
      if (!of(call.request)) continue;
      call.cancelled = true;
      if (call.child !== null) terminate(call.child, this.deps.graceMs ?? KILL_GRACE_MS);
    }
  }

  // The app is quitting.
  dispose(): void {
    const all = new Set([...this.queue, ...[...this.running.values()].map((c) => c.request)].map((r) => r.consent ?? r.root));
    for (const consent of all) this.cancel(consent);
  }

  private pump(): void {
    while (this.running.size < MAX_CALLS) {
      const at = this.queue.findIndex((q) => !this.running.has(q.id));
      if (at < 0) return;
      const [request] = this.queue.splice(at, 1);
      const call = { request, child: null as ChildProcess | null, cancelled: false };
      this.running.set(request.id, call);
      void this.run(call)
        .catch((err: unknown): CallResult => ({ ok: false, failure: { kind: 'other', line: err instanceof Error ? err.message : null, program: null } }))
        .then((result) => {
          this.running.delete(request.id);
          try {
            request.done(call.cancelled ? null : result);
          } catch (err) {
            console.warn('Could not keep a tracker answer:', err);
          }
          this.pump();
        });
    }
  }

  private async run(call: { request: CallRequest; child: ChildProcess | null; cancelled: boolean }): Promise<CallResult | null> {
    const { request } = call;
    const allowed = await request.allowed().catch(() => false);
    if (call.cancelled) return null;
    if (!allowed) return { ok: false, failure: { kind: 'consent', line: null, program: null } };
    request.started();
    const file = path.join(request.root, '.seh', 'scripts', request.script);
    const words = request.userRequest === null ? [] : ['--user-request', request.userRequest];
    const project = request.project === undefined ? [] : ['--project', request.project];
    return new Promise((resolve) => {
      let child: ChildProcess;
      try {
        // A process group of its own, so the last resort reaches everything it started.
        child = spawn(file, [...project, 'get', request.key, ...words], { cwd: request.root, env: this.deps.env(), shell: false, detached: true, stdio: ['ignore', 'pipe', 'ignore'] });
      } catch {
        resolve({ ok: false, failure: { kind: 'script-missing', line: null, program: null } });
        return;
      }
      call.child = child;
      let output = '';
      let timedOut = false;
      let tooLarge = false;
      child.stdout?.setEncoding('utf8');
      child.stdout?.on('data', (chunk: string) => {
        if (output.length + chunk.length > MAX_OUTPUT) tooLarge = true;
        else output += chunk;
      });
      const timer = setTimeout(() => {
        timedOut = true;
        terminate(child, this.deps.graceMs ?? KILL_GRACE_MS);
      }, this.deps.timeoutMs ?? CALL_TIMEOUT_MS);
      child.on('error', (err: NodeJS.ErrnoException) => {
        clearTimeout(timer);
        resolve({ ok: false, failure: { kind: err.code === 'ENOENT' ? 'script-missing' : 'other', line: err.code ?? null, program: null } });
      });
      child.on('exit', () => {
        // A helper that outlived the script may keep its output open: it gets the grace time, then the call ends.
        setTimeout(() => {
          if (child.pid !== undefined) signal(-child.pid, 'SIGKILL');
          child.stdout?.destroy();
        }, this.deps.graceMs ?? KILL_GRACE_MS).unref();
      });
      child.on('close', (code, sig) => {
        clearTimeout(timer);
        if (timedOut) {
          resolve({ ok: false, failure: { kind: 'timeout', line: null, program: null } });
          return;
        }
        if (tooLarge) {
          resolve({ ok: false, failure: { kind: 'other', line: 'The answer is too large', program: null } });
          return;
        }
        const content = code === 0 ? parseGetOutput(output) : null;
        resolve(content === null ? { ok: false, failure: failureOf(output, code ?? sig) } : { ok: true, content });
      });
    });
  }
}
