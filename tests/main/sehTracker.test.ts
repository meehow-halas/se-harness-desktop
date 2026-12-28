import fs from 'node:fs';
import util from 'node:util';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase } from '../../src/main/db/database';
import { SessionTasks, SessionTaskStore, taskOfPrompt } from '../../src/main/seh/sessionTasks';
import type { TrackerRunner } from '../../src/main/seh/trackerRunner';
import type { TrackerService } from '../../src/main/seh/trackerService';
import type { SehSnapshotDto, SehTaskDto } from '../../src/shared/sehTasks';
import { ALL_OFF, ALL_ON, calls, item, memoryStore, trackerConfig, trackerRepo, trackerService } from '../fixtures/sehTracker';
import { git, spec, tempDir, write } from '../fixtures/sehProject';

type Ok = Extract<SehSnapshotDto, { state: 'ok' }>;

let dir: string;
let root: string;
let service: TrackerService;
let runner: TrackerRunner;
let store: ReturnType<typeof memoryStore>;

function start(writes: Record<string, boolean> = ALL_ON): void {
  root = trackerRepo(dir, writes);
  ({ service, runner } = trackerService(store.settings));
}

beforeEach(() => {
  dir = tempDir();
  store = memoryStore();
});

afterEach(() => {
  runner.dispose();
  fs.rmSync(dir, { recursive: true, force: true });
});

async function read(from = root): Promise<Ok> {
  const snapshot = await service.snapshot(from);
  if (snapshot.state !== 'ok') throw new Error('not a seh project');
  return snapshot;
}
async function task(key: string): Promise<SehTaskDto> {
  const found = (await read()).tasks.find((t) => t.key === key);
  if (!found) throw new Error(`no task ${key}`);
  return found;
}
// Every queued call has answered.
const quiet = async (): Promise<void> => {
  await new Promise((r) => setTimeout(r, 100));
  await vi.waitFor(async () => {
    for (const t of (await read()).tasks) expect([t.tracker?.read.reading ?? false, t.tracker?.item.reading ?? false]).toEqual([false, false]);
    // Scripts start slowly while the whole suite runs.
  }, { timeout: 10_000 });
};

describe('consent', () => {
  it('starts nothing before it, then calls only get, and asks again after a script, URL or user change', async () => {
    start();
    await service.refresh('a', root);
    await service.open('a', root, '005-remote');
    await service.show('a', root, '001-local', 'Update from Jira');
    expect(await service.openKey('a', root, 'GG-7', 'Open GG-7 from Jira')).toMatchObject({ ok: false, failure: { kind: 'consent' } });
    await service.turnEnded(root, [{ root, taskKey: '005-remote' }]);
    expect(calls(root)).toEqual([]);
    expect((await read()).tracker).toMatchObject({ consent: 'needed', command: '.seh/scripts/jira get', directory: root, always: true, scripts: '.seh/scripts' });
    expect((await read(path.join(root, 'frontend'))).tracker?.scripts).toBe('../.seh/scripts');

    await service.allow(path.join(root, 'frontend'));
    await service.refresh('a', root);
    await quiet();
    expect((await read()).tracker?.consent).toBe('allowed');
    expect(new Set(calls(root))).toEqual(new Set(['get|GG-1', 'get|GG-5', 'get|GG-9']));

    for (const change of [
      () => write(root, '.seh/scripts/lib.sh', '# new'),
      () => write(root, 'harness.config.json', trackerConfig(ALL_ON, 'https://other.atlassian.net')),
      () => write(root, 'harness.config.local.json', JSON.stringify({ agents: { tracker: { user: 'x@y.z' } } })),
    ]) {
      await service.allow(root);
      await quiet();
      change();
      fs.writeFileSync(path.join(root, 'stub/calls'), '');
      expect((await read()).tracker?.consent).toBe('changed');
      expect((await task('005-remote')).tracker?.read.content).toBeNull();
      await service.refresh('a', root);
      await service.open('a', root, '005-remote');
      expect(calls(root)).toEqual([]);
    }
  });

  it('drops content and starts nothing after it is withdrawn', async () => {
    start();
    await service.allow(root);
    await service.refresh('a', root);
    await quiet();
    expect((await task('005-remote')).tracker?.read.content?.spec).toBe('Tracker spec of five');
    await service.withdraw(root);
    fs.writeFileSync(path.join(root, 'stub/calls'), '');
    expect((await task('005-remote')).tracker?.read.content).toBeNull();
    await service.refresh('a', root);
    expect(calls(root)).toEqual([]);
  });

  it('never runs the copy of a task worktree', async () => {
    start();
    const tree = path.join(root, '.git', 'seh-worktrees', '005-remote');
    git(root, 'worktree', 'add', '-q', '-b', '005-remote', tree);
    write(tree, '.seh/scripts/jira', '#!/bin/sh\ntouch ran-in-worktree\n');
    fs.chmodSync(path.join(tree, '.seh/scripts/jira'), 0o755);
    await service.allow(root);
    await service.refresh('a', root);
    await quiet();
    expect((await task('005-remote')).worktree).not.toBeNull();
    expect(calls(root)).toContain('get|GG-5');
    expect(fs.existsSync(path.join(tree, 'ran-in-worktree'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'ran-in-worktree'))).toBe(false);
  });
});

