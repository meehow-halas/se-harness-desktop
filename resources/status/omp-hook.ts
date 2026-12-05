// omp status hook (009). Loaded per session with `omp --hook <this file>`; it does not touch ~/.omp.
// Each mapped event is sent to the sehd-hook helper as `sehd-hook omp <event>`, with the event's data as JSON on stdin.
// The helper always exits 0 and never blocks omp; a missing SEHD_HOOK (not started by the app) makes this a no-op.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname } from 'node:path';

const OMP_EVENTS = ['agent_start', 'agent_end', 'tool_approval_requested', 'session_shutdown'] as const;
// Registered below with its own handler: before_agent_start (021) sends the prompt text, the events above send no text.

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

export default function sehStatusHook(pi: { on: (event: string, handler: (e: unknown, ctx?: unknown) => void) => void }): void {
  // Collected per response and sent with agent_end: each hook call is its own process, so a separate usage event could
  // arrive after agent_end. agent_end's own `messages` holds the earlier turns too, so it is not summed.
  let usage: Record<string, unknown>[] = [];
  pi.on('message_end', (e: unknown) => {
    const one = usageOf(fieldsOf(e).message);
    if (one) usage.push(one);
  });
  // The user's prompt (021 auto name): omp's before_agent_start for a typed prompt (reason 'prompt'). Only the prompt text is
  // sent; a subagent's prompt does not name the session.
  pi.on('before_agent_start', (e: unknown, ctx?: unknown) => {
    const event = fieldsOf(e);
    if (event.reason !== 'prompt' || typeof event.prompt !== 'string' || isSubagent(ctx)) return;
    send('before_agent_start', { prompt: event.prompt });
  });
  for (const event of OMP_EVENTS) {
    pi.on(event, (e: unknown, ctx?: unknown) => {
      if (event === 'agent_start') usage = [];
      // A subagent starting, ending or shutting down says nothing about the session: only its usage (013) and its
      // approval requests (the session does wait for the user) are sent.
      if (event !== 'tool_approval_requested' && isSubagent(ctx)) {
        if (event === 'agent_end' && usage.length > 0) send('subagent_usage', { usage });
        if (event === 'agent_end') usage = [];
        return;
      }
      // Only agent_end carries data (willContinue for the status mapping, usage for 013); the rest send an empty object.
      const data = event === 'agent_end' ? { willContinue: fieldsOf(e).willContinue ?? null, usage } : {};
      send(event, data);
      if (event === 'agent_end') usage = [];
    });
  }
}
