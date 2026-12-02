import type { IpcHandleTarget } from '../ipc';
import { IPC } from '../../shared/api';
import { parseOverrides, removeOverride, tableWithOverrides, upsertOverride, type PriceOverride } from './overrides';
import type { PriceTable } from './pricing';
import type { UsageStore } from './usageStore';

// Price overrides over IPC (013 Q5, Q7). The list is stored by the caller (settings), the reprice runs in the store.
export interface OverridesPorts {
  shipped(): PriceTable;
  getList(): PriceOverride[];
  setList(list: PriceOverride[]): void;
  store: Pick<UsageStore, 'repriceUnpriced' | 'unpricedPairs'>;
}

export function registerOverridesIpc(ipc: IpcHandleTarget, ports: OverridesPorts): void {
  ipc.handle(IPC.usageOverrideList, () => ports.getList());
  ipc.handle(IPC.usageUnpricedList, () => ports.store.unpricedPairs());

  // Save: stores the override and reprices the unpriced records of that model in one transaction. Returns the count.
  ipc.handle(IPC.usageOverrideSave, (_e, input: unknown) => {
    const [o] = parseOverrides([input]);
    if (o === undefined) throw new Error('A price needs provider, model and five non-negative prices');
    const list = upsertOverride(ports.getList(), o);
    const repriced = ports.store.repriceUnpriced(tableWithOverrides(ports.shipped(), list), o.provider, o.model);
    ports.setList(list);
    return { repriced };
  });

  // Shipped base-tier price of one model, read-only (015 D13). Null price when the table has no such model.
  ipc.handle(IPC.usageShipped, (_e, provider: unknown, model: unknown) => {
    if (typeof provider !== 'string' || typeof model !== 'string') throw new Error('provider and model must be strings');
    const table = ports.shipped();
    const row = table.rows.find((r) => r.provider === provider && r.model === model && r.contextTier === 'base');
    return {
      version: table.version,
      price:
        row === undefined
          ? null
          : { input: row.input, cacheWrite5m: row.cacheWrite5m, cacheWrite1h: row.cacheWrite1h, cacheRead: row.cacheRead, output: row.output },
    };
  });
  ipc.handle(IPC.usageShippedVersion, () => ports.shipped().version);

  // Remove: deletes the override only; records already priced keep their cost (Q7).
  ipc.handle(IPC.usageOverrideRemove, (_e, provider: unknown, model: unknown) => {
    if (typeof provider !== 'string' || typeof model !== 'string') throw new Error('provider and model must be strings');
    ports.setList(removeOverride(ports.getList(), provider, model));
    return null;
  });
}
