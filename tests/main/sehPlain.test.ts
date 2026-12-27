import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { registerSehTasksIpc } from '../../src/main/seh/ipc';
import { locateSeh, readSehSnapshot } from '../../src/main/seh/sehProject';
import { SehWatches } from '../../src/main/seh/sehWatch';
import { IPC } from '../../src/shared/api';
import type { SehSnapshotDto, SehTaskContextDto } from '../../src/shared/sehTasks';
import { ALL_ON, calls, item, memoryStore, trackerRepo, trackerService } from '../fixtures/sehTracker';
import { config, git, sehRepo, spec, STATUSES, tempDir, write } from '../fixtures/sehProject';

// Tasks in projects without seh (109): finding the project, the three cases, statuses, watching, the idle tracker.

let dir: string;
let root: string;
let watches: SehWatches | null = null;

beforeEach(() => {
  dir = tempDir();
  root = sehRepo(dir);
});

afterEach(() => {
  watches?.unwatch('k');
  watches = null;
  fs.rmSync(dir, { recursive: true, force: true });
});

async function read(from = root): Promise<Extract<SehSnapshotDto, { state: 'ok' }>> {
  const snapshot = await readSehSnapshot(from);
  if (snapshot.state !== 'ok') throw new Error('no tasks');
  return snapshot;
}
const noSeh = (): void => fs.rmSync(path.join(root, '.seh'), { recursive: true });
const noConfig = (): void => fs.rmSync(path.join(root, 'harness.config.json'));

describe('whether seh is present', () => {
  it('tells the three cases without it apart, and says nothing with it', async () => {
    expect((await read()).plain).toBeUndefined();
    noSeh();
    expect((await read()).plain).toEqual({ reason: 'not-installed', setup: null });
    write(root, '.seh/PREFIX', 'z-\n');
    noConfig();
    expect((await read()).plain).toEqual({ reason: 'not-set-up', setup: '/z-setit' });
    noSeh();
    expect((await read()).plain).toEqual({ reason: 'absent', setup: null });
  });

  it('names the setup command with the prefix of the config first', async () => {
    write(root, 'harness.config.json', JSON.stringify({ seh: { generatedPrefix: 'y-' } }));
    noSeh();
    expect((await read()).plain?.setup).toBe('/y-setit');
  });

  it('counts the ignored `.seh/` of the main checkout in a linked worktree', async () => {
    write(root, '.gitignore', '.seh/\n');
    git(root, 'rm', '-rq', '--cached', '.seh');
    git(root, 'add', '.gitignore');
    git(root, 'commit', '-qm', 'ignore seh');
    const linked = path.join(dir, 'linked');
    git(root, 'worktree', 'add', '-q', '-b', 'side', linked);
    expect(fs.existsSync(path.join(linked, '.seh'))).toBe(false);
    expect((await read(linked)).plain).toBeUndefined();
    noSeh();
    expect((await read(linked)).plain?.reason).toBe('not-installed');
  });

  it('keeps the behaviour under a registry: beside the config, above it, and one that cannot be read', async () => {
    noSeh();
    write(dir, 'seh.workspace.json', '{}');
    expect((await read()).plain).toBeUndefined();
    noConfig();
    expect(await readSehSnapshot(root)).toEqual({ state: 'none' });
    fs.rmSync(path.join(dir, 'seh.workspace.json'));
    fs.symlinkSync(path.join(dir, 'gone'), path.join(root, 'seh.workspace.json'));
    expect(await readSehSnapshot(root)).toEqual({ state: 'none' });
  });
});

describe('a project without a config', () => {
  it('is found by its specs, nearest first, up to the git root, outside git only there', async () => {
    noConfig();
    expect((await locateSeh(path.join(root, 'frontend'))).root).toBe(root);
    write(root, 'frontend/docs/features/001-sub.feature.md', spec('Sub', 'todo'));
    expect((await locateSeh(path.join(root, 'frontend'))).root).toBe(path.join(root, 'frontend'));
    const plain = path.join(dir, 'plain');
    write(plain, 'docs/features/001-a.feature.md', spec('A', 'todo'));
    fs.mkdirSync(path.join(plain, 'sub'));
    expect((await locateSeh(plain)).root).toBe(plain);
    expect((await locateSeh(path.join(plain, 'sub'))).root).toBeNull();
  });

  it('groups by the seh defaults, also for a step a config leaves out, and offers nothing for a bad config', async () => {
    noConfig();
    write(root, 'docs/features/050-review.feature.md', spec('R', 'in review'));
    const snapshot = await read();
    expect(snapshot.groups).toEqual(['todo', 'in progress', 'implemented', 'in review', 'done']);
    expect(snapshot.tasks.find((t) => t.key === '050-review')?.status).toMatchObject({ kind: 'group', group: 3 });
    write(root, 'harness.config.json', JSON.stringify({ agents: { statuses: { todo: 'Kolejka' } } }));
    noSeh();
    expect((await read()).groups).toEqual(['Kolejka', 'in progress', 'implemented', 'in review', 'done']);
    write(root, 'harness.config.json', '{');
    expect(await read()).toMatchObject({ groups: [], configError: 'harness.config.json is not valid JSON.' });
    write(root, '.seh/VERSION', '4.0.0\n');
    expect(await read()).toMatchObject({ groups: [], configError: 'harness.config.json is not valid JSON.' });
  });

  it('has no tasks without a spec', async () => {
    noConfig();
    fs.rmSync(path.join(root, 'docs/features'), { recursive: true });
    expect(await readSehSnapshot(root)).toEqual({ state: 'none' });
  });
});