describe('"Update from Jira" of a task opened by key', () => {
  it('says a failure where the stored parts are shown, and a later success clears it', async () => {
    start();
    item(root, 'GG-7', { summary: 'Seventh', status: 'Backlog', spec: 'Seven spec' });
    await service.allow(root);
    expect(await service.openKey('a', root, 'GG-7', 'Open GG-7 from Jira')).toEqual({ ok: true, taskKey: 'GG-7' });
    const answer = path.join(root, 'stub/GG-7.fail');
    fs.writeFileSync(answer, 'BLOCKED: Jira request failed — check the Jira URL and retry\n');
    await service.show('a', root, 'GG-7', 'Update from Jira');
    await quiet();
    let tracker = (await task('GG-7')).tracker;
    expect(tracker?.read.failure?.kind).toBe('network');
    expect(tracker?.item.failure?.kind).toBe('network');
    expect(tracker?.read.content?.spec).toBe('Seven spec');

    fs.rmSync(answer);
    await service.show('a', root, 'GG-7', 'Update from Jira');
    await quiet();
    tracker = (await task('GG-7')).tracker;
    expect(tracker?.read.failure).toBeNull();
    expect(tracker?.item.failure).toBeNull();
  });
});

describe('"Update from Jira" with every write action off', () => {
  it('keeps the failure to the item: nothing the app reads itself failed', async () => {
    start(ALL_OFF);
    await service.allow(root);
    fs.writeFileSync(path.join(root, 'stub/GG-5.fail'), 'BLOCKED: Jira request failed — check the Jira URL and retry\n');
    await service.show('a', root, '005-remote', 'Update from Jira');
    await quiet();
    const tracker = (await task('005-remote')).tracker;
    expect(tracker?.item.failure?.kind).toBe('network');
    expect(tracker?.read.failure).toBeNull();
  });
});

