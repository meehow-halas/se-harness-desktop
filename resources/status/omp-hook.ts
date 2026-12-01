// omp status hook (009). Loaded per session with `omp --hook <this file>`; it does not touch ~/.omp.
// Each mapped event is sent to the sehd-hook helper as `sehd-hook omp <event>`, with the event's data as JSON on stdin.
// The helper always exits 0 and never blocks omp; a missing SEHD_HOOK (not started by the app) makes this a no-op.
import { spawn } from 'node:child_process';

const OMP_EVENTS = ['agent_start', 'agent_end', 'tool_approval_requested', 'session_shutdown'] as const;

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

export default function sehStatusHook(pi: { on: (event: string, handler: (e: unknown) => void) => void }): void {
  for (const event of OMP_EVENTS) {
    pi.on(event, (e: unknown) => {
      // Only agent_end carries a field the mapping reads (willContinue); the rest send an empty object.
      const data = event === 'agent_end' ? { willContinue: fieldsOf(e).willContinue ?? null } : {};
      send(event, data);
    });
  }
}
