import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openChanges, parseLog } from '../../src/main/seh/sehLog';
import { readSehSnapshot } from '../../src/main/seh/sehProject';
import { MIRRORED_SEH_VERSION } from '../../src/main/seh/sehVersion';
import type { SehSnapshotDto, SehTaskDto } from '../../src/shared/sehTasks';
import { config, sehRepo, spec, tempDir, write } from '../fixtures/sehProject';

// 107: the open-change rule, the log it reads and the seh version the app mirrors.

type Row = [agent: string, action: string, note: string];
const fileLog = (rows: Row[]): string =>
  ['# Feature log', '', '| date | agent | action | note |', '|------|-------|--------|------|', ...rows.map(([a, k, n]) => `| 2026-12-27 | ${a} | ${k} | ${n} |`), ''].join('\n');
const trackerLog = (rows: Row[]): string => rows.map(([a, k, n]) => `${a} · ${k}\n${n.replace(/<br>/g, '\n')}`).join('\n\n');

const SPEC: Row = ['architect', 'spec change', 'spec change: a'];
const UX: Row = ['designer', 'ux change', 'ux change: b'];
const CLOSE: Row = ['implementer', 'implemented', 'done<br>C1: continue (pass 1) — no findings'];
const ACCEPT: Row = ['reviewer', 'review', 'review: accepted'];
const REJECT: Row = ['reviewer', 'review', 'review: rejected<br>❌ AC 1'];
const NO_VERDICT: Row = ['reviewer', 'review', 'review started'];

describe('the open changes of a log', () => {
  it('is the changes after the newest close-out or report, each with its further lines', () => {
    const rows: Row[] = [
      ['architect', 'spec change', 'spec change: old'],
      ACCEPT,
      ['architect', 'spec change', 'spec change: first line<br>second line<br>Q1: not part'],
      ['designer', 'ux change', 'note<br>ux change: a \\| b<br>D2: not part'],
    ];
    expect(openChanges(fileLog(rows))).toEqual(['first line\nsecond line', 'a | b']);
    expect(openChanges(trackerLog(rows))).toEqual(['first line\nsecond line', 'a | b']);
  });

  it('ignores a change written by another role or quoted inside a note', () => {
    expect(openChanges(fileLog([['implementer', 'note', 'spec change: x'], ['architect', 'spec change', 'said "spec change: x"'], ['architect', 'note', 'ux change: y']]))).toEqual([]);
  });
});

async function snapshot(root: string): Promise<Extract<SehSnapshotDto, { state: 'ok' }>> {
  const read = await readSehSnapshot(root);
  if (read.state !== 'ok') throw new Error('not a seh project');
  return read;
}

