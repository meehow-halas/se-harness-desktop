import { describe, expect, it } from 'vitest';
import { archiveSession, type ArchiveFlowDeps } from '../../src/main/sessions/archiveFlow';
import type { Session } from '../../src/main/sessions/sessionStore';

describe('archiving a session ends its in-app shell (029)', () => {
  it('ends the session shell before the session is removed, and for an idle session too', async () => {
    const order: string[] = [];
    const deps: ArchiveFlowDeps = {
      end: async () => {
        order.push('end');
        return {} as Session;
      },
      softDelete: () => {
        order.push('softDelete');
        return true;
      },
      output: {
        save: () => {
          order.push('save');
        },
      },
      capture: async () => {
        order.push('capture');
        return 'text';
      },
      removeTmux: async () => {
        order.push('removeTmux');
      },
      endShell: async (sessionId) => {
        order.push(`endShell ${sessionId}`);
      },
    };
    const idle = { id: 's-1', tmuxName: 'seh-s-1', status: 'exited' } as Session;
    await archiveSession(deps, idle, '2026-12-06T00:00:00Z');
    expect(order).toEqual(['endShell s-1', 'capture', 'save', 'removeTmux', 'softDelete']);
  });
});
