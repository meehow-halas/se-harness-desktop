import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { readBaseBranch } from '../../src/main/seh/sehProject';

let dir: string;
beforeEach(() => {
  dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'seh-base-')));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

// 104: the base branch the Changes tab compares with first.
it('reads the base branch of the seh project of a directory, with the local override', async () => {
  const config = (name: string, text: string): void => writeFileSync(path.join(dir, name), text);
  // Outside git a config above the directory does not count, so this is the directory itself.
  expect(await readBaseBranch(dir)).toBeNull();
  config('harness.config.json', JSON.stringify({ agents: { baseBranch: 'trunk' } }));
  expect(await readBaseBranch(dir)).toBe('trunk');
  config('harness.config.local.json', JSON.stringify({ agents: { baseBranch: 'mine' } }));
  expect(await readBaseBranch(dir)).toBe('mine');
  config('harness.config.json', JSON.stringify({ agents: { baseBranch: null } }));
  config('harness.config.local.json', '{}');
  expect(await readBaseBranch(dir)).toBeNull();
  config('harness.config.json', '{');
  expect(await readBaseBranch(dir)).toBeNull();
});
