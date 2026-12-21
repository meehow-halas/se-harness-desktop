import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FolderWatchers } from '../../src/main/files/watchers';

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-watch-'));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('FolderWatchers (031: expanded folders only, released on collapse)', () => {
  it('holds one watch per scope and folder, and releases it on unwatch', () => {
    const watchers = new FolderWatchers(() => undefined);
    watchers.watch('project:p1', '', dir);
    watchers.watch('project:p1', '', dir);
    expect(watchers.size).toBe(1);
    watchers.watch('project:p1', 'src', path.join(dir));
    expect(watchers.size).toBe(2);
    watchers.unwatch('project:p1', '');
    expect(watchers.size).toBe(1);
    watchers.unwatch('project:p1', 'src');
    expect(watchers.size).toBe(0);
  });

  it('keeps the same folder of two scopes apart', () => {
    const watchers = new FolderWatchers(() => undefined);
    watchers.watch('project:p1', '', dir);
    watchers.watch('session:s1', '', dir);
    expect(watchers.size).toBe(2);
    watchers.unwatch('session:s1', '');
    expect(watchers.size).toBe(1);
    watchers.unwatch('project:p1', '');
    watchers.unwatch('session:s1', '');
  });

  it('reports a change in a watched folder with its scope key and path', async () => {
    const seen: { scopeKey: string; path: string }[] = [];
    const watchers = new FolderWatchers((scopeKey, rel) => seen.push({ scopeKey, path: rel }));
    watchers.watch('project:p1', '', dir);
    // On macOS the FSEvents stream starts after watch() returns, so an early change can go unreported: keep changing
    // the folder until one is reported.
    for (let i = 0; i < 100 && seen.length === 0; i += 1) {
      fs.writeFileSync(path.join(dir, `new-${i}.txt`), '');
      await new Promise((r) => setTimeout(r, 100));
    }
    watchers.unwatch('project:p1', '');
    expect(seen[0]).toEqual({ scopeKey: 'project:p1', path: '' });
  });
});
