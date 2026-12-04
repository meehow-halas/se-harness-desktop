import type { IpcHandleTarget } from '../ipc';
import { IPC } from '../../shared/api';
import type { Db } from '../db/database';
import { costBreakdown, costSummary } from './costQueries';
import type { UsageStore } from './usageStore';

// Cost reads over IPC (015). Pure reads from the 013 store.
export function registerCostIpc(ipc: IpcHandleTarget, deps: { db: Db; store: UsageStore }): void {
  ipc.handle(IPC.usageSummary, (_e, projectId: unknown) => {
    if (typeof projectId !== 'string') throw new Error('A project id is required');
    return costSummary(deps.db, deps.store, projectId);
  });
  ipc.handle(IPC.usageBreakdown, (_e, projectId: unknown, includeArchived: unknown) => {
    if (typeof projectId !== 'string') throw new Error('A project id is required');
    if (typeof includeArchived !== 'boolean') throw new Error('includeArchived must be a boolean');
    return costBreakdown(deps.db, deps.store, projectId, includeArchived);
  });
}

// Trailing throttle: at most one `send` per `ms`, the last call wins (015 D6: at most once per second per node).
export function throttleTrailing(send: () => void, ms: number): () => void {
  let pending = false;
  return () => {
    if (pending) return;
    pending = true;
    setTimeout(() => {
      pending = false;
      send();
    }, ms);
  };
}