describe('closing the panel', () => {
  it('drops the queued "Update from Jira" and "Open <KEY>" calls', async () => {
    start();
    write(root, '.seh/scripts/jira', '#!/bin/sh\necho "$2" >> stub/calls\nwhile [ ! -f go ]; do sleep 0.05; done\n');
    await service.allow(root);
    // Four calls of turn ends, which no panel owns, fill every slot.
    for (const key of ['GG-1', 'GG-5', 'GG-21', 'GG-22']) {
      write(root, `docs/features/${key}.feature.md`, spec(key, 'Nowe'));
      await service.turnEnded(root, [{ root, taskKey: key === 'GG-1' ? '001-local' : key === 'GG-5' ? '005-remote' : key }]);
    }
    await vi.waitFor(() => expect(calls(root)).toHaveLength(4), { timeout: 10_000 });
    write(root, 'docs/features/023-x.feature.md', spec('X', 'Nowe', 'tracker: GG-23\n'));
    await service.show('a', root, '023-x', 'Update from Jira');
    const opened = service.openKey('a', root, 'GG-24', 'Open GG-24 from Jira');
    await vi.waitFor(() => {
      expect(runner.has(`${root}\nGG-23`, 'Update from Jira')).toBe(true);
      expect(runner.has(`${root}\nGG-24`, 'Open GG-24 from Jira')).toBe(true);
    }, { timeout: 10_000 });
    service.close('a');
    expect(await opened).toMatchObject({ ok: false });
    write(root, 'go', '');
    await quiet();
    expect(calls(root)).toHaveLength(4);
  }, 60_000);
});

describe('credentials', () => {
  it('appear neither in what the app shows nor in its logs', async () => {
    start();
    const secret = 'token-4711-secret';
    write(root, '.seh/scripts/jira', `#!/bin/sh\necho "curl: user a@b.c:${secret}" >&2\necho "trace ${secret}"\necho "BLOCKED: Jira request failed — check the Jira URL and retry"\nexit 1\n`);
    const logged: unknown[] = [];
    const spies = (['log', 'warn', 'error'] as const).map((level) => vi.spyOn(console, level).mockImplementation((...args) => void logged.push(...args)));
    try {
      await service.allow(root);
      await service.refresh('a', root);
      await quiet();
      const snapshot = await read();
      expect(snapshot.tasks.find((t) => t.key === '005-remote')?.tracker?.read.failure?.kind).toBe('network');
      expect(util.inspect([snapshot, logged, [...store.values.values()]], { depth: null, maxStringLength: null, maxArrayLength: null })).not.toContain(secret);
    } finally {
      spies.forEach((s) => s.mockRestore());
    }
  });
});

