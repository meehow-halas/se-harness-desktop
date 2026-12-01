import { describe, expect, it } from 'vitest';
import { IPC } from '../../src/shared/api';
import type { IpcHandleTarget } from '../../src/main/ipc';
import { parsePriceTable } from '../../src/main/usage/pricing';
import { registerOverridesIpc } from '../../src/main/usage/overridesIpc';
import type { PriceOverride } from '../../src/main/usage/overrides';

function fakeIpc() {
  const handlers = new Map<string, (e: unknown, ...args: unknown[]) => unknown>();
  const target: IpcHandleTarget = { handle: (channel, listener) => void handlers.set(channel, listener) };
  return { target, call: (channel: string, ...args: unknown[]) => handlers.get(channel)?.(null, ...args) };
}

const shipped = parsePriceTable(JSON.stringify({ version: '2026-11-30', rows: [] }));
const price = { provider: 'unknown', model: 'composer-2.5', input: 2, cacheWrite5m: 2.5, cacheWrite1h: 4, cacheRead: 0.1, output: 10 };

describe('price override IPC (013)', () => {
  it('save stores the override and returns the repriced count; remove deletes only the override', () => {
    const fake = fakeIpc();
    let list: PriceOverride[] = [];
    const repriceCalls: Array<[string, string]> = [];
    registerOverridesIpc(fake.target, {
      shipped: () => shipped,
      getList: () => list,
      setList: (l) => void (list = l),
      store: { repriceUnpriced: (_t, p, m) => (repriceCalls.push([p, m]), 3) },
    });
    expect(fake.call(IPC.usageOverrideSave, price)).toEqual({ repriced: 3 });
    expect(repriceCalls).toEqual([['unknown', 'composer-2.5']]);
    expect(list).toEqual([price]);
    fake.call(IPC.usageOverrideRemove, 'unknown', 'composer-2.5');
    expect(list).toEqual([]);
  });

  it('save refuses a malformed price and stores nothing', () => {
    const fake = fakeIpc();
    let list: PriceOverride[] = [];
    registerOverridesIpc(fake.target, {
      shipped: () => shipped,
      getList: () => list,
      setList: (l) => void (list = l),
      store: { repriceUnpriced: () => 0 },
    });
    expect(() => fake.call(IPC.usageOverrideSave, { ...price, input: -1 })).toThrow('A price needs');
    expect(list).toEqual([]);
  });
});
