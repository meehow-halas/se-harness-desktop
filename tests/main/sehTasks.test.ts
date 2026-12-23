import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerSehTasksIpc } from '../../src/main/seh/ipc';
import { locateSeh, readSehSnapshot } from '../../src/main/seh/sehProject';
import { SehWatches } from '../../src/main/seh/sehWatch';
import type { IpcHandleTarget } from '../../src/main/ipc';
import { IPC, type FilePreviewDto } from '../../src/shared/api';
import type { SehSnapshotDto, SehTaskDto } from '../../src/shared/sehTasks';
import { STATUSES, config, git, sehRepo, spec, tempDir, write } from '../fixtures/sehProject';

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
  if (snapshot.state !== 'ok') throw new Error('not a seh project');
  return snapshot;
}
async function task(key: string, from = root): Promise<SehTaskDto> {
  const found = (await read(from)).tasks.find((t) => t.key === key);
  if (!found) throw new Error(`no task ${key}`);
  return found;
}

describe('locating the config', () => {
  it('uses the config above a subdirectory, but not one above the git root or above a plain directory', async () => {
    expect((await locateSeh(path.join(root, 'frontend'))).root).toBe(root);
    write(dir, 'harness.config.json', config());
    const other = path.join(dir, 'other');
    fs.mkdirSync(path.join(other, 'sub'), { recursive: true });
    expect((await locateSeh(path.join(other, 'sub'))).root).toBeNull();
    git(dir, 'init', '-q', other);
    expect((await locateSeh(other)).root).toBeNull();
    expect(await readSehSnapshot(other)).toEqual({ state: 'none' });
  });
});

describe('the task list', () => {
  it('lists the whole project from a subdirectory, grouped by the configured strings, newest key first', async () => {
    const snapshot = await read(path.join(root, 'frontend'));
    expect(snapshot.groups).toEqual(Object.values(STATUSES));
    expect(snapshot.tasks.map((t) => t.key)).toEqual(['010-search', '002-login', '001-setup', '000-old']);
    expect(await task('010-search')).toMatchObject({ title: 'Search box', status: { kind: 'group', group: 1 }, archived: false });
    expect((await task('000-old')).archived).toBe(true);
    // Relative to the view's directory when under it, else absolute.
    expect((await task('002-login')).docs.prompt.path).toBe('docs/prompt/002-login.prompt.md');
    expect((await task('002-login', path.join(root, 'frontend'))).docs.prompt.path).toBe(path.join(root, 'docs/prompt/002-login.prompt.md'));
  });

  it('takes the status string from the local override', async () => {
    write(root, 'harness.config.local.json', JSON.stringify({ agents: { statuses: { todo: 'Kolejka' } } }));
    write(root, 'docs/features/020-x.feature.md', spec('X', 'Kolejka'));
    expect((await task('020-x')).status).toMatchObject({ kind: 'group', group: 0 });
    expect((await task('002-login')).status).toEqual({ kind: 'unknown', raw: 'Nowe' });
  });

  it('marks missing documents and keeps a task with only a prompt', async () => {
    write(root, 'docs/prompt/030-only.prompt.md', 'p');
    expect(await task('030-only')).toMatchObject({ title: null, status: { kind: 'none' }, docs: { spec: { state: 'missing' } } });
    expect((await task('010-search')).docs.prompt.state).toBe('missing');
    expect((await task('010-search')).docs.tests.state).toBe('missing');
    write(root, 'docs/tests/010-search.test.md', 't');
    expect((await task('010-search')).docs.tests.state).toBe('file');
  });

  it('reads a task with its own seh worktree from the worktree', async () => {
    const tree = path.join(root, '.git', 'seh-worktrees', '002-login');
    git(root, 'worktree', 'add', '-q', '-b', '002-login', tree);
    write(tree, 'docs/features/002-login.feature.md', spec('Login screen', 'W toku'));
    const found = await task('002-login');
    expect(found).toMatchObject({ worktree: { branch: '002-login' }, status: { kind: 'group', group: 1 } });
    expect(found.docs.prompt.absolutePath).toBe(path.join(tree, 'docs/prompt/002-login.prompt.md'));
    expect((await task('010-search')).worktree).toBeNull();
  });

  it('shows what a bound task keeps in the tracker, with a link', async () => {
    write(root, 'harness.config.json', config({ tracker: { kind: 'jira', url: 'https://acme.atlassian.net/', write: { spec: true, status: true } } }));
    write(root, 'docs/features/040-bound.feature.md', '---\ntitle: Bound\ntracker: ABC-7\n---\n');
    const found = await task('040-bound');
    expect(found.tracker).toMatchObject({ key: 'ABC-7', name: 'Jira', url: 'https://acme.atlassian.net/browse/ABC-7' });
    expect(found.status).toEqual({ kind: 'tracker', reading: false });
    expect(found.docs.spec.state).toBe('tracker');
    expect(found.docs.prompt.state).toBe('missing');
  });

  it('gives a flat list with the reason when the config cannot be read', async () => {
    write(root, 'harness.config.json', '{ nope');
    const snapshot = await read();
    expect(snapshot.configError).toBe('harness.config.json is not valid JSON.');
    expect(snapshot.groups).toEqual([]);
    expect(snapshot.tasks).toHaveLength(4);
  });

  it.skipIf(process.getuid?.() === 0)('keeps the other tasks when one folder or one spec cannot be read', async () => {
    write(root, 'docs/prompt/002-login.prompt.md', 'p');
    fs.chmodSync(path.join(root, 'docs/prompt'), 0o000);
    fs.chmodSync(path.join(root, 'docs/features/010-search.feature.md'), 0o000);
    try {
      const snapshot = await read();
      expect(snapshot.unreadable).toBe(false);
      expect(snapshot.folderErrors.map((e) => e.path)).toEqual([path.join(root, 'docs/prompt')]);
      expect(snapshot.tasks.find((t) => t.key === '010-search')).toMatchObject({ title: null, status: { kind: 'unreadable' } });
    } finally {
      fs.chmodSync(path.join(root, 'docs/prompt'), 0o755);
      fs.chmodSync(path.join(root, 'docs/features/010-search.feature.md'), 0o644);
    }
  });

  it('leaves the repository unchanged', async () => {
    await read();
    expect(execFileSync('git', ['-C', root, 'status', '--porcelain'], { encoding: 'utf8' })).toBe('');
  });
});

