import Database from 'better-sqlite3';
import os from 'node:os';
import { afterAll, describe, expect, it, onTestFinished, vi } from 'vitest';
import { runMigrations } from '../../src/main/db/migrate';
import type { Db } from '../../src/main/db/database';
import { TmuxServer, type TmuxResult } from '../../src/main/sessions/tmuxServer';
import {
  ThumbnailService,
  ThumbnailStore,
  buildCaptureChain,
  markerFor,
  parseActivity,
  splitCaptures,
} from '../../src/main/sessions/thumbnails';

// Pure helpers first. Then the service with a fake tmux (only the process boundary is stubbed). The last test runs real
// tmux on a throwaway socket and checks that colour escapes come back from `capture-pane -e -p`.

const ESC = '\u001b';

describe('thumbnail helpers', () => {
  it('parses session name and window activity per line', () => {
    expect(parseActivity('seh-a|1700000001\nseh-b|1700000009\nbad line\n')).toEqual(
      new Map([
        ['seh-a', '1700000001'],
        ['seh-b', '1700000009'],
      ]),
    );
  });

  it('builds one chained argv for several panes, with a marker after each capture', () => {
    expect(buildCaptureChain(['seh-a', 'seh-b'])).toEqual([
      'capture-pane', '-e', '-p', '-t', '=seh-a:', ';', 'display-message', '-p', markerFor('seh-a'),
      ';',
      'capture-pane', '-e', '-p', '-t', '=seh-b:', ';', 'display-message', '-p', markerFor('seh-b'),
    ]);
  });

  it('splits chain output per pane, keeping ANSI text and dropping the newline after each marker', () => {
    const stdout = `${ESC}[31mred${ESC}[0m\n${markerFor('seh-a')}\nplain\n${markerFor('seh-b')}\n`;
    expect(splitCaptures(stdout, ['seh-a', 'seh-b'])).toEqual(
      new Map([
        ['seh-a', `${ESC}[31mred${ESC}[0m\n`],
        ['seh-b', 'plain\n'],
      ]),
    );
  });
});

// Fake tmux: answers list-panes with the current activity and records every call, so the test sees what was asked.
function fakeTmux(activity: () => string, captureOutput: (argv: readonly string[]) => string) {
  const calls: string[][] = [];
  const tmux = {
    run: (args: readonly string[]): Promise<TmuxResult> => {
      calls.push([...args]);
      if (args[0] === 'list-panes') return Promise.resolve({ code: 0, stdout: activity(), stderr: '' });
      return Promise.resolve({ code: 0, stdout: captureOutput(args), stderr: '' });
    },
  };
  return { tmux, calls };
}

// The store is tested alone: the foreign key to sessions is switched off here, because these tests write thumbnails
// for sessions that have no row. The app keeps the key on.
function memoryStore(): ThumbnailStore {
  const db: Db = new Database(':memory:');
  db.pragma('foreign_keys = OFF');
  runMigrations(db);
  return new ThumbnailStore(db);
}

