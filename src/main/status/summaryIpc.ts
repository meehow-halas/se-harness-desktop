import { IPC } from '../../shared/api';
import type { IpcHandleTarget } from '../ipc';
import type { StatusSummary } from './summary';

// Status summary (011) over IPC: the aggregates and unread marks, and the visibility the window reports.
export function registerSummaryIpc(ipc: IpcHandleTarget, summary: StatusSummary): void {
  ipc.handle(IPC.statusSummary, () => summary.snapshot());

  ipc.handle(IPC.sessionsVisibility, (_e, input: unknown) => {
    if (typeof input !== 'object' || input === null) throw new Error('A visibility report is required');
    const { sessionId, windowFocused } = input as Record<string, unknown>;
    if (sessionId !== null && typeof sessionId !== 'string') throw new Error('sessionId must be a string or null');
    if (typeof windowFocused !== 'boolean') throw new Error('windowFocused must be a boolean');
    summary.setVisibility(sessionId, windowFocused);
    return null;
  });
}
