import { describe, expect, it } from 'vitest';
import { IPC, type SessionHookStatusDto } from '../../src/shared/api';
import { publishToWindow } from '../../src/main/status/publish';
import { SessionStatusStore } from '../../src/main/status/store';

describe('status publishing to the window (009)', () => {
  it('sends each change on the status channel with the session id, status, timestamp and annotation', () => {
    const sent: Array<{ channel: string; payload: SessionHookStatusDto }> = [];
    let clock = 5000;
    const store = new SessionStatusStore(
      publishToWindow((channel, payload) => sent.push({ channel, payload })),
      () => clock,
    );
    store.set('s1', 'working');
    clock = 6000;
    store.set('s1', 'idle', 'may be out of date');
    store.set('s1', 'idle', 'may be out of date');
    expect(sent).toEqual([
      {
        channel: IPC.sessionStatus,
        payload: { sessionId: 's1', status: 'working', at: 5000, annotation: null },
      },
      {
        channel: IPC.sessionStatus,
        payload: { sessionId: 's1', status: 'idle', at: 6000, annotation: 'may be out of date' },
      },
    ]);
  });
});
