import { beforeEach, describe, expect, it, vi } from 'vitest';
import sehStatusHook from '../../resources/status/omp-hook';
import { OMP_HOOK_EVENTS } from '../../src/main/status/harnessArgs';

// The module is loaded by omp, so it may only use node built-ins. Its spawn is recorded, not run.
const recorded = vi.hoisted(() => ({
  spawned: [] as Array<{ file: string; args: string[]; stdin: string[] }>,
}));

vi.mock('node:child_process', () => ({
  spawn: (file: string, args: string[]) => {
    const stdin: string[] = [];
    recorded.spawned.push({ file, args, stdin });
    return {
      on: () => undefined,
      stdin: { on: () => undefined, end: (text: string) => stdin.push(text) },
    };
  },
}));

function registeredPi(): { on: (event: string, handler: (e: unknown) => void) => void; handlers: Map<string, (e: unknown) => void> } {
  const handlers = new Map<string, (e: unknown) => void>();
  return { on: (event, handler) => handlers.set(event, handler), handlers };
}

describe('omp status hook module (009)', () => {
  const saved = process.env.SEHD_HOOK;
  beforeEach(() => {
    recorded.spawned.length = 0;
    process.env.SEHD_HOOK = '/opt/sehd-hook';
  });

  it('registers exactly the events the omp adapter maps (same list as the app side)', () => {
    const pi = registeredPi();
    sehStatusHook(pi);
    // message_end is only collected for the usage (013), it is not sent on its own.
    expect([...pi.handlers.keys()].sort()).toEqual([...OMP_HOOK_EVENTS, 'message_end'].sort());
  });

  it('sends each event to sehd-hook as `omp <event>`, with willContinue for agent_end', () => {
    const pi = registeredPi();
    sehStatusHook(pi);
    pi.handlers.get('agent_end')?.({ willContinue: true });
    pi.handlers.get('agent_start')?.({});
    expect(recorded.spawned).toEqual([
      { file: '/opt/sehd-hook', args: ['omp', 'agent_end'], stdin: ['{"willContinue":true,"usage":[]}'] },
      { file: '/opt/sehd-hook', args: ['omp', 'agent_start'], stdin: ['{}'] },
    ]);
  });

  it('sends willContinue as null when omp does not give it', () => {
    const pi = registeredPi();
    sehStatusHook(pi);
    pi.handlers.get('agent_end')?.({});
    expect(recorded.spawned[0]?.stdin).toEqual(['{"willContinue":null,"usage":[]}']);
  });

  it('sends the usage of this turn’s responses with agent_end, without any message text', () => {
    const pi = registeredPi();
    sehStatusHook(pi);
    const response = (output: number) => ({
      message: {
        role: 'assistant',
        model: 'm',
        provider: 'p',
        content: 'SECRET REPLY',
        usage: { input: 4, output, cacheRead: 7, cacheWrite: 9, cttl: { ephemeral1h: 9 }, cost: { total: 0.5 } },
      },
    });
    const sent = () => JSON.parse(recorded.spawned.at(-1)?.stdin[0] ?? '') as { usage: unknown[] };
    pi.handlers.get('agent_start')?.({});
    pi.handlers.get('message_end')?.({ message: { role: 'user', content: 'SECRET PROMPT' } });
    pi.handlers.get('message_end')?.(response(11));
    pi.handlers.get('message_end')?.(response(12));
    // Only agent_start was sent so far.
    expect(recorded.spawned).toHaveLength(1);
    pi.handlers.get('agent_end')?.({});
    const one = { model: 'm', provider: 'p', input: 4, cacheRead: 7, cacheWrite: 9, cacheWrite1h: 9, costUsd: 0.5 };
    expect(sent().usage).toEqual([{ ...one, output: 11 }, { ...one, output: 12 }]);
    expect(recorded.spawned.at(-1)?.stdin[0]).not.toContain('SECRET');
    // The next turn starts empty.
    pi.handlers.get('agent_start')?.({});
    pi.handlers.get('message_end')?.(response(13));
    pi.handlers.get('agent_end')?.({});
    expect(sent().usage).toEqual([{ ...one, output: 13 }]);
  });

  it('does nothing without SEHD_HOOK (a session the app did not start)', () => {
    delete process.env.SEHD_HOOK;
    const pi = registeredPi();
    sehStatusHook(pi);
    pi.handlers.get('agent_start')?.({});
    expect(recorded.spawned).toEqual([]);
    if (saved !== undefined) process.env.SEHD_HOOK = saved;
  });
});
