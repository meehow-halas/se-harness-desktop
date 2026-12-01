import { IPC, type SessionHookStatusDto } from '../../shared/api';
import type { StatusChange } from './store';

// Sends each hook-status change to the window on the status channel (009). `send` is the window's webContents.send.
export function publishToWindow(
  send: (channel: string, payload: SessionHookStatusDto) => void,
): (change: StatusChange) => void {
  return (change) =>
    send(IPC.sessionStatus, {
      sessionId: change.sessionId,
      status: change.status,
      at: change.at,
      annotation: change.annotation,
    });
}
