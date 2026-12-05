import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { loadNewestPriceTable } from '../../src/main/usage/priceFile';

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-prices-'));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

function table(version: string, model: string): string {
  return JSON.stringify({
    version,
    rows: [{ provider: 'anthropic', models: [model], context_tier: 'base', input: 1, cache_write_5m: 1, cache_write_1h: 1, cache_read: 1, output: 1 }],
  });
}

describe('price file selection (013)', () => {
  it('loads the table with the newest fetch date, not the first one listed', () => {
    fs.writeFileSync(path.join(dir, '2026-11-30.json'), table('2026-11-30', 'old-model'));
    fs.writeFileSync(path.join(dir, '2026-12-15.json'), table('2026-12-15', 'new-model'));
    const loaded = loadNewestPriceTable(dir);
    expect(loaded.version).toBe('2026-12-15');
    expect(loaded.rows.map((r) => r.model)).toEqual(['new-model']);
  });

  it('ignores files that are not dated price tables', () => {
    fs.writeFileSync(path.join(dir, '2026-11-30.json'), table('2026-11-30', 'real'));
    fs.writeFileSync(path.join(dir, 'notes.json'), '{"not":"a table"}');
    expect(loadNewestPriceTable(dir).version).toBe('2026-11-30');
  });

  it('no table gives an empty table, so every record is unpriced', () => {
    const logs: string[] = [];
    const loaded = loadNewestPriceTable(dir, (l) => logs.push(l));
    expect(loaded).toEqual({ version: 'none', rows: [] });
    expect(logs[0]).toContain('no price table');
  });
});