describe('what is read', () => {
  it('with every write action off reads nothing by itself; "Update from Jira" passes the clicked label', async () => {
    start(ALL_OFF);
    write(root, 'docs/features/005-remote.feature.md', spec('Remote five', 'Nowe', 'tracker: GG-5\n'));
    await service.allow(root);
    await service.refresh('a', root);
    await service.open('a', root, '001-local');
    await service.turnEnded(root, [{ root, taskKey: '001-local' }]);
    expect(calls(root)).toEqual([]);
    await service.show('a', root, '001-local', 'Update from Jira');
    await quiet();
    expect(calls(root)).toEqual(['get|GG-1|--user-request|Update from Jira']);
    const found = await task('001-local');
    expect(found.tracker?.item.content).toMatchObject({ summary: 'Item GG-1', status: 'Doing', spec: 'Tracker spec of one', log: 'Tracker log' });
    // The local status still rules.
    expect(found.status).toMatchObject({ kind: 'group', group: 0 });
  });

  it('groups tracker statuses by the configured names, the earlier step first', async () => {
    start();
    await service.allow(root);
    await service.refresh('a', root);
    await quiet();
    expect((await task('005-remote')).status).toEqual({ kind: 'group', group: 2, raw: 'Coding done' });
    // A local status line still rules until seh moves it.
    expect((await task('001-local')).status).toMatchObject({ group: 0 });
    item(root, 'GG-5', { status: 'Parked' });
    await service.refresh('a', root);
    await quiet();
    expect((await task('005-remote')).status).toEqual({ kind: 'unknown', raw: 'Parked', tracker: true });
    write(root, 'harness.config.json', JSON.stringify({ agents: { tracker: { kind: 'jira', url: 'https://x.atlassian.net', user: 'a@b.c', write: ALL_ON, statuses: { todo: 'Same', inProgress: 'Same' } } } }));
    item(root, 'GG-5', { status: 'Same' });
    await service.allow(root);
    await quiet();
    await service.refresh('a', root);
    await quiet();
    expect((await task('005-remote')).status).toMatchObject({ group: 0 });
  });

  it('takes local parts from files, and follows a write action switched while the panel is open', async () => {
    start({ spec: false, prompt: true, log: false, status: true });
    await service.allow(root);
    await service.refresh('a', root);
    await quiet();
    let found = await task('001-local');
    expect(found.docs.spec.state).toBe('file');
    expect(found.tracker?.read.content).toMatchObject({ spec: null, prompt: 'Tracker prompt', log: null });
    write(root, 'harness.config.json', trackerConfig({ spec: false, prompt: false, log: true, status: true }));
    await service.configChanged('a');
    await quiet();
    found = await task('001-local');
    expect(found.docs.prompt.state).toBe('file');
    expect(found.docs.log.state).toBe('tracker');
    expect(found.tracker?.read.content).toMatchObject({ prompt: null, log: 'Tracker log' });
  });

  it('reads only the task of a finished turn, and nothing for an unlinked session', async () => {
    start();
    await service.allow(root);
    await service.turnEnded(root, []);
    await service.turnEnded(root, [{ root, taskKey: '005-remote' }]);
    await quiet();
    expect(calls(root)).toEqual(['get|GG-5']);
  });

  it('keeps local content and says why a read failed', async () => {
    start();
    write(root, 'stub/GG-1.fail', 'BLOCKED: Jira token is missing — put jiraToken in harness.credentials.local.json\n');
    await service.allow(root);
    await service.refresh('a', root);
    await quiet();
    const found = await task('001-local');
    expect(found.tracker?.read.failure?.kind).toBe('credentials');
    expect(found.title).toBe('Local one');
  });

  it('starts no script for a key without the tracker key form', async () => {
    start();
    write(root, 'docs/features/007-bad.feature.md', spec('Bad', 'Nowe', 'tracker: --help\n'));
    await service.allow(root);
    await service.refresh('a', root);
    expect(await service.openKey('a', root, '--help', 'Open')).toMatchObject({ ok: false });
    expect(await service.openKey('a', root, '12', 'Open')).toMatchObject({ ok: false });
    await quiet();
    expect(calls(root).filter((c) => !/^get\|GG-\d+$/.test(c))).toEqual([]);
    expect((await task('007-bad')).tracker).toBeNull();
  });
});

describe('depends', () => {
  it('names an entry that cannot be read, and blocks only on a read, unfinished one', async () => {
    start();
    expect((await task('005-remote')).unreadDepends).toEqual(['GG-9']);
    await service.allow(root);
    await service.refresh('a', root);
    await quiet();
    expect(await task('005-remote')).toMatchObject({ unreadDepends: [], unmetDepends: [] });
    item(root, 'GG-9', { status: 'Shipped' });
    await service.refresh('a', root);
    await quiet();
    expect((await task('005-remote')).unmetDepends).toEqual(['GG-9']);
    fs.rmSync(path.join(root, 'stub/GG-9.out'));
    await service.allow(root);
    await quiet();
    expect((await task('005-remote')).unreadDepends).toEqual(['GG-9']);
    write(root, 'docs/features/008-x.feature.md', spec('X', 'Nowe', 'depends: [999-nowhere]\n'));
    expect((await task('008-x')).unreadDepends).toEqual(['999-nowhere']);
  });
});