describe('reading a document', () => {
  function readDoc(file: string): Promise<FilePreviewDto> {
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
    const ipc: IpcHandleTarget = { handle: (channel, listener) => void handlers.set(channel, listener) };
    registerSehTasksIpc(ipc, { rootFor: () => path.join(root, 'frontend'), sessionsOf: () => [], workspacesOf: () => [], send: () => undefined });
    return Promise.resolve(handlers.get(IPC.sehTasksReadDoc)?.(undefined, { kind: 'session', id: 's1' }, file) as Promise<FilePreviewDto>);
  }

  it('reads a task document above the view directory and nothing else', async () => {
    await expect(readDoc(path.join(root, 'docs/prompt/002-login.prompt.md'))).resolves.toMatchObject({ kind: 'text' });
    await expect(readDoc(path.join(root, 'harness.config.json'))).rejects.toThrow('Not a task document');
    write(dir, 'docs/prompt/x.prompt.md', 'secret');
    await expect(readDoc(path.join(dir, 'docs/prompt/x.prompt.md'))).rejects.toThrow('Not a task document');
    fs.symlinkSync(path.join(dir, 'docs/prompt/x.prompt.md'), path.join(root, 'docs/prompt/link.prompt.md'));
    await expect(readDoc(path.join(root, 'docs/prompt/link.prompt.md'))).rejects.toThrow();
  });
});

// macOS arms the watch after fs.watch() returns, so under load an early write is lost: write until one arrives.
async function writeUntil(change: (n: number) => void, done: () => boolean): Promise<void> {
  const deadline = Date.now() + 8_000;
  let writes = 0;
  let nextWrite = 0;
  while (!done() && Date.now() < deadline) {
    if (Date.now() >= nextWrite) {
      change(writes++);
      nextWrite = Date.now() + 500;
    }
    await new Promise((r) => setTimeout(r, 20));
  }
  expect(done()).toBe(true);
}

describe('watching', () => {
  it('reports a changed status and a config created later, and stays quiet for unrelated files', async () => {
    const changed = vi.fn();
    watches = new SehWatches(changed);
    await watches.watch('k', root);
    write(root, 'unrelated.txt', 'x');
    await new Promise((r) => setTimeout(r, 600));
    expect(changed).not.toHaveBeenCalled();
    await writeUntil(
      (n) => write(root, 'docs/features/002-login.feature.md', spec(`Login screen ${n}`, 'W toku')),
      () => changed.mock.calls.length > 0,
    );
    expect(changed).toHaveBeenCalledWith('k');

    watches.unwatch('k');
    changed.mockClear();
    const plain = path.join(dir, 'plain');
    fs.mkdirSync(plain);
    await watches.watch('k', plain);
    await writeUntil(
      (n) => write(plain, 'harness.config.json', `${config()}${' '.repeat(n)}`),
      () => changed.mock.calls.length > 0,
    );
    expect(changed).toHaveBeenCalledWith('k');
  }, 20_000);
});