describe('the fact the window gets', () => {
  let dir: string;
  let root: string;
  beforeEach(() => {
    dir = tempDir();
    root = sehRepo(dir);
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));
  const task = async (key: string): Promise<SehTaskDto> => (await snapshot(root)).tasks.find((t) => t.key === key) as SehTaskDto;
  const add = (key: string, status: string, rows: Row[] | null): void => {
    write(root, `docs/features/${key}.feature.md`, spec(key, status));
    if (rows !== null) write(root, `docs/feature-log/${key}.log.md`, fileLog(rows));
  };

  it('is set only for the two built steps, whatever the other logs hold', async () => {
    const statuses = ['Nowe', 'W toku', 'Gotowe kodowo', 'W przeglądzie', 'Zrobione'];
    statuses.forEach((status, i) => add(`10${i}-t`, status, [SPEC]));
    const found = await Promise.all(statuses.map((_, i) => task(`10${i}-t`)));
    expect(found.map((t) => t.changes)).toEqual([[], [], ['a'], ['a'], []]);
  });

  it('is set for a task back in progress only when its log shows that it was built (130)', async () => {
    add('110-rebuild', 'W toku', [CLOSE, SPEC]);
    add('111-rejected', 'W toku', [REJECT, UX]);
    add('112-closed', 'W toku', [SPEC, CLOSE]);
    add('113-never', 'W toku', [NO_VERDICT, SPEC]);
    const found = await Promise.all(['110-rebuild', '111-rejected', '112-closed', '113-never'].map(task));
    expect(found.map((t) => t.changes)).toEqual([['a'], ['b'], [], []]);
  });

  it('says nothing for a missing log and that a log was not read when it cannot be', async () => {
    add('200-none', 'Gotowe kodowo', null);
    add('201-locked', 'Gotowe kodowo', [SPEC]);
    expect(await task('200-none')).toMatchObject({ changes: [], logUnread: null });
    if (process.getuid?.() === 0) return;
    const file = path.join(root, 'docs/feature-log/201-locked.log.md');
    fs.chmodSync(file, 0o000);
    try {
      expect(await task('201-locked')).toMatchObject({ changes: [], logUnread: 'file' });
    } finally {
      fs.chmodSync(file, 0o644);
    }
  });

  it('says nothing about the version without .seh or with the same or an older major', async () => {
    expect((await snapshot(root)).sehSkew).toBeNull();
    const [major] = MIRRORED_SEH_VERSION.split('.').map(Number);
    for (const version of [MIRRORED_SEH_VERSION, `${major}.9.3`, '3.7.0', '1.0.0']) {
      write(root, '.seh/VERSION', `${version}\n`);
      expect((await snapshot(root)).sehSkew, version).toBeNull();
    }
    write(root, '.seh/VERSION', `${major + 1}.0.0\n`);
    expect((await snapshot(root)).sehSkew).toEqual({ version: `${major + 1}.0.0` });
    for (const text of ['', 'latest\n']) {
      write(root, '.seh/VERSION', text);
      expect((await snapshot(root)).sehSkew, text).toEqual({ version: null });
    }
    fs.rmSync(path.join(root, '.seh/VERSION'));
    expect((await snapshot(root)).sehSkew).toEqual({ version: null });
    write(root, 'harness.config.json', '{ nope');
    expect((await snapshot(root)).sehSkew).toEqual({ version: null });
  });

  it('applies the rule to an older seh', async () => {
    write(root, 'harness.config.json', config());
    write(root, '.seh/VERSION', '3.7.0\n');
    add('300-old', 'Gotowe kodowo', [SPEC]);
    expect((await task('300-old')).changes).toEqual(['a']);
  });
});

// `.seh/` is installed per checkout and not committed: without it there is nothing to compare with.
const installed = path.resolve(__dirname, '../../.seh');

describe.skipIf(!fs.existsSync(installed))('the installed seh', () => {
  interface TaskState {
    parseLog(text: string): unknown[];
    changeOpen(entries: unknown[]): boolean;
  }

  it('has the major version the app mirrors: after an update, check the mirrored rules', () => {
    const version = fs.readFileSync(path.join(installed, 'VERSION'), 'utf8').trim();
    expect(version.split('.')[0]).toBe(MIRRORED_SEH_VERSION.split('.')[0]);
  });

  it('agrees with the app on whether a change is open, in both log forms', () => {
    const seh = createRequire(import.meta.url)(path.join(installed, 'scripts/task-state.cjs')) as TaskState;
    const rows = [SPEC, UX, CLOSE, ACCEPT, REJECT, NO_VERDICT];
    const logs: Row[][] = [[]];
    // Every ordered pick of up to three different rows, all on one date.
    for (const a of rows) {
      logs.push([a]);
      for (const b of rows) {
        if (b === a) continue;
        logs.push([a, b]);
        for (const c of rows) if (c !== a && c !== b) logs.push([a, b, c]);
      }
    }
    logs.push([['architect', 'note', 'x<br>spec change: y']], [['implementer', 'implemented', 'spec change: y']]);
    let open = 0;
    for (const log of logs) {
      for (const text of [fileLog(log), trackerLog(log)]) {
        const expected = seh.changeOpen(seh.parseLog(text));
        expect(openChanges(text).length > 0, text).toBe(expected);
        expect(parseLog(text), text).toEqual(seh.parseLog(text));
        if (expected) open += 1;
      }
    }
    expect(open).toBeGreaterThan(20);
    expect(openChanges(fileLog([SPEC, NO_VERDICT]))).toEqual(['a']);
  });
});