describe('ThumbnailService.tick', () => {
  it('captures only visible panes whose activity changed', async () => {
    const store = memoryStore();
    // Answers the chain for every pane it names: screen text, then that pane's marker.
    const fake = fakeTmux(() => 'seh-a|10\nseh-b|20\nseh-off|30\n', (argv) =>
      argv
        .filter((arg) => arg.startsWith('=') && arg.endsWith(':'))
        .map((target) => {
          const name = target.slice(1, -1);
          return `${name}-screen\n${markerFor(name)}\n`;
        })
        .join(''),
    );
    const service = new ThumbnailService({ tmux: fake.tmux, store, now: () => '2026-12-01T00:00:00.000Z' });
    service.setVisible([
      { sessionId: 'a', tmuxName: 'seh-a' },
      { sessionId: 'b', tmuxName: 'seh-b' },
    ]);

    const first = await service.tick();
    expect(first.map((u) => u.sessionId).sort()).toEqual(['a', 'b']);
    // The off-screen pane was never a target of a capture.
    const captured = fake.calls.filter((c) => c[0] === 'capture-pane').flatMap((c) => c);
    expect(captured).not.toContain('=seh-off:');

    // Nothing changed: no capture at all on the next tick.
    fake.calls.length = 0;
    expect(await service.tick()).toEqual([]);
    expect(fake.calls.map((c) => c[0])).toEqual(['list-panes']);
  });

  it('recaptures a pane when its activity changes, and keeps the last text in memory', async () => {
    const store = memoryStore();
    let text = 'first\n';
    let activity = '10';
    const fake = fakeTmux(
      () => `seh-a|${activity}\n`,
      () => `${text}${markerFor('seh-a')}\n`,
    );
    const service = new ThumbnailService({ tmux: fake.tmux, store, now: () => 'now' });
    service.setVisible([{ sessionId: 'a', tmuxName: 'seh-a' }]);
    expect(await service.tick()).toEqual([{ sessionId: 'a', text: 'first\n' }]);
    text = 'second\n';
    activity = '11';
    const updated = await service.tick();
    expect(updated).toEqual([{ sessionId: 'a', text: 'second\n' }]);
    expect(service.get('a')).toBe('second\n');
  });

  it('recaptures when more output lands in the same second as the capture (activity has 1 s resolution)', async () => {
    const store = memoryStore();
    let text = '\n';
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_700_000_000_500);
    onTestFinished(() => clock.mockRestore());
    const activity = '1700000000';
    const fake = fakeTmux(
      () => `seh-a|${activity}\n`,
      () => `${text}${markerFor('seh-a')}\n`,
    );
    const service = new ThumbnailService({ tmux: fake.tmux, store, now: () => 'now' });
    service.setVisible([{ sessionId: 'a', tmuxName: 'seh-a' }]);
    await service.tick();
    text = 'late\n';
    expect(await service.tick()).toEqual([{ sessionId: 'a', text: 'late\n' }]);
  });

  it('with no visible panes, a tick calls tmux not at all', async () => {
    const store = memoryStore();
    const fake = fakeTmux(() => 'seh-a|1\n', () => '');
    const service = new ThumbnailService({ tmux: fake.tmux, store, now: () => 'now' });
    expect(await service.tick()).toEqual([]);
    expect(fake.calls).toEqual([]);
  });

  it('a tick that starts while one is running shares that round: tmux is asked once', async () => {
    const store = memoryStore();
    const fake = fakeTmux(
      () => 'seh-a|1\n',
      () => `text\n${markerFor('seh-a')}\n`,
    );
    const service = new ThumbnailService({ tmux: fake.tmux, store, now: () => 'now' });
    service.setVisible([{ sessionId: 'a', tmuxName: 'seh-a' }]);
    const [first, second] = await Promise.all([service.tick(), service.tick()]);
    expect(second).toBe(first);
    expect(fake.calls.filter((c) => c[0] === 'list-panes')).toHaveLength(1);
  });

  it('a failed list-panes changes nothing', async () => {
    const store = memoryStore();
    const failing = {
      run: (): Promise<TmuxResult> => Promise.resolve({ code: 1, stdout: '', stderr: 'no server' }),
    };
    const service = new ThumbnailService({ tmux: failing, store, now: () => 'now' });
    service.setVisible([{ sessionId: 'a', tmuxName: 'seh-a' }]);
    expect(await service.tick()).toEqual([]);
    expect(service.get('a')).toBeNull();
  });

  it('captureNow stores the thumbnail, and get returns it after the memory is gone', async () => {
    const store = memoryStore();
    const fake = fakeTmux(() => '', () => `${ESC}[32mok${ESC}[0m\n${markerFor('seh-a')}\n`);
    const service = new ThumbnailService({ tmux: fake.tmux, store, now: () => '2026-12-01T00:00:00.000Z' });
    const text = await service.captureNow({ sessionId: 'a', tmuxName: 'seh-a' });
    expect(text).toBe(`${ESC}[32mok${ESC}[0m\n`);
    // A fresh service (as after an app restart) reads the stored row.
    const restarted = new ThumbnailService({ tmux: fake.tmux, store, now: () => 'later' });
    expect(restarted.get('a')).toBe(`${ESC}[32mok${ESC}[0m\n`);
  });
});

// Real tmux on a throwaway socket: the capture keeps colours and the activity gate lets it through.
describe('ThumbnailService with real tmux', () => {
  const socket = `seh-thumb-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
  const tmux = new TmuxServer(socket);

  afterAll(async () => {
    await tmux.run(['kill-server']);
  });

  it('captures the coloured screen of a live pane', async () => {
    const name = 'seh-thumb-real';
    await tmux.createSession({
      name,
      cols: 80,
      rows: 24,
      cwd: os.tmpdir(),
      command: "sh -c 'printf \"\\033[31mRED LINE\\033[0m\\n\"; sleep 30'",
      serverOptions: [{ scope: 'global', key: 'status', value: 'off' }],
      hooks: [],
    });
    const store = memoryStore();
    const service = new ThumbnailService({ tmux, store, now: () => 'now' });
    service.setVisible([{ sessionId: 'real', tmuxName: name }]);
    // The pane prints after a moment: poll until a capture contains the line (an earlier blank capture is allowed).
    // The bound is 20 s: under full-suite load the shell can start later than the default 5 s test timeout (063).
    let latest = '';
    for (let i = 0; i < 200 && !latest.includes('RED LINE'); i++) {
      const updates = await service.tick();
      if (updates.length > 0) latest = updates[updates.length - 1].text;
      if (!latest.includes('RED LINE')) await new Promise((r) => setTimeout(r, 100));
    }
    expect(latest).toContain('RED LINE');
    expect(latest).toContain(`${ESC}[31m`);
  }, 30_000);
});
