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

export default function sehStatusHook(pi: { on: (event: string, handler: (e: unknown) => void) => void }): void {
  // Collected per response and sent with agent_end: each hook call is its own process, so a separate usage event could
  // arrive after agent_end. agent_end's own `messages` holds the earlier turns too, so it is not summed.
  let usage: Record<string, unknown>[] = [];
  pi.on('message_end', (e: unknown) => {
    const one = usageOf(fieldsOf(e).message);
    if (one) usage.push(one);
  });
  for (const event of OMP_EVENTS) {
    pi.on(event, (e: unknown) => {
      if (event === 'agent_start') usage = [];
      // Only agent_end carries data (willContinue for the status mapping, usage for 013); the rest send an empty object.
      const data = event === 'agent_end' ? { willContinue: fieldsOf(e).willContinue ?? null, usage } : {};
      send(event, data);
      if (event === 'agent_end') usage = [];
    });
  }
}
