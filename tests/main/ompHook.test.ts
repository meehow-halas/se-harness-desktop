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
    expect([...pi.handlers.keys()].sort()).toEqual([...OMP_HOOK_EVENTS].sort());
  });

  it('sends each event to sehd-hook as `omp <event>`, with willContinue for agent_end', () => {
    const pi = registeredPi();
    sehStatusHook(pi);
    pi.handlers.get('agent_end')?.({ willContinue: true });
    pi.handlers.get('agent_start')?.({});
    expect(recorded.spawned).toEqual([
      { file: '/opt/sehd-hook', args: ['omp', 'agent_end'], stdin: ['{"willContinue":true}'] },
      { file: '/opt/sehd-hook', args: ['omp', 'agent_start'], stdin: ['{}'] },
    ]);
  });

  it('sends willContinue as null when omp does not give it', () => {
    const pi = registeredPi();
    sehStatusHook(pi);
    pi.handlers.get('agent_end')?.({});
    expect(recorded.spawned[0]?.stdin).toEqual(['{"willContinue":null}']);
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
