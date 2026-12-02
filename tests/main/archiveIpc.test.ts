import { describe, expect, it } from 'vitest';
import { IPC } from '../../src/shared/api';
import type { IpcHandleTarget } from '../../src/main/ipc';
import { registerArchiveIpc, type ArchiveDeps } from '../../src/main/sessions/archiveIpc';
import type { Session } from '../../src/main/sessions/sessionStore';

function fakeIpc() {
  const handlers = new Map<string, (e: unknown, ...args: unknown[]) => unknown>();
  const target: IpcHandleTarget = { handle: (channel, listener) => void handlers.set(channel, listener) };
  return { target, call: (channel: string, ...args: unknown[]) => handlers.get(channel)?.(null, ...args) };
}

function session(over: Partial<Session> = {}): Session {
  return { id: 's1', tmuxName: 'seh-s1', status: 'running', deletedAt: null, exitReason: null, exitCode: null, name: 'S', workspaceId: 'w', harnessProfileId: 'p', model: null, initialPrompt: null, killRequested: false, createdAt: '', endedAt: null, ...over } as Session;
}

function setup(s: Session | null, capture: string | null = 'screen') {
  const log: string[] = [];
  const deps: ArchiveDeps = {
    get: () => s,
    end: async () => (log.push('end'), session({ status: 'exited' })),
    softDelete: (id, at) => (log.push(`softDelete ${id} ${at}`), true),
    output: { save: (id, text) => void log.push(`save ${id} ${text}`) },
    capture: async () => (log.push('capture'), capture),
    removeTmux: async (name) => void log.push(`removeTmux ${name}`),
    now: () => '2026-12-02T00:00:00.000Z',
  };
  const fake = fakeIpc();
  registerArchiveIpc(fake.target, deps);
  return { log, call: (id: unknown) => fake.call(IPC.sessionArchive, id) };
}

describe('archive a session (014): order and rules', () => {
  it('a running session: capture, store, end, remove tmux, then mark deleted', async () => {
    const { log, call } = setup(session());
    await call('s1');
    expect(log).toEqual(['capture', 'save s1 screen', 'end', 'removeTmux seh-s1', 'softDelete s1 2026-12-02T00:00:00.000Z']);
  });

  it('an ended session is not ended again; with no pane left, nothing is stored', async () => {
    const { log, call } = setup(session({ status: 'exited' }), null);
    await call('s1');
    expect(log).toEqual(['capture', 'removeTmux seh-s1', 'softDelete s1 2026-12-02T00:00:00.000Z']);
  });

  it('an unknown or already deleted session is refused and nothing changes', async () => {
    await expect(setup(null).call('nope')).rejects.toThrow('does not exist');
    const deleted = setup(session({ deletedAt: '2026-12-01T00:00:00.000Z' }));
    await expect(deleted.call('s1')).rejects.toThrow('already deleted');
    expect(deleted.log).toEqual([]);
  });

  it('a missing or empty id is refused', async () => {
    await expect(setup(session()).call('')).rejects.toThrow('session id is required');
  });
});
