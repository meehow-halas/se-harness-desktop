import { randomUUID } from 'node:crypto';
import type { TmuxServer } from '../sessions/tmuxServer';
import type { SessionStatus } from '../status/adapters';
import { RESTART_STATUS, type WakeEvent } from './commands';

// Wake delivery (016): queued child events are pasted into an idle orchestrator whose input line is empty, after a
// batching window, as one `[sehd]` line. A child's first prompt (empty template) is pasted when it first gets `idle`.

// Waiting after the orchestrator becomes deliverable, so events from several children share one message.
export const BATCH_MS = 2000;
// While events wait and the orchestrator is not deliverable, its state is checked again this often.
export const RETRY_MS = 2000;

export interface WakePorts {
  pending(orchestratorId: string): WakeEvent[];
  take(orchestratorId: string): WakeEvent[];
  requeue(orchestratorId: string, events: WakeEvent[]): void;
  orchestratorOf(childId: string): string | null;
  statusOf(sessionId: string): SessionStatus | null;
  isRunning(sessionId: string): boolean;
  // True only when the pane's input line is classified as empty (see inputLineEmpty). Throws when the pane is gone.
  inputLineEmpty(sessionId: string): Promise<boolean>;
  takePendingPrompt(childId: string): string | null;
  restorePendingPrompt(childId: string, prompt: string): void;
  paste(sessionId: string, text: string): Promise<void>;
}

// The text is in the pane's input line but was not submitted (Enter failed). It must not be queued again.
export class PasteSubmitError extends Error {}

export class WakeEngine {
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();
  // One paste at a time per orchestrator: a second send waits for the first (it finds nothing queued then).
  private readonly sending = new Set<string>();
  // Orchestrators that ended: a check still in flight must not arm a timer for them. A resume (same id) lifts it.
  private readonly ended = new Set<string>();

  constructor(private readonly ports: WakePorts) {}

  // A session's status changed. The commands have queued any wake event first. Re-checks the affected orchestrator.
  statusChanged(sessionId: string, status: SessionStatus): void {
    if (status === 'idle') void this.deliverChildPrompt(sessionId);
    this.poke(sessionId);
    const orchestrator = this.ports.orchestratorOf(sessionId);
    if (orchestrator !== null) this.poke(orchestrator);
  }

  // Checks now whether queued events can be pasted (a batch in progress is restarted).
  poke(orchestratorId: string): void {
    this.cancel(orchestratorId);
    void this.check(orchestratorId);
  }

  // Send now (016 D6): pastes the queued events at once, without the idle check. Refused while the input line holds text
  // (the user's unsent draft would be sent with the events). Throws when the pane refuses; the events stay queued then.
  async sendNow(orchestratorId: string): Promise<void> {
    if (this.ended.has(orchestratorId) || !this.ports.isRunning(orchestratorId)) throw new Error('the orchestrator is not running');
    if (this.sending.has(orchestratorId)) throw new Error('a send is already in progress');
    this.sending.add(orchestratorId);
    try {
      if (!(await this.ports.inputLineEmpty(orchestratorId))) {
        throw new Error('the input line has text: send or clear it, then Send now');
      }
      const events = this.ports.take(orchestratorId);
      if (events.length === 0) return;
      try {
        await this.ports.paste(orchestratorId, wakeMessage(events));
      } catch (err) {
        if (err instanceof PasteSubmitError) console.warn(`Wake text is in the input line of ${orchestratorId}:`, err.message);
        else {
          this.ports.requeue(orchestratorId, events);
          throw err;
        }
      }
    } finally {
      this.sending.delete(orchestratorId);
    }
  }

  // The orchestrator ended: no timer may paste into its dead pane (the queue is dropped by the commands).
  drop(orchestratorId: string): void {
    this.ended.add(orchestratorId);
    this.cancel(orchestratorId);
  }

  // The orchestrator was resumed: it takes wake events again.
  revive(orchestratorId: string): void {
    this.ended.delete(orchestratorId);
  }

  private cancel(orchestratorId: string): void {
    const timer = this.timers.get(orchestratorId);
    if (timer !== undefined) clearTimeout(timer);
    this.timers.delete(orchestratorId);
  }

  private arm(orchestratorId: string, delay: number, next: () => void): void {
    if (this.ended.has(orchestratorId) || this.timers.has(orchestratorId)) return;
    const timer = setTimeout(() => {
      this.timers.delete(orchestratorId);
      next();
    }, delay);
    this.timers.set(orchestratorId, timer);
  }

  private async check(orchestratorId: string): Promise<void> {
    if (this.ended.has(orchestratorId) || this.ports.pending(orchestratorId).length === 0) return;
    if (!this.ports.isRunning(orchestratorId)) return;
    if (await this.deliverable(orchestratorId)) {
      this.arm(orchestratorId, BATCH_MS, () => void this.flush(orchestratorId));
    } else {
      this.arm(orchestratorId, RETRY_MS, () => void this.check(orchestratorId));
    }
  }

  // After the batching window: the state is checked again, then the events are pasted.
  private async flush(orchestratorId: string): Promise<void> {
    if (this.ended.has(orchestratorId) || this.ports.pending(orchestratorId).length === 0) return;
    if (!this.ports.isRunning(orchestratorId) || !(await this.deliverable(orchestratorId))) {
      this.arm(orchestratorId, RETRY_MS, () => void this.check(orchestratorId));
      return;
    }
    try {
      await this.sendNow(orchestratorId);
    } catch {
      // The events are queued again; the next check retries.
      this.arm(orchestratorId, RETRY_MS, () => void this.check(orchestratorId));
    }
  }

