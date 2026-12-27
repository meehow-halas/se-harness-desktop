import { CLAUDE_HOOK_EVENTS, OMP_HOOK_EVENTS } from '../status/harnessArgs';
import type { StatusRouter } from '../status/router';
import { isRecord } from '../orchestration/json';

// The directory each harness works in now (105), as the harness itself last reported it. Claude Code's `cd` and omp's
// `/move` change it, so the session's start directory is no substitute. Memory only: a stored one could be out of date
// after a restart, and the next report brings it back.

function absolute(value: unknown): string | null {
  return typeof value === 'string' && value.startsWith('/') ? value : null;
}

// The directory in one report, or null when the report says nothing about the session's own directory. A Claude Code
// hook payload with `agent_id` comes from a subagent, which may work in its own worktree; the omp hook sends no
// directory for a subagent.
export function reportedDirectory(harness: string, event: string, payload: unknown): string | null {
  if (!isRecord(payload)) return null;
  if (harness === 'omp') return absolute(payload.cwd);
  if (harness !== 'claude' || (payload.agent_id !== undefined && payload.agent_id !== null)) return null;
  if (event !== 'statusline') return absolute(payload.cwd);
  return isRecord(payload.workspace) ? absolute(payload.workspace.current_dir) : null;
}

export class HarnessDirectories {
  private readonly directories = new Map<string, string>();
  private readonly listeners: ((sessionId: string) => void)[] = [];

  // Told when the directory of a session becomes another one (114).
  onChange(listener: (sessionId: string) => void): void {
    this.listeners.push(listener);
  }

  // Takes every report of the status router. Each hook call is its own process, so two reports sent within milliseconds
  // may swap; the next report (Claude Code's statusline, omp's next event) puts the directory right again.
  follow(router: Pick<StatusRouter, 'subscribe'>): void {
    const events = [
      ...[...CLAUDE_HOOK_EVENTS, 'statusline'].map((event) => ['claude', event] as const),
      ...[...OMP_HOOK_EVENTS, 'session_start'].map((event) => ['omp', event] as const),
    ];
    for (const [harness, event] of events) {
      router.subscribe(harness, event, (d) => {
        const directory = reportedDirectory(d.harness, d.event, d.payload);
        if (directory === null || this.directories.get(d.sessionId) === directory) return;
        this.directories.set(d.sessionId, directory);
        for (const listener of this.listeners) listener(d.sessionId);
      });
    }
  }

  // null: not known (nothing reported since the harness, or the app, started).
  get(sessionId: string): string | null {
    return this.directories.get(sessionId) ?? null;
  }

  forget(sessionId: string): void {
    this.directories.delete(sessionId);
  }
}
