import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { IPC, type FileEntryDto, type FilesChangedEvent, type ShellScopeDto } from '../../src/shared/api';
import { registerChangesIpc } from '../../src/main/changes/ipc';
import type { BranchListDto, ChangeDiffDto, ChangesSnapshotDto, CommitDto } from '../../src/shared/changes';
import { registerFilesIpc } from '../../src/main/files/ipc';
import { openDatabase, type Db } from '../../src/main/db/database';
import { KeyValueStore } from '../../src/main/db/keyValueStore';
import { runMigrations } from '../../src/main/db/migrate';
import type { IpcHandleTarget } from '../../src/main/ipc';

// The Files and Changes IPC handlers, called through a stub IPC target with real temporary git repositories.
// Git identity of the test repositories, independent of ~/.gitconfig (063). The code under test runs git with
// process.env (commitAll, commitAndPush), so the identity is set there for this file and restored after it.
const IDENTITY = {
  GIT_AUTHOR_NAME: 'Test',
  GIT_AUTHOR_EMAIL: 'test@example.invalid',
  GIT_COMMITTER_NAME: 'Test',
  GIT_COMMITTER_EMAIL: 'test@example.invalid',
  GIT_CONFIG_GLOBAL: '/dev/null',
};
const ENV = { ...process.env, ...IDENTITY };
const savedEnv = Object.fromEntries(Object.keys(IDENTITY).map((k) => [k, process.env[k]]));
beforeAll(() => {
  Object.assign(process.env, IDENTITY);
});
afterAll(() => {
  for (const [k, v] of Object.entries(savedEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

type Handler = (event: unknown, ...args: unknown[]) => unknown;

function git(cwd: string, ...args: string[]): string {
  return execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' });
}

const PROJECT: ShellScopeDto = { kind: 'project', id: 'p1' };

let base: string;
let repo: string;
let linked: string;
let unlisted: string;
let db: Db;
let handlers: Map<string, Handler>;
let events: FilesChangedEvent[];

function stubTarget(): IpcHandleTarget {
  return {
    handle: (channel, listener) => {
      handlers.set(channel, listener as Handler);
    },
  };
}

function call<T>(channel: string, ...args: unknown[]): Promise<T> {
  const handler = handlers.get(channel);
  if (!handler) return Promise.reject(new Error(`${channel} is not registered`));
  return Promise.resolve().then(() => handler(undefined, ...args) as T);
}

function setup(rootFor: (scope: ShellScopeDto) => string | null): void {
  const settings = new KeyValueStore(db, 'settings');
  registerFilesIpc(stubTarget(), { rootFor, settings, send: (event) => events.push(event) });
  registerChangesIpc(stubTarget(), { rootFor });
}

beforeEach(() => {
  base = realpathSync(mkdtempSync(path.join(os.tmpdir(), 'seh-viewroot-ipc-')));
  repo = path.join(base, 'main');
  mkdirSync(repo);
  git(repo, 'init', '-q', '-b', 'main');
  writeFileSync(path.join(repo, 'a.txt'), 'one\n');
  git(repo, 'add', '-A');
  git(repo, 'commit', '-q', '-m', 'init');
  linked = path.join(base, 'wt-feature');
  git(repo, 'worktree', 'add', '-q', '-b', 'feature/x', linked);
  writeFileSync(path.join(linked, 'only-in-wt.txt'), 'wt\n');
  unlisted = path.join(base, 'unlisted');
  mkdirSync(unlisted);
  writeFileSync(path.join(unlisted, 'secret.txt'), 'x\n');
  db = openDatabase(path.join(base, 'seh.db'));
  runMigrations(db);
  handlers = new Map();
  events = [];
});

afterEach(() => {
  db.close();
  rmSync(base, { recursive: true, force: true });
});

describe('files IPC with a worktree argument', () => {
  it('lists the chosen worktree, not the scope root', async () => {
    setup(() => repo);
    const entries = await call<FileEntryDto[]>(IPC.filesList, PROJECT, '', linked);
    expect(entries.map((e) => e.name)).toEqual(['a.txt', 'only-in-wt.txt']);
  });

  it('keeps today\'s behaviour when no worktree is given (null and absent)', async () => {
    setup(() => repo);
    const withNull = await call<FileEntryDto[]>(IPC.filesList, PROJECT, '', null);
    const absent = await call<FileEntryDto[]>(IPC.filesList, PROJECT, '');
    expect(withNull.map((e) => e.name)).toEqual(['a.txt']);
    expect(absent).toEqual(withNull);
  });

  it.each([
    ['an unlisted directory', () => unlisted],
    ['the parent of the worktree', () => base],
    ['a symlink to an unlisted directory', () => symlinkTo(unlisted)],
  ])('rejects %s on list, preview and relativeTo without reading it', async (_label, pick) => {
    setup(() => repo);
    const requested = pick();
    await expect(call(IPC.filesList, PROJECT, '', requested)).rejects.toThrow('Worktree not available');
    await expect(call(IPC.filesReadPreview, PROJECT, 'secret.txt', requested)).rejects.toThrow('Worktree not available');
    await expect(call(IPC.filesRelativeTo, PROJECT, path.join(unlisted, 'secret.txt'), requested)).rejects.toThrow(
      'Worktree not available',
    );
  });

  it('rejects a watch on an unlisted directory and starts no watcher', async () => {
    setup(() => repo);
    await expect(call(IPC.filesWatch, PROJECT, '', unlisted)).rejects.toThrow('Worktree not available');
    writeFileSync(path.join(unlisted, 'new.txt'), 'y\n');
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(events).toEqual([]);
  });

  it('tags events of a chosen worktree with its own key, and the default root with the plain key', async () => {
    setup(() => repo);
    await call(IPC.filesWatch, PROJECT, '', linked);
    await call(IPC.filesWatch, PROJECT, '');
    const deadline = Date.now() + 10_000;
    let writes = 0;
    let nextWrite = 0;
    while (!events.some((e) => e.scopeKey.includes('\u0000wt:')) && Date.now() < deadline) {
      // fs.watch can coalesce or drop one notification under full-suite load: rewrite the file until one arrives.
      if (Date.now() >= nextWrite) {
        writeFileSync(path.join(linked, 'touched.txt'), `z${writes++}\n`);
        nextWrite = Date.now() + 500;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const keys = events.map((e) => e.scopeKey);
    expect(keys).toContain(`project:p1\u0000wt:${realpathSync(linked)}`);
    expect(keys).not.toContain(`project:p1\u0000wt:${repo}`);
    await call(IPC.filesUnwatch, PROJECT, '', linked);
    await call(IPC.filesUnwatch, PROJECT, '');
  }, 15_000); // the poll above waits up to 10 s for the watcher; the default 5 s timeout cut it short under full-suite load

  it('unwatch without a worktree needs no directory, as before (a scope with no root)', async () => {
    setup(() => null);
    await expect(call(IPC.filesUnwatch, PROJECT, '')).resolves.toBeUndefined();
  });
});

describe('changes IPC with a worktree argument', () => {
  it('reads status of the chosen worktree', async () => {
    setup(() => repo);
    const snapshot = await call<{ state: string; entries: { path: string }[] }>(IPC.changesStatus, PROJECT, linked);
    expect(snapshot.state).toBe('ok');
    expect(snapshot.entries.map((e) => e.path)).toContain('only-in-wt.txt');
  });

  it('rejects status and commit for an unlisted directory and changes nothing there', async () => {
    setup(() => repo);
    await expect(call(IPC.changesStatus, PROJECT, unlisted)).rejects.toThrow('Worktree not available');
    await expect(call(IPC.changesCommit, PROJECT, 'msg', unlisted)).rejects.toThrow('Worktree not available');
    expect(git(repo, 'rev-list', '--count', 'main').trim()).toBe('1');
    expect(git(repo, 'status', '--porcelain')).toBe('');
  });

  it('commit through the handler lands on the worktree branch, not on the main checkout', async () => {
    setup(() => repo);
    writeFileSync(path.join(linked, 'from-handler.txt'), 'h\n');
    const result = await call<{ ok: boolean }>(IPC.changesCommit, PROJECT, 'handler commit', linked);
    expect(result.ok).toBe(true);
    expect(git(linked, 'log', '-1', '--format=%s', 'feature/x').trim()).toBe('handler commit');
    expect(git(repo, 'log', '-1', '--format=%s', 'main').trim()).toBe('init');
  });

  it('compares the chosen worktree with the base branch its seh config names, and lists branches and commits (104)', async () => {
    setup(() => repo);
    git(repo, 'branch', 'release');
    // The config is committed on the worktree's branch only: the main checkout has none.
    writeFileSync(path.join(linked, 'harness.config.json'), JSON.stringify({ agents: { baseBranch: 'release' } }));
    git(linked, 'add', '-A');
    git(linked, 'commit', '-q', '-m', 'worktree work');
    writeFileSync(path.join(linked, 'loose.txt'), 'l\n');
    const all = { view: 'all', base: null, commit: null };
    const snapshot = await call<ChangesSnapshotDto>(IPC.changesStatus, PROJECT, linked, all);
    expect(snapshot.defaultBase).toBe('refs/heads/release');
    expect(snapshot.entries.map((e) => e.path)).toEqual(['harness.config.json', 'loose.txt', 'only-in-wt.txt']);
    const diff = await call<ChangeDiffDto>(IPC.changesDiff, PROJECT, 'only-in-wt.txt', null, false, linked, all);
    expect(diff).toMatchObject({ kind: 'text', added: 1 });
    const branches = await call<BranchListDto>(IPC.changesBranches, PROJECT, linked);
    expect(branches).toEqual({ branches: ['refs/heads/release', 'refs/heads/feature/x', 'refs/heads/main'], defaultBase: 'refs/heads/release' });
    expect((await call<BranchListDto>(IPC.changesBranches, PROJECT)).defaultBase).toBe('refs/heads/main');
    const commits = await call<CommitDto[]>(IPC.changesCommits, PROJECT, null, linked);
    expect(commits.map((c) => c.subject)).toEqual(['worktree work']);
    const one = await call<ChangesSnapshotDto>(IPC.changesStatus, PROJECT, linked, { view: 'commit', base: null, commit: commits[0] });
    expect(one.entries.map((e) => e.path)).toEqual(['harness.config.json', 'only-in-wt.txt']);
  });

  it('refuses a malformed comparison and a worktree that is not listed (104)', async () => {
    setup(() => repo);
    await expect(call(IPC.changesStatus, PROJECT, null, { view: 'everything', base: null })).rejects.toThrow('Invalid comparison');
    await expect(call(IPC.changesDiff, PROJECT, 'a.txt', null, false, null, 'main')).rejects.toThrow('Invalid comparison');
    await expect(call(IPC.changesBranches, PROJECT, unlisted)).rejects.toThrow('Worktree not available');
    await expect(call(IPC.changesCommits, PROJECT, null, unlisted)).rejects.toThrow('Worktree not available');
    await expect(call(IPC.changesCommits, PROJECT, '--output=x')).rejects.toThrow('not available');
  });

  it('with no directory, a worktree argument is refused and no argument keeps no-repo', async () => {
    setup(() => null);
    await expect(call(IPC.changesStatus, PROJECT, linked)).rejects.toThrow('Worktree not available');
    const plain = await call<{ state: string }>(IPC.changesStatus, PROJECT);
    expect(plain.state).toBe('no-repo');
  });
});

function symlinkTo(target: string): string {
  const link = path.join(base, 'sym-unlisted');
  symlinkSync(target, link);
  return link;
}