describe('what the task actions need (100)', () => {
  it('lists the unmet dependencies: readable and not done, by basename or tracker key', async () => {
    write(root, 'harness.config.json', config({ tracker: { kind: 'jira', url: 'https://acme.example', write: { status: true } } }));
    write(root, 'docs/features/011-bound.feature.md', spec('Bound', 'Nowe', 'tracker: ABC-1\n'));
    write(root, 'docs/features/012-remote.feature.md', '---\ntitle: Remote\ntracker: ABC-2\n---\n\nText\n');
    write(root, 'docs/features/013-odd.feature.md', spec('Odd', 'Parked'));
    write(root, 'docs/features/050-inline.feature.md', spec('Inline', 'Nowe', 'depends: [001-setup, 000-old, "010-search", ABC-1, 012-remote, 013-odd, 999-unknown] # why\nrelates: [002-login]\n'));
    write(root, 'docs/features/051-lines.feature.md', spec('Lines', 'Nowe', 'depends:\n  - 002-login\n  - 001-setup\nui: true\n'));
    write(root, 'docs/features/052-wrapped.feature.md', spec('Wrapped', 'Nowe', 'depends: [\n  002-login,\n  001-setup\n]\n'));
    expect((await task('050-inline')).unmetDepends).toEqual(['010-search', 'ABC-1', '013-odd']);
    expect((await task('051-lines')).unmetDepends).toEqual(['002-login']);
    expect((await task('052-wrapped')).unmetDepends).toEqual(['002-login']);
    expect((await task('002-login')).unmetDepends).toEqual([]);
  });

  it('needs a design only with ui, an enabled Designer and no UX/UI section', async () => {
    write(root, 'docs/features/060-ui.feature.md', spec('Ui', 'Nowe', 'ui: true\n'));
    write(root, 'docs/features/061-designed.feature.md', `${spec('Designed', 'Nowe', 'ui: true\n')}\n## UX/UI decisions\n\n- One.\n`);
    write(root, 'docs/features/062-plain.feature.md', spec('Plain', 'Nowe', 'ui: false\n'));
    expect((await task('060-ui')).needsDesign).toBe(false);
    write(root, 'harness.config.json', config({ designer: { enabled: true } }));
    expect((await Promise.all(['060-ui', '061-designed', '062-plain'].map((k) => task(k)))).map((t) => t.needsDesign)).toEqual([true, false, false]);
  });

  it('gives the root and the configured skill prefix, and titles without YAML quotes', async () => {
    write(root, 'harness.config.json', JSON.stringify({ seh: { generatedPrefix: 'x-' }, agents: { statuses: STATUSES } }));
    expect(await read(path.join(root, 'frontend'))).toMatchObject({ root, prefix: 'x-' });
    write(root, 'docs/features/070-q.feature.md', spec("'It''s: done' # note", 'Nowe'));
    write(root, 'docs/features/071-q.feature.md', spec('"Say \\"hi\\""', 'Nowe'));
    expect([(await task('070-q')).title, (await task('071-q')).title]).toEqual(["It's: done", 'Say "hi"']);
  });

  it('offers the workspaces of the same seh project only, subdirectories included', async () => {
    const other = path.join(dir, 'other');
    write(other, 'harness.config.json', config());
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
    const listed = [{ taskKey: '002-login', id: 's1', name: 'Run', workspaceId: 'w1', workspaceName: 'Backend', projectId: 'p1' }];
    registerSehTasksIpc({ handle: (channel, listener) => void handlers.set(channel, listener) }, {
      rootFor: () => root,
      sessionsOf: (of) => (of === root ? listed : []),
      workspacesOf: () => [
        { id: 'w1', name: 'Same', directory: root },
        { id: 'w2', name: 'Sub', directory: path.join(root, 'frontend') },
        { id: 'w3', name: 'Other', directory: other },
        { id: 'w4', name: 'None', directory: null },
      ],
      send: () => undefined,
    });
    expect(await handlers.get(IPC.sehTasksContext)?.({}, { kind: 'project', id: 'p1' })).toEqual({
      sessions: listed,
      workspaces: [{ id: 'w1', name: 'Same' }, { id: 'w2', name: 'Sub' }],
    });
  });
});