describe('open by key', () => {
  it('lists the task, remembers only the key, and merges with local files', async () => {
    start();
    item(root, 'GG-7', { summary: 'Seventh', status: 'Checking', spec: 'S7' });
    await service.allow(root);
    expect(await service.openKey('a', root, 'GG-99', 'Open GG-99 from Jira')).toMatchObject({ ok: false, failure: { kind: 'not-found' } });
    expect((await read()).tasks.map((t) => t.key)).not.toContain('GG-99');
    expect(await service.openKey('a', root, 'GG-7', 'Open GG-7 from Jira')).toEqual({ ok: true, taskKey: 'GG-7' });
    expect(calls(root)).toContain('get|GG-7|--user-request|Open GG-7 from Jira');
    expect(await task('GG-7')).toMatchObject({ byKey: true, title: 'Seventh', status: { kind: 'group', group: 3 } });
    expect([...store.values.values()].join()).not.toContain('Seventh');
    expect([...store.values.values()].join()).not.toContain('S7');

    // After a restart the key is still there, its content is read again.
    runner.dispose();
    ({ service, runner } = trackerService(store.settings));
    expect(await task('GG-7')).toMatchObject({ title: null, status: { kind: 'tracker' } });
    await service.refresh('a', root);
    await quiet();
    expect((await task('GG-7')).title).toBe('Seventh');

    await service.removeKey(root, 'GG-7');
    expect((await read()).tasks.map((t) => t.key)).not.toContain('GG-7');
    await service.restoreKey(root, 'GG-7');
    expect((await task('GG-7')).title).toBe('Seventh');

    write(root, 'docs/features/009-seven.feature.md', spec('Seven', 'Nowe', 'tracker: GG-7\n'));
    const keys = (await read()).tasks.map((t) => t.key);
    expect(keys).toContain('009-seven');
    expect(keys).not.toContain('GG-7');
    expect(await service.openKey('a', root, 'GG-7', 'x')).toEqual({ ok: true, taskKey: '009-seven' });
  });

  it('reads parts whose action is off only on the click', async () => {
    start({ spec: false, prompt: false, log: false, status: false });
    item(root, 'GG-7', { spec: 'S7' });
    await service.allow(root);
    await service.openKey('a', root, 'GG-7', 'Open GG-7 from Jira');
    fs.writeFileSync(path.join(root, 'stub/calls'), '');
    await service.refresh('a', root);
    await quiet();
    // Its status is the tracker's: no local spec holds the key.
    expect(calls(root).sort()).toEqual(['get|GG-7', 'get|GG-9']);
    expect((await task('GG-7')).tracker?.read.content?.spec).toBeNull();
    expect((await task('GG-7')).tracker?.item.content?.spec).toBe('S7');
  });
});

describe('the inserted prompt line', () => {
  const line = 'Read the implementation prompt of 005-remote (../.seh/scripts/jira get 005-remote)';

  it('names a default-named session and links it, and not a renamed one', async () => {
    start();
    await service.allow(root);
    const db = openDatabase(path.join(dir, 'app.db'));
    const renamed: [string, string][] = [];
    const links = new SessionTaskStore(db);
    const linked = vi.spyOn(links, 'link').mockReturnValue(true);
    const sessions = new SessionTasks({
      links,
      names: { setAutoName: (id, name) => (renamed.push([id, name]), id === 'default'), setCommandName: () => true },
      autoName: () => false,
      directoryOf: () => path.join(root, 'frontend'),
      snapshot: (from) => service.snapshot(from),
      changed: () => undefined,
    });
    await sessions.onPrompt('default', line);
    expect(renamed).toEqual([['default', 'GG-5 Remote five']]);
    expect(linked.mock.calls[0]?.slice(0, 3)).toEqual(['default', root, '005-remote']);
    db.close();
  });

  it('is the only form of it that names a task', async () => {
    start();
    expect(await taskOfPrompt(root, line)).not.toBeNull();
    expect(await taskOfPrompt(root, "Read the implementation prompt of GG-5 ('/a b/.seh/scripts'/jira get GG-5)")).not.toBeNull();
    expect(await taskOfPrompt(root, 'Read the implementation prompt of GG-5 (.seh/scripts/jira get GG-1)')).toBeNull();
  });
});
