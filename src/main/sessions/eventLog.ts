import fs from 'node:fs';
import { StringDecoder } from 'node:string_decoder';
import { shellQuote } from './command';

// tmux hooks append one line per event to this file; the app reads only what is new.
// Lines: "pane-died <session> <exit status> <pane id> <pane pid>" and "session-closed <session>". A pane-died line without
// a pane id (written before 036) has paneId null; one without a pid (written before the pid was added) has panePid null.
// The pid tells panes apart across tmux server restarts: a restarted server numbers its panes from %0 again (037-fix).

export type TmuxEvent =
  | { kind: 'pane-died'; sessionName: string; exitStatus: number | null; paneId: string | null; panePid: number | null }
  | { kind: 'session-closed'; sessionName: string };

export function parseEventLine(line: string): TmuxEvent | null {
  const [kind = '', sessionName = '', status = '', paneId = '', panePid = ''] = line.trim().split(' ');
  if (sessionName === '') return null;
  if (kind === 'pane-died') {
    return {
      kind,
      sessionName,
      exitStatus: /^\d+$/.test(status) ? Number(status) : null,
      paneId: /^%\d+$/.test(paneId) ? paneId : null,
      panePid: /^\d+$/.test(panePid) ? Number(panePid) : null,
    };
  }
  if (kind === 'session-closed') return { kind, sessionName };
  return null;
}

// Hook command for tmux: run-shell -b with a double-quoted tmux string; the shell part is single-quoted.
export function hookCommands(eventFile: string): { event: 'pane-died' | 'session-closed'; command: string }[] {
  const target = shellQuote(eventFile);
  const shell = {
    // Verified on tmux 3.8: #{session_name} is set in pane-died; #{hook_session_name} is set in session-closed.
    'pane-died': `echo 'pane-died #{session_name} #{pane_dead_status} #{pane_id} #{pane_pid}' >> ${target}`,
    'session-closed': `echo 'session-closed #{hook_session_name}' >> ${target}`,
  };
  return (['pane-died', 'session-closed'] as const).map((event) => ({
    event,
    command: `run-shell -b ${tmuxQuote(shell[event])}`,
  }));
}

function tmuxQuote(value: string): string {
  return `"${value.replace(/[\\"]/g, '\\$&')}"`;
}

export class EventLog {
  private offset = 0;
  private partial = '';
  private readonly decoder = new StringDecoder('utf8');

  constructor(readonly file: string) {}

  // Clears the file at app start: old events are not needed (reconciliation rebuilds state), and the file stays small.
  skipExisting(): void {
    fs.writeFileSync(this.file, '');
    this.offset = 0;
    this.partial = '';
    this.decoder.end();
  }

  // Returns the complete events appended since the last call.
  drain(): TmuxEvent[] {
    const size = this.size();
    if (size < this.offset) {
      this.offset = 0;
      this.partial = '';
      this.decoder.end();
    }
    if (size === this.offset) return [];
    const fd = fs.openSync(this.file, 'r');
    try {
      const length = size - this.offset;
      const buffer = Buffer.alloc(length);
      const bytesRead = fs.readSync(fd, buffer, 0, length, this.offset);
      this.offset += bytesRead;
      // The decoder keeps a multibyte character split across two reads until its last byte arrives.
      const text = this.partial + this.decoder.write(buffer.subarray(0, bytesRead));
      const lines = text.split('\n');
      this.partial = lines.pop() ?? '';
      return lines.map(parseEventLine).filter((e): e is TmuxEvent => e !== null);
    } finally {
      fs.closeSync(fd);
    }
  }

  private size(): number {
    try {
      return fs.statSync(this.file).size;
    } catch {
      return 0;
    }
  }
}
