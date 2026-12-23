import { randomUUID } from 'node:crypto';
import type { SessionStatus } from '../status/adapters';
import type { TmuxServer } from './tmuxServer';

// Puts a command into a harness input without sending it (100). A line break in it must not submit it, so it goes in only
// as a bracketed paste, and only when the harness has asked for those.

// How long a new session's harness may take to become ready for input, and how often that is checked.
export const READY_TIMEOUT_MS = 60_000;
export const READY_POLL_MS = 250;

// Any control character but a line break: an escape sequence could end the bracketed paste, and a carriage return is Enter.
const UNSAFE = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/;

export interface CommandInsertDeps {
  tmux: TmuxServer;
  // null: the session does not exist or has ended.
  session(id: string): { tmuxName: string } | null;
  statusOf(id: string): SessionStatus | null;
  // Whether the harness shows its empty input line; null when the app has no pattern for this harness.
  inputLineEmpty(id: string): Promise<boolean | null>;
  timeoutMs?: number;
  pollMs?: number;
}

// Whether the pane's program asked for bracketed paste; null when this tmux cannot tell (before `bracket_paste_flag`).
async function bracketedPaste(tmux: TmuxServer, target: string): Promise<boolean | null> {
  const flag = (await tmux.exec(['display-message', '-p', '-t', target, '#{bracket_paste_flag}'])).trim();
  return flag === '' ? null : flag === '1';
}

// Pastes text into a pane as one bracketed paste, without Enter. `-r` keeps line breaks as line feeds: even without the
// brackets none of them would be an Enter.
async function pasteCommand(tmux: TmuxServer, target: string, text: string): Promise<void> {
  // A pane scrolled back (copy mode) shows its history, not its input.
  if ((await tmux.exec(['display-message', '-p', '-t', target, '#{pane_in_mode}'])).trim() === '1') await tmux.run(['send-keys', '-t', target, '-X', 'cancel']);
  const buffer = `seh-command-${randomUUID()}`;
  await tmux.exec(['set-buffer', '-b', buffer, '--', text]);
  try {
    await tmux.exec(['paste-buffer', '-p', '-r', '-d', '-b', buffer, '-t', target]);
  } catch (err) {
    await tmux.run(['delete-buffer', '-b', buffer]);
    throw err;
  }
}

export class CommandInserter {
  constructor(private readonly deps: CommandInsertDeps) {}

  // `wait`: the session is starting, so the command goes in once its harness is ready. False: not inserted.
  async insert(id: string, text: string, wait: boolean): Promise<boolean> {
    if (UNSAFE.test(text)) return false;
    const deadline = Date.now() + (this.deps.timeoutMs ?? READY_TIMEOUT_MS);
    for (;;) {
      const session = this.deps.session(id);
      if (session === null) return false;
      const target = `=${session.tmuxName}:`;
      const accepts = await bracketedPaste(this.deps.tmux, target);
      if (wait ? await this.ready(id, accepts) : accepts === true || (accepts === null && (await this.knownHarness(id)))) {
        await pasteCommand(this.deps.tmux, target, text);
        return true;
      }
      if (!wait || Date.now() >= deadline) return false;
      await new Promise((resolve) => setTimeout(resolve, this.deps.pollMs ?? READY_POLL_MS));
    }
  }

  // The harness takes pasted text and shows its input: bracketed paste alone is not enough, a trust dialog asks for it too.
  private async ready(id: string, accepts: boolean | null): Promise<boolean> {
    if (accepts === false) return false;
    const empty = await this.deps.inputLineEmpty(id);
    if (empty === null) return accepts === true;
    // The user may have typed or sent something first: a harness that had a turn is ready too.
    const status = this.deps.statusOf(id);
    return empty || status === 'idle' || status === 'working';
  }

  // Without the tmux flag: the harnesses the app knows all ask for bracketed paste as soon as their input is shown.
  private async knownHarness(id: string): Promise<boolean> {
    return this.deps.statusOf(id) !== 'starting' && (await this.deps.inputLineEmpty(id)) !== null;
  }
}