describe('watching without seh', () => {
  // The change is repeated until reported: fs.watch can miss what happens as it starts.
  async function reported(change: (attempt: number) => void): Promise<void> {
    const before = changed;
    let attempt = 0;
    await expect
      .poll(
        () => {
          change((attempt += 1));
          return changed;
        },
        { timeout: 8000, interval: 600 },
      )
      .toBeGreaterThan(before);
  }

  let changed = 0;

  async function watch(): Promise<void> {
    changed = 0;
    watches = new SehWatches(() => (changed += 1));
    await watches.watch('k', root);
  }

  it('reports the first spec of a project without a config', async () => {
    noConfig();
    fs.rmSync(path.join(root, 'docs'), { recursive: true });
    await watch();
    await reported((n) => write(root, `docs/features/00${n}-first.feature.md`, spec('First', 'todo')));
  }, 20_000);

  it('reports `.seh/` appearing and disappearing', async () => {
    noSeh();
    await watch();
    // Toggled: a missed creation is made again.
    const gone = (): void => fs.rmSync(path.join(root, '.seh'), { recursive: true, force: true });
    const back = (): void => write(root, '.seh/VERSION', '4.0.0\n');
    await reported((n) => (n % 2 ? back() : gone()));
    back();
    await new Promise((resolve) => setTimeout(resolve, 600));
    await reported((n) => (n % 2 ? gone() : back()));
  }, 30_000);
});

describe('the tracker without seh', () => {
  it('asks no consent, starts nothing, keeps the keys opened by key and the item link', async () => {
    const tracked = trackerRepo(dir, ALL_ON);
    item(tracked, 'GG-7', { summary: 'Opened', status: 'Doing' });
    fs.rmSync(path.join(tracked, '.seh'), { recursive: true });
    const { values, settings } = memoryStore();
    settings.addKey(tracked, 'GG-7');
    const { service } = trackerService(settings);
    const before = JSON.stringify([...values]);
    await service.refresh('k', tracked);
    await service.open('k', tracked, '005-remote');
    await service.show('k', tracked, '001-local', 'Show Jira item');
    expect(await service.openKey('k', tracked, 'GG-9', 'Open GG-9')).toMatchObject({ ok: false });
    const snapshot = await service.snapshot(tracked);
    if (snapshot.state !== 'ok') throw new Error('no tasks');
    expect(snapshot.tracker).toBeNull();
    expect(snapshot.plain?.reason).toBe('not-installed');
    const opened = snapshot.tasks.find((t) => t.key === 'GG-7');
    expect(opened).toMatchObject({ byKey: true, title: null, status: { kind: 'tracker', reading: false }, tracker: { url: 'https://x.atlassian.net/browse/GG-7' } });
    expect(calls(tracked)).toEqual([]);
    expect(JSON.stringify([...values])).toBe(before);
    await service.removeKey(tracked, 'GG-7');
    expect(settings.keys(tracked)).toEqual([]);
  });

  it('uses the configured statuses', async () => {
    noSeh();
    expect((await read()).groups).toEqual(Object.values(STATUSES));
    write(root, 'harness.config.json', config({ statuses: { ...STATUSES, todo: 'Inne' } }));
    expect((await read()).groups[0]).toBe('Inne');
  });
});

describe('where sessions work, for the warning', () => {
  it('compares checkouts: a subdirectory is the same one, another worktree is not, and with seh nothing is reported', async () => {
    const tree = path.join(dir, 'linked');
    git(root, 'worktree', 'add', '-q', '-b', 'side', tree);
    const session = (id: string) => ({ taskKey: '010-search', id, name: id, workspaceId: 'w1', workspaceName: 'W', projectId: 'p1' });
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
    registerSehTasksIpc(
      { handle: (channel, listener) => void handlers.set(channel, listener) },
      {
        rootFor: (scope) => ({ own: root, sub: path.join(root, 'frontend'), away: tree })[scope.id] ?? root,
        sessionsOf: () => [session('sub'), session('away')],
        sidebarOrder: () => ['away', 'sub'],
        workspacesOf: () => [],
        send: () => undefined,
      },
    );
    const context = async () => (await handlers.get(IPC.sehTasksContext)?.({}, { kind: 'session', id: 'own' })) as SehTaskContextDto;
    expect((await context()).own).toBeUndefined();
    noSeh();
    const found = await context();
    expect(found.own).toBe(root);
    expect(found.sessions.map((s) => [s.id, s.checkout, s.rank])).toEqual([
      ['sub', root, 1],
      ['away', tree, 0],
    ]);
  });
});
