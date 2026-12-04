import { describe, expect, it } from 'vitest';
import { IPC } from '../../src/shared/api';
import type { IpcHandleTarget } from '../../src/main/ipc';
import { registerStoredOutputIpc } from '../../src/main/sessions/archiveIpc';

function fakeIpc() {
  const handlers = new Map<string, (e: unknown, ...args: unknown[]) => unknown>();
  const target: IpcHandleTarget = { handle: (channel, listener) => void handlers.set(channel, listener) };
  return { target, call: (channel: string, ...args: unknown[]) => handlers.get(channel)?.(null, ...args) };
}

describe('stored output over IPC (014)', () => {
  it('returns the stored output of a session, or null when none was stored', () => {
    const fake = fakeIpc();
    const stored = new Map([['s1', { body: 'hello', truncated: false, capturedAt: '2026-12-02T00:00:00.000Z' }]]);
    registerStoredOutputIpc(fake.target, { get: (id) => stored.get(id) ?? null });
    expect(fake.call(IPC.sessionStoredOutput, 's1')).toEqual({ body: 'hello', truncated: false, capturedAt: '2026-12-02T00:00:00.000Z' });
    expect(fake.call(IPC.sessionStoredOutput, 'other')).toBeNull();
  });

  it('refuses a missing id', () => {
    const fake = fakeIpc();
    registerStoredOutputIpc(fake.target, { get: () => null });
    expect(() => fake.call(IPC.sessionStoredOutput, '')).toThrow('session id is required');
  });
});