  private async deliverable(sessionId: string): Promise<boolean> {
    if (this.ports.statusOf(sessionId) !== 'idle') return false;
    try {
      return await this.ports.inputLineEmpty(sessionId);
    } catch {
      return false;
    }
  }

  private async deliverChildPrompt(childId: string): Promise<void> {
    const prompt = this.ports.takePendingPrompt(childId);
    if (prompt === null) return;
    try {
      await this.ports.paste(childId, prompt);
    } catch (err) {
      // Text in the input line but not submitted: restoring it would send the prompt twice.
      if (!(err instanceof PasteSubmitError)) this.ports.restorePendingPrompt(childId, prompt);
    }
  }
}

// One `[sehd]` line naming each event. Names are cleaned of control characters so the paste stays one line.
export function wakeMessage(events: WakeEvent[]): string {
  const parts = events.map((event) => {
    if (event.status === RESTART_STATUS) return 'the app restarted; children that were running are still running';
    const exit = event.exit_code === null ? '' : `, exit code ${event.exit_code}`;
    return `${cleanText(event.name)} (${event.child}) is ${event.status}${exit}`;
  });
  return `[sehd] ${parts.join('; ')}. See sehd session list.`;
}

function cleanText(text: string): string {
  return text.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
}

// The bottom non-empty pane lines searched for the input line: the input sits above the status lines.
export const PANE_TAIL_LINES = 5;

// Whether a pane's input line is empty. `pattern` matches the input line when it is empty (checked against the last
// PANE_TAIL_LINES non-empty lines); null (no classification yet) counts as not empty, so nothing is pasted without a
// checked pattern (016 wake).
export function inputLineEmpty(pane: string, pattern: RegExp | null): boolean {
  if (pattern === null) return false;
  const lines = pane
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() !== '')
    .slice(-PANE_TAIL_LINES);
  return lines.some((line) => pattern.test(line));
}

// The pane text as the user reads it, from `capture-pane -e` output: dim runs (SGR 2, Claude Code's prompt suggestion
// is drawn dim after the input prompt) are dropped, and all other escape sequences are removed. Typed text is not dim,
// so it is kept. Without this, an idle input showing a suggestion counts as not empty and wake never delivers.
// `keepDim` (adapter `keepDimText`): the harness draws its whole input line dim, placeholder included (Cursor Agent), so
// the dim text is kept; the adapter's pattern then matches the placeholder line itself.
// Dim state starts off on every line: a dim run left open by the harness (no reset before the line ends) must not hide the
// lines after it. The input line is the one the wake check reads.
export function visiblePaneText(pane: string, keepDim = false): string {
  return pane
    .split('\n')
    .map((line) => visibleLine(line, keepDim))
    .join('\n');
}

function visibleLine(line: string, keepDim: boolean): string {
  let out = '';
  let dim = false;
  let last = 0;
  for (const m of line.matchAll(/\x1b\[([0-9;]*)([A-Za-z])/g)) {
    const at = m.index ?? 0;
    if (keepDim || !dim) out += line.slice(last, at);
    last = at + m[0].length;
    if (m[2] !== 'm') continue;
    const codes = m[1] === '' ? [0] : m[1].split(';').map(Number);
    for (let i = 0; i < codes.length; i++) {
      const code = codes[i];
      // Extended colours (38/48/58) carry their own parameters: 5;n, or 2;r;g;b. Those values are not attributes;
      // reading the "2" of 38;2;r;g;b as dim hid the typed text of truecolor input lines.
      if (code === 38 || code === 48 || code === 58) {
        i += codes[i + 1] === 5 ? 2 : codes[i + 1] === 2 ? 4 : 0;
        continue;
      }
      if (code === 0 || code === 22) dim = false;
      else if (code === 2) dim = true;
    }
  }
  if (keepDim || !dim) out += line.slice(last);
  return out;
}

// The `inputEmptyPattern` of an adapter config file (resources/adapters/*.json); absent or null → no classification.
export function parseInputPattern(json: string): RegExp | null {
  const parsed: unknown = JSON.parse(json);
  if (typeof parsed !== 'object' || parsed === null || !('inputEmptyPattern' in parsed)) return null;
  const source = (parsed as { inputEmptyPattern: unknown }).inputEmptyPattern;
  if (typeof source !== 'string' || source === '') return null;
  return new RegExp(source);
}

// How one harness's input line is read: its pattern, and whether dim text is kept (`keepDimText`, default false).
export interface InputClassifier {
  pattern: RegExp | null;
  keepDim: boolean;
}

export function parseInputClassifier(json: string): InputClassifier {
  const parsed: unknown = JSON.parse(json);
  const keepDim = typeof parsed === 'object' && parsed !== null && (parsed as { keepDimText?: unknown }).keepDimText === true;
  return { pattern: parseInputPattern(json), keepDim };
}

// Pastes text into a session's pane as one bracketed paste, then Enter. The text goes through tmux argv, never a shell.
export async function pasteInto(tmux: TmuxServer, tmuxName: string, text: string): Promise<void> {
  const buffer = `seh-wake-${randomUUID()}`;
  const target = `=${tmuxName}:`;
  await tmux.exec(['set-buffer', '-b', buffer, '--', text]);
  try {
    await tmux.exec(['paste-buffer', '-p', '-d', '-b', buffer, '-t', target]);
  } catch (err) {
    await tmux.run(['delete-buffer', '-b', buffer]);
    throw err;
  }
  try {
    await tmux.exec(['send-keys', '-t', target, 'Enter']);
  } catch (err) {
    throw new PasteSubmitError(err instanceof Error ? err.message : String(err));
  }
}
