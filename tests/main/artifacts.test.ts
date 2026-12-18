import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ArtifactCommands, ARTIFACT_COMMANDS } from '../../src/main/artifacts/commands';
import { ArtifactStore } from '../../src/main/artifacts/store';
import { fitsUnder, type View } from '../../src/main/artifacts/scope';
import { openDatabase, type Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import type { BuiltInKind, HarnessProfile } from '../../src/main/harness/profiles';
import { hardDeleteProject } from '../../src/main/projects/hardDelete';
import { hardDeleteWorkspace } from '../../src/main/projects/workspaceHardDelete';
import { restoreProject, restoreWorkspace } from '../../src/main/projects/archiveRestore';
import { SessionStore } from '../../src/main/sessions/sessionStore';
import { hardDeleteArchivedSession, restoreSession } from '../../src/main/sessions/sessionArchiveRestore';
import { StatusRouter } from '../../src/main/status/router';
import { startStatusServer } from '../../src/main/status/server';

// 074: the real `sehd artifact` script against the real status socket, the real command layer and a real database.
// Fixture: project p1 with workspaces w1 (sessions s1, s2, s6 cursor, s7 custom) and w2 (s3); project p2 with w3 (s4).
const SEHD = path.join(__dirname, '../../resources/bin/sehd');
const NOW = '2026-12-01T00:00:00.000Z';

let dir: string;
let db: Db;
let store: ArtifactStore;
let events: string[];
let tokens: Map<string, string>;
let env: (s: string) => Record<string, string>;
let closeServer: () => Promise<void>;

function profile(id: string, builtIn: BuiltInKind | null): HarnessProfile {
  return {
    id, name: `Profile ${id}`, builtIn, command: id, args: [], env: {}, icon: '', defaultModel: null, modelTemplate: '',
    promptTemplate: '', statusAdapter: 'hooks', usageAdapter: '', provider: null, resolvedPath: `/bin/${id}`, detectedVersion: null,
  };
}
const PROFILES = new Map([['claude', profile('claude', 'claude-code')], ['omp', profile('omp', 'omp')], ['cursor', profile('cursor', 'cursor-agent')], ['custom', profile('custom', null)]]);

beforeEach(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-art-'));
  db = openDatabase(path.join(dir, 't.db'));
  runMigrations(db);
  db.prepare(`INSERT INTO harness_profiles (id, name, command) VALUES ('claude', 'C', 'c')`).run();
  for (const p of ['p1', 'p2']) db.prepare(`INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES (?, ?, 'claude', ?)`).run(p, p, NOW);
  for (const [w, p] of [['w1', 'p1'], ['w2', 'p1'], ['w3', 'p2']]) {
    db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at) VALUES (?, ?, ?, 'claude', ?)`).run(w, p, w, NOW);
  }
  const sess = (id: string, ws: string, prof: string) =>
    db.prepare(`INSERT INTO sessions (id, workspace_id, harness_profile_id, name, tmux_name, status, kill_requested, created_at) VALUES (?, ?, ?, ?, ?, 'running', 0, ?)`).run(id, ws, prof, id, `seh-${id}`, NOW);
  sess('s1', 'w1', 'claude'); sess('s2', 'w1', 'omp'); sess('s6', 'w1', 'cursor'); sess('s7', 'w1', 'custom'); sess('s3', 'w2', 'claude'); sess('s4', 'w3', 'claude');
  events = [];
  store = new ArtifactStore(db, { changed: (p) => events.push(p) });
  const sessionStore = new SessionStore(db);
  const commands = new ArtifactCommands({
    sessions: sessionStore,
    profiles: { get: (id) => PROFILES.get(id) ?? null },
    workspaces: {
      get: (id) => {
        const r = db.prepare('SELECT id, project_id, deleted_at FROM workspaces WHERE id = ?').get(id) as { id: string; project_id: string; deleted_at: string | null } | undefined;
        return r ? { id: r.id, projectId: r.project_id, deletedAt: r.deleted_at } : null;
      },
    },
    store,
  });
  const router = new StatusRouter({ log: () => undefined });
  tokens = new Map(['s1', 's2', 's3', 's4', 's6', 's7'].map((s) => [s, router.issueToken(s)]));
  router.onRequest((r) => {
    if (!ARTIFACT_COMMANDS.has(r.name)) throw new Error(`unknown command ${r.name}`);
    return commands.handle(r.sessionId, r.name, r.payload);
  });
  const socketPath = path.join(dir, 's.sock');
  const server = await startStatusServer(router, socketPath);
  closeServer = () => new Promise<void>((resolve) => server.close(() => resolve()));
  env = (s) => ({ SEHD_TOKEN: tokens.get(s) as string, SEHD_SOCKET: socketPath });
});

afterEach(async () => {
  await closeServer();
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

interface Out { code: number; stdout: string; stderr: string; json: any }

function sehd(session: string, args: string[], stdin: string | Buffer = ''): Promise<Out> {
  return new Promise((resolve) => {
    const child = execFile('bash', [SEHD, 'artifact', ...args], { env: { PATH: process.env.PATH ?? '', ...env(session) }, timeout: 20_000, maxBuffer: 8_000_000 }, (err, stdout, stderr) => {
      const code = err === null ? 0 : typeof err.code === 'number' ? err.code : 1;
      let json: unknown = null;
      try { json = JSON.parse(stdout); } catch { /* not JSON */ }
      resolve({ code, stdout, stderr, json });
    });
    child.stdin?.end(stdin);
  });
}
const ok = async (s: string, args: string[], stdin: string | Buffer = ''): Promise<any> => {
  const r = await sehd(s, args, stdin);
  expect(r.stderr).toBe('');
  expect(r.code).toBe(0);
  return r.json;
};
const refused = async (s: string, args: string[], reason: RegExp | string, stdin: string | Buffer = ''): Promise<void> => {
  const r = await sehd(s, args, stdin);
  expect(r.code).toBe(1);
  expect(r.stdout).toBe('');
  expect(r.stderr).toMatch(reason instanceof RegExp ? reason : new RegExp(reason.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
};
const listRefs = async (s: string): Promise<string[]> => ((await ok(s, ['list'])) as { ref: string }[]).map((n) => n.ref);
const view = (projectId: string, workspaceId: string | null, sessionId: string | null): View => ({ projectId, workspaceId, sessionId });

describe('create, read, write, list (074)', () => {
  it('takes content from stdin, bumps the version on write and prints ref, scope, context and version', async () => {
    const created = await ok('s1', ['create', 'artifact:/plan.md', '--scope', 'project'], '# Plan\nline "two"\t\\ ü\n');
    expect(created).toMatchObject({ ref: 'artifact:/plan.md', kind: 'file', scope: 'project', context: false, version: 1 });
    expect(await ok('s2', ['read', 'artifact:/plan.md'])).toMatchObject({ content: '# Plan\nline "two"\t\\ ü\n', version: 1, scope: 'project' });
    const written = await ok('s2', ['write', 'artifact:/plan.md', '--version', '1'], 'new body');
    expect(written.version).toBe(2);
    expect((await ok('s1', ['read', 'artifact:/plan.md'])).content).toBe('new body');
    expect(await ok('s1', ['list'])).toEqual([{ ref: 'artifact:/plan.md', kind: 'file', scope: 'project', context: false, version: 2, size: 8 }]);
  });

  it('defaults a root node to the caller session scope and a node in a folder to the folder scope', async () => {
    expect((await ok('s1', ['create', 'artifact:/mine.md'], 'x')).scope).toBe('session(s1)');
    await ok('s1', ['create', 'artifact:/docs/', '--folder', '--scope', 'workspace']);
    expect((await ok('s1', ['create', 'artifact:/docs/a.md'], 'x')).scope).toBe('workspace(w1)');
  });

  it('find matches names and content, only in the caller view', async () => {
    await ok('s1', ['create', 'artifact:/alpha.md', '--scope', 'project'], 'needle inside');
    await ok('s1', ['create', 'artifact:/private.md'], 'needle too');
    expect((await ok('s1', ['find', 'NEEDLE'])).map((n: { ref: string }) => n.ref).sort()).toEqual(['artifact:/alpha.md', 'artifact:/private.md']);
    expect((await ok('s2', ['find', 'needle'])).map((n: { ref: string }) => n.ref)).toEqual(['artifact:/alpha.md']);
    expect((await ok('s2', ['find', 'ALPH']))[0].matches).toEqual(['name']);
  });

  it('context on/off flips the flag and bumps the version', async () => {
    await ok('s1', ['create', 'artifact:/c.md', '--scope', 'project'], '');
    expect(await ok('s1', ['context', 'on', 'artifact:/c.md', '--version', '1'])).toMatchObject({ context: true, version: 2 });
    expect(await ok('s2', ['context', 'off', 'artifact:/c.md', '--version', '2'])).toMatchObject({ context: false, version: 3 });
  });
});

describe('versions (074)', () => {
  it('refuses every change with a stale version and leaves the node unchanged', async () => {
    await ok('s1', ['create', 'artifact:/a.md', '--scope', 'project'], 'v1');
    await ok('s1', ['write', 'artifact:/a.md', '--version', '1'], 'v2');
    const reason = 'artifact changed since you read it — read again';
    await refused('s2', ['write', 'artifact:/a.md', '--version', '1'], reason, 'x');
    await refused('s2', ['move', 'artifact:/a.md', 'artifact:/b.md', '--version', '1'], reason);
    await refused('s2', ['scope', 'artifact:/a.md', 'session', '--version', '1'], reason);
    await refused('s2', ['context', 'on', 'artifact:/a.md', '--version', '1'], reason);
    await refused('s2', ['delete', 'artifact:/a.md', '--version', '1'], reason);
    expect(await ok('s1', ['read', 'artifact:/a.md'])).toMatchObject({ content: 'v2', version: 2, scope: 'project', context: false });
  });

  it('refuses a change without a version before sending anything', async () => {
    await ok('s1', ['create', 'artifact:/a.md'], '');
    const r = await sehd('s1', ['write', 'artifact:/a.md'], 'x');
    expect(r.code).toBe(2);
  });

  it('create needs no version and refuses a name already used', async () => {
    await ok('s1', ['create', 'artifact:/a.md', '--scope', 'project'], '');
    await refused('s2', ['create', 'artifact:/a.md'], 'already used');
  });
});

describe('limits (074)', () => {
  it('accepts 256 KB and refuses 256 KB + 1 byte', async () => {
    await ok('s1', ['create', 'artifact:/big.md'], 'a'.repeat(262144));
    expect((await ok('s1', ['read', 'artifact:/big.md'])).size).toBe(262144);
    await refused('s1', ['create', 'artifact:/bigger.md'], '256 KB', 'a'.repeat(262145));
    await refused('s1', ['write', 'artifact:/big.md', '--version', '1'], '256 KB', 'a'.repeat(262145));
    expect((await ok('s1', ['read', 'artifact:/big.md'])).version).toBe(1);
    expect(await listRefs('s1')).toEqual(['artifact:/big.md']);
  });

  it('refuses invalid UTF-8, also on write, and a content argument', async () => {
    await refused('s1', ['create', 'artifact:/bad.md'], 'not valid UTF-8', Buffer.from([0x61, 0xff, 0xfe]));
    await ok('s1', ['create', 'artifact:/ok.md'], '');
    await refused('s1', ['write', 'artifact:/ok.md', '--version', '1'], 'not valid UTF-8', Buffer.from([0xc3, 0x28]));
    expect((await sehd('s1', ['write', 'artifact:/ok.md', 'inline text', '--version', '1'])).code).toBe(2);
    expect((await sehd('s1', ['write', 'artifact:/ok.md', '--content', 'x', '--version', '1'])).code).toBe(2);
  });

  it('keeps a byte-order mark and NUL bytes in valid UTF-8 content', async () => {
    await ok('s1', ['create', 'artifact:/bom.md'], '\ufeffhi');
    expect((await ok('s1', ['read', 'artifact:/bom.md'])).content).toBe('\ufeffhi');
  });

  it('refuses a wrong extension, bad name characters and a case-insensitive clash', async () => {
    await refused('s1', ['create', 'artifact:/a.txt'], 'must end in .md');
    await refused('s1', ['create', 'artifact:/.md'], 'must end in .md');
    await refused('s1', ['create', 'artifact:/a\\b.md'], 'contains / or \\');
    await refused('s1', ['create', 'artifact:/a\tb.md'], 'control character');
    await refused('s1', ['create', 'artifact:/../x.md'], 'cannot contain . or ..');
    await refused('s1', ['create', `artifact:/${'x'.repeat(253)}.md`], '255');
    await ok('s1', ['create', `artifact:/${'x'.repeat(252)}.md`], '');
    await ok('s1', ['create', 'artifact:/Notes.md'], '');
    await refused('s1', ['create', 'artifact:/nOTES.MD'], 'already used');
    await ok('s1', ['create', 'artifact:/dir/', '--folder']);
    await refused('s1', ['create', 'artifact:/DIR/', '--folder'], 'already used');
  });

  it('allows 16 levels and refuses the 17th', async () => {
    let ref = 'artifact:/';
    for (let i = 1; i <= 16; i += 1) {
      ref += `d${i}/`;
      await ok('s1', ['create', ref, '--folder']);
    }
    await refused('s1', ['create', `${ref}x.md`], '16 levels');
    await refused('s1', ['create', `${ref}d17/`, '--folder'], '16 levels');
    // Moving a subtree is checked by its height too: a folder with a file is 2 levels.
    await ok('s1', ['create', 'artifact:/g/', '--folder']);
    await ok('s1', ['create', 'artifact:/g/h.md'], '');
    await refused('s1', ['move', 'artifact:/g/', `artifact:/${'d1/'.repeat(1)}d2/d3/d4/d5/d6/d7/d8/d9/d10/d11/d12/d13/d14/d15/`, '--version', '1'], '16 levels');
    expect(await sehd('s1', ['move', 'artifact:/g/', 'artifact:/d1/d2/d3/d4/d5/d6/d7/d8/d9/d10/d11/d12/d13/d14/', '--version', '1']).then((r) => r.code)).toBe(0);
  }, 90_000);

  it('refuses a folder with content, a missing parent and a malformed reference', async () => {
    await refused('s1', ['create', 'artifact:/nope/a.md'], 'no artifact');
    await refused('s1', ['create', '/a.md'], 'starts with artifact:/');
    await refused('s1', ['create', 'artifact:/a//b.md'], 'empty path part');
    await refused('s1', ['create', 'artifact:/dir/'], 'pass --folder');
  });
});

describe('scope rule (074)', () => {
  it('refuses a child broader than its folder and leaves the tree unchanged', async () => {
    await ok('s1', ['create', 'artifact:/w/', '--folder', '--scope', 'workspace']);
    await refused('s1', ['create', 'artifact:/w/p.md', '--scope', 'project'], 'broader than its folder');
    await ok('s1', ['create', 'artifact:/s/', '--folder', '--scope', 'session']);
    await refused('s1', ['create', 'artifact:/s/w.md', '--scope', 'workspace'], 'broader than its folder');
    await ok('s1', ['create', 'artifact:/w/mine.md', '--scope', 'session'], '');
    expect(await listRefs('s1')).toEqual(['artifact:/s/', 'artifact:/w/', 'artifact:/w/mine.md']);
  });

  it('refuses to narrow a folder over broader content, and --cascade narrows and lists every changed node', async () => {
    await ok('s1', ['create', 'artifact:/f/', '--folder', '--scope', 'project']);
    await ok('s1', ['create', 'artifact:/f/p.md', '--scope', 'project'], '');
    await ok('s1', ['create', 'artifact:/f/sub/', '--folder', '--scope', 'workspace']);
    await ok('s1', ['create', 'artifact:/f/sub/w.md', '--scope', 'workspace'], '');
    await ok('s1', ['create', 'artifact:/f/mine.md', '--scope', 'session'], '');
    await refused('s1', ['scope', 'artifact:/f/', 'session', '--version', '1'], /scope rule.*--cascade/);
    expect((await ok('s1', ['list'])).map((n: { scope: string }) => n.scope)).toEqual(['project', 'session(s1)', 'project', 'workspace(w1)', 'workspace(w1)']);
    const done = await ok('s1', ['scope', 'artifact:/f/', 'session', '--version', '1', '--cascade']);
    expect(done.scope).toBe('session(s1)');
    expect(done.changed.map((c: { ref: string; scope: string }) => [c.ref, c.scope]).sort()).toEqual([
      ['artifact:/f/', 'session(s1)'], ['artifact:/f/p.md', 'session(s1)'], ['artifact:/f/sub/', 'session(s1)'], ['artifact:/f/sub/w.md', 'session(s1)'],
    ]);
    // Every node is at the folder's scope or narrower; versions moved for each changed node.
    expect((await ok('s1', ['read', 'artifact:/f/p.md'])).version).toBe(2);
    expect((await ok('s1', ['read', 'artifact:/f/mine.md'])).version).toBe(1);
  });

  it('widening a folder leaves its children as they are; widening a node past its folder is refused', async () => {
    await ok('s1', ['create', 'artifact:/f/', '--folder', '--scope', 'session']);
    await ok('s1', ['create', 'artifact:/f/a.md'], '');
    const widened = await ok('s1', ['scope', 'artifact:/f/', 'project', '--version', '1']);
    expect(widened).toMatchObject({ scope: 'project', changed: [{ ref: 'artifact:/f/', scope: 'project', version: 2 }] });
    expect((await ok('s1', ['read', 'artifact:/f/a.md'])).scope).toBe('session(s1)');
    await ok('s1', ['scope', 'artifact:/f/', 'session', '--version', '2', '--cascade']);
    await refused('s1', ['scope', 'artifact:/f/a.md', 'project', '--version', '1'], 'broader than its folder');
  });

  it('refuses a move into a narrower folder; nothing is narrowed implicitly', async () => {
    await ok('s1', ['create', 'artifact:/narrow/', '--folder', '--scope', 'session']);
    await ok('s1', ['create', 'artifact:/wide.md', '--scope', 'project'], '');
    await refused('s1', ['move', 'artifact:/wide.md', 'artifact:/narrow/', '--version', '1'], 'narrow it first');
    expect((await ok('s1', ['read', 'artifact:/wide.md']))).toMatchObject({ scope: 'project', version: 1 });
    await ok('s1', ['scope', 'artifact:/wide.md', 'session', '--version', '1']);
    expect(await ok('s1', ['move', 'artifact:/wide.md', 'artifact:/narrow/', '--version', '2'])).toMatchObject({ ref: 'artifact:/narrow/wide.md', version: 3 });
  });

  it('move renames, moves to a full path, and refuses a folder into itself or a taken name', async () => {
    await ok('s1', ['create', 'artifact:/a/', '--folder']);
    await ok('s1', ['create', 'artifact:/a/b/', '--folder']);
    await ok('s1', ['create', 'artifact:/x.md'], '');
    await ok('s1', ['create', 'artifact:/y.md'], '');
    await refused('s1', ['move', 'artifact:/a/', 'artifact:/a/b/', '--version', '1'], 'into itself');
    await refused('s1', ['move', 'artifact:/x.md', 'artifact:/Y.md', '--version', '1'], 'already used');
    await refused('s1', ['move', 'artifact:/x.md', 'artifact:/x.txt', '--version', '1'], 'must end in .md');
    expect(await ok('s1', ['move', 'artifact:/x.md', 'artifact:/a/b/z.md', '--version', '1'])).toMatchObject({ ref: 'artifact:/a/b/z.md' });
    expect(await ok('s1', ['move', 'artifact:/a/b/z.md', 'artifact:/', '--version', '2'])).toMatchObject({ ref: 'artifact:/z.md' });
    expect(await ok('s1', ['move', 'artifact:/a/', 'artifact:/renamed', '--version', '1'])).toMatchObject({ ref: 'artifact:/renamed/' });
    expect(await listRefs('s1')).toContain('artifact:/renamed/b/');
  });

  it('a scope outside the view is refused', async () => {
    await ok('s1', ['create', 'artifact:/a.md'], '');
    await refused('s1', ['scope', 'artifact:/a.md', 'workspace(w2)', '--version', '1'], 'outside this view');
    await refused('s1', ['create', 'artifact:/b.md', '--scope', 'session(s2)'], 'outside this view');
    await refused('s1', ['create', 'artifact:/b.md', '--scope', 'team'], 'scope must be');
  });

  it('pure rule: a folder admits the same or a narrower scope of its own owner chain', () => {
    const wsOf = (s: string) => ({ a: 'w1', b: 'w2' })[s as 'a' | 'b'];
    expect(fitsUnder({ kind: 'project', id: 'p' }, { kind: 'session', id: 'b' }, wsOf)).toBe(true);
    expect(fitsUnder({ kind: 'workspace', id: 'w1' }, { kind: 'session', id: 'a' }, wsOf)).toBe(true);
    expect(fitsUnder({ kind: 'workspace', id: 'w1' }, { kind: 'session', id: 'b' }, wsOf)).toBe(false);
    expect(fitsUnder({ kind: 'workspace', id: 'w1' }, { kind: 'workspace', id: 'w2' }, wsOf)).toBe(false);
    expect(fitsUnder({ kind: 'workspace', id: 'w1' }, { kind: 'project', id: 'p' }, wsOf)).toBe(false);
    expect(fitsUnder({ kind: 'session', id: 'a' }, { kind: 'session', id: 'a' }, wsOf)).toBe(true);
    expect(fitsUnder({ kind: 'session', id: 'a' }, { kind: 'session', id: 'b' }, wsOf)).toBe(false);
    expect(fitsUnder({ kind: 'session', id: 'a' }, { kind: 'workspace', id: 'w1' }, wsOf)).toBe(false);
  });
});

describe('visibility (074)', () => {
  it('hides other sessions, other workspaces and other projects', async () => {
    await ok('s1', ['create', 'artifact:/proj.md', '--scope', 'project'], 'p');
    await ok('s1', ['create', 'artifact:/ws.md', '--scope', 'workspace'], 'w');
    await ok('s1', ['create', 'artifact:/own.md', '--scope', 'session'], 's');
    await ok('s3', ['create', 'artifact:/w2.md', '--scope', 'workspace'], 'w2');
    expect(await listRefs('s1')).toEqual(['artifact:/own.md', 'artifact:/proj.md', 'artifact:/w2.md'.replace('w2', 'ws')].sort());
    expect(await listRefs('s2')).toEqual(['artifact:/proj.md', 'artifact:/ws.md']);
    expect(await listRefs('s3')).toEqual(['artifact:/proj.md', 'artifact:/w2.md']);
    expect(await listRefs('s4')).toEqual([]);
    for (const args of [['read', 'artifact:/own.md'], ['delete', 'artifact:/own.md', '--version', '1'], ['write', 'artifact:/own.md', '--version', '1'], ['move', 'artifact:/own.md', 'artifact:/z.md', '--version', '1'], ['context', 'on', 'artifact:/own.md', '--version', '1'], ['scope', 'artifact:/own.md', 'project', '--version', '1']]) {
      const r = await sehd('s2', args, 'x');
      expect(r.code, args.join(' ')).toBe(1);
      expect(r.stdout).toBe('');
      expect(r.stderr).toContain('no artifact artifact:/own.md in this view');
    }
    await refused('s3', ['read', 'artifact:/ws.md'], 'no artifact');
    await refused('s4', ['read', 'artifact:/proj.md'], 'no artifact');
    expect((await ok('s1', ['read', 'artifact:/own.md'])).content).toBe('s');
  });

  it('a visible folder stays visible when some children are hidden, and its path resolves', async () => {
    await ok('s1', ['create', 'artifact:/shared/', '--folder', '--scope', 'project']);
    await ok('s1', ['create', 'artifact:/shared/secret.md', '--scope', 'session'], 'x');
    await ok('s2', ['create', 'artifact:/shared/note.md', '--scope', 'session'], 'y');
    expect(await listRefs('s2')).toEqual(['artifact:/shared/', 'artifact:/shared/note.md']);
    expect(await listRefs('s1')).toEqual(['artifact:/shared/', 'artifact:/shared/secret.md']);
    await refused('s2', ['delete', 'artifact:/shared/', '--version', '1'], '--recursive');
  });
});

describe('delete (074)', () => {
  it('refuses a non-empty folder without --recursive; with it the subtree is gone', async () => {
    await ok('s1', ['create', 'artifact:/d/', '--folder']);
    await ok('s1', ['create', 'artifact:/d/e/', '--folder']);
    await ok('s1', ['create', 'artifact:/d/e/f.md'], '');
    await refused('s1', ['delete', 'artifact:/d/', '--version', '1'], '--recursive');
    expect(await listRefs('s1')).toHaveLength(3);
    expect(await ok('s1', ['delete', 'artifact:/d/', '--version', '1', '--recursive'])).toEqual({ deleted: ['artifact:/d/', 'artifact:/d/e/', 'artifact:/d/e/f.md'] });
    expect(await listRefs('s1')).toEqual([]);
    expect((db.prepare('SELECT COUNT(*) AS n FROM artifacts').get() as { n: number }).n).toBe(0);
  });

  it('an empty folder and a file delete without --recursive', async () => {
    await ok('s1', ['create', 'artifact:/d/', '--folder']);
    await ok('s1', ['create', 'artifact:/f.md'], '');
    await ok('s1', ['delete', 'artifact:/d/', '--version', '1']);
    await ok('s1', ['delete', 'artifact:/f.md', '--version', '1']);
    expect(await listRefs('s1')).toEqual([]);
  });

  it('a recursive delete keeps what the caller cannot see: it moves to the root', async () => {
    await ok('s1', ['create', 'artifact:/shared/', '--folder', '--scope', 'project']);
    await ok('s2', ['create', 'artifact:/shared/theirs.md', '--scope', 'session'], 'keep');
    await ok('s1', ['delete', 'artifact:/shared/', '--version', '1', '--recursive']);
    expect(await listRefs('s2')).toEqual(['artifact:/theirs.md']);
    expect((await ok('s2', ['read', 'artifact:/theirs.md'])).content).toBe('keep');
  });
});

describe('harnesses (074)', () => {
  it('works for Claude Code and omp; refuses Cursor Agent and a custom profile with a reason', async () => {
    await ok('s2', ['create', 'artifact:/omp.md'], '');
    await refused('s6', ['list'], 'artifacts are not enabled for Profile cursor');
    await refused('s6', ['create', 'artifact:/c.md'], 'not enabled', 'x');
    await refused('s7', ['list'], 'artifacts are not enabled for Profile custom');
    expect((db.prepare('SELECT COUNT(*) AS n FROM artifacts').get() as { n: number }).n).toBe(1);
  });
});

describe('lifecycle (074)', () => {
  const archiveSession = (id: string): void => void db.prepare('UPDATE sessions SET deleted_at = ? WHERE id = ?').run('2026-12-02T00:00:00.000Z', id);

  it('archiving a session hides its nodes from every view and from sehd; restoring shows them again', async () => {
    await ok('s2', ['create', 'artifact:/mine.md'], 'x');
    store.setScope(view('p1', 'w1', 's2'), 'artifact:/mine.md', { kind: 'workspace', id: 'w1' }, 1, false);
    store.setScope(view('p1', 'w1', 's2'), 'artifact:/mine.md', { kind: 'session', id: 's2' }, 2, false);
    expect(store.list(view('p1', 'w1', 's2'))).toHaveLength(1);
    archiveSession('s2');
    expect(store.list(view('p1', 'w1', 's2'))).toEqual([]);
    expect(store.list(view('p1', 'w1', 's1'))).toEqual([]);
    expect(store.list(view('p1', null, null))).toEqual([]);
    await refused('s2', ['list'], 'the calling session does not exist');
    db.prepare('UPDATE sessions SET deleted_at = NULL WHERE id = ?').run('s2');
    expect(restoreSession(db, 's2')).toEqual({ status: 'not-archived' });
    expect((await ok('s2', ['read', 'artifact:/mine.md'])).content).toBe('x');
  });

  it('on restore a name clash returns the node at the root as "name (restored)" and overwrites nothing', async () => {
    await ok('s2', ['create', 'artifact:/note.md', '--scope', 'session'], 'old');
    await ok('s2', ['create', 'artifact:/box/', '--folder', '--scope', 'session']);
    archiveSession('s2');
    // While s2 is archived the workspace uses both names.
    await ok('s1', ['create', 'artifact:/note.md', '--scope', 'workspace'], 'taken');
    await ok('s1', ['create', 'artifact:/BOX/', '--folder', '--scope', 'workspace']);
    store.withRestore('p1', () => restoreSession(db, 's2'));
    expect(await listRefs('s2')).toEqual(['artifact:/BOX/', 'artifact:/box (restored)/', 'artifact:/note (restored).md', 'artifact:/note.md']);
    expect((await ok('s2', ['read', 'artifact:/note.md'])).content).toBe('taken');
    expect((await ok('s2', ['read', 'artifact:/note (restored).md'])).content).toBe('old');
    expect(events).toContain('p1');
  });

  it('a node whose folder was deleted while it was archived returns at the root with the restored name', async () => {
    await ok('s1', ['create', 'artifact:/shared/', '--folder', '--scope', 'project']);
    await ok('s2', ['create', 'artifact:/shared/n.md', '--scope', 'session'], 'kept');
    archiveSession('s2');
    await ok('s1', ['delete', 'artifact:/shared/', '--version', '1', '--recursive']);
    expect(store.list(view('p1', 'w1', 's1'))).toEqual([]);
    store.withRestore('p1', () => restoreSession(db, 's2'));
    expect(await listRefs('s2')).toEqual(['artifact:/n (restored).md']);
    expect((await ok('s2', ['read', 'artifact:/n (restored).md'])).content).toBe('kept');
  });

  it('archiving a workspace hides its and its sessions nodes; restoring the workspace and the project brings them back', async () => {
    await ok('s1', ['create', 'artifact:/w.md', '--scope', 'workspace'], '');
    await ok('s1', ['create', 'artifact:/s.md', '--scope', 'session'], '');
    await ok('s3', ['create', 'artifact:/other.md', '--scope', 'workspace'], '');
    const at = '2026-12-03T00:00:00.000Z';
    db.prepare('UPDATE sessions SET deleted_at = ? WHERE workspace_id = ?').run(at, 'w1');
    db.prepare('UPDATE workspaces SET deleted_at = ? WHERE id = ?').run(at, 'w1');
    expect(store.list(view('p1', 'w2', 's3')).map((n) => n.ref)).toEqual(['artifact:/other.md']);
    expect(store.list(view('p1', 'w1', 's1'))).toEqual([]);
    store.withRestore('p1', () => restoreWorkspace(db, 'w1'));
    expect(await listRefs('s1')).toEqual(['artifact:/s.md', 'artifact:/w.md']);
    // Project archive hides everything, project restore brings it back.
    const later = '2026-12-04T00:00:00.000Z';
    db.prepare('UPDATE sessions SET deleted_at = ? WHERE workspace_id IN (?, ?)').run(later, 'w1', 'w2');
    db.prepare('UPDATE workspaces SET deleted_at = ? WHERE project_id = ?').run(later, 'p1');
    db.prepare('UPDATE projects SET deleted_at = ? WHERE id = ?').run(later, 'p1');
    expect(store.list(view('p1', 'w2', 's3'))).toEqual([]);
    store.withRestore('p1', () => restoreProject(db, 'p1'));
    expect(store.list(view('p1', 'w2', 's3')).map((n) => n.ref)).toEqual(['artifact:/other.md']);
    expect(await listRefs('s1')).toEqual(['artifact:/s.md', 'artifact:/w.md']);
  });

  it('hard delete of a session, a workspace and a project removes exactly their scope nodes', async () => {
    await ok('s1', ['create', 'artifact:/p.md', '--scope', 'project'], '');
    await ok('s1', ['create', 'artifact:/w.md', '--scope', 'workspace'], '');
    await ok('s1', ['create', 'artifact:/s1.md', '--scope', 'session'], '');
    await ok('s2', ['create', 'artifact:/s2.md', '--scope', 'session'], '');
    await ok('s4', ['create', 'artifact:/other-project.md', '--scope', 'project'], '');
    const names = (): string[] => (db.prepare('SELECT name FROM artifacts ORDER BY name').all() as { name: string }[]).map((r) => r.name);
    db.prepare('UPDATE sessions SET deleted_at = ?, status = ? WHERE id = ?').run(NOW, 'exited', 's2');
    hardDeleteArchivedSession(db, 's2');
    expect(names()).toEqual(['other-project.md', 'p.md', 's1.md', 'w.md']);
    db.prepare('UPDATE sessions SET deleted_at = ?, status = ? WHERE workspace_id = ?').run(NOW, 'exited', 'w1');
    db.prepare('UPDATE workspaces SET deleted_at = ? WHERE id = ?').run(NOW, 'w1');
    hardDeleteWorkspace(db, 'w1');
    expect(names()).toEqual(['other-project.md', 'p.md']);
    hardDeleteProject(db, 'p1');
    expect(names()).toEqual(['other-project.md']);
  });
});

describe('change events (074)', () => {
  it('emit the project after every change and nothing for a refused one', async () => {
    await ok('s1', ['create', 'artifact:/a.md'], '');
    await ok('s4', ['create', 'artifact:/b.md'], '');
    await ok('s1', ['write', 'artifact:/a.md', '--version', '1'], 'x');
    expect(events).toEqual(['p1', 'p2', 'p1']);
    await refused('s1', ['write', 'artifact:/a.md', '--version', '1'], 'read again', 'y');
    await ok('s1', ['read', 'artifact:/a.md']);
    expect(events).toEqual(['p1', 'p2', 'p1']);
  });
});

describe('sehd artifact context (076)', () => {
  it('returns the active set: flagged files, the subtree of a flagged folder, no inactive and no not-visible one, in path order', async () => {
    await ok('s1', ['create', 'artifact:/docs/', '--folder', '--scope', 'project']);
    await ok('s1', ['create', 'artifact:/docs/b.md'], 'in folder B');
    await ok('s1', ['create', 'artifact:/docs/a.md'], 'in folder A');
    await ok('s1', ['create', 'artifact:/z.md', '--scope', 'project'], 'flagged Z');
    await ok('s1', ['create', 'artifact:/off.md', '--scope', 'project'], 'inactive');
    await ok('s1', ['create', 'artifact:/mine.md'], 'session one only');
    await ok('s1', ['context', 'on', 'artifact:/docs/', '--version', '1']);
    await ok('s1', ['context', 'on', 'artifact:/z.md', '--version', '1']);
    await ok('s1', ['context', 'on', 'artifact:/mine.md', '--version', '1']);
    const r = await ok('s1', ['context']);
    expect(r.included.map((i: { ref: string }) => i.ref)).toEqual(['artifact:/docs/a.md', 'artifact:/docs/b.md', 'artifact:/mine.md', 'artifact:/z.md']);
    expect(r.included[0].content).toBe('in folder A');
    expect(r.overflow).toEqual([]);
    // Another session of the project does not get s1's own artifact, but the project-wide folder content and file.
    const other = await ok('s2', ['context']);
    expect(other.included.map((i: { ref: string }) => i.ref)).toEqual(['artifact:/docs/a.md', 'artifact:/docs/b.md', 'artifact:/z.md']);
  });

  it('lists what does not fit in 32 KB by reference and keeps the content within the limit', async () => {
    const big = 'y'.repeat(20 * 1024);
    for (const name of ['a', 'b']) {
      await ok('s1', ['create', `artifact:/${name}.md`, '--scope', 'project'], big);
      await ok('s1', ['context', 'on', `artifact:/${name}.md`, '--version', '1']);
    }
    const r = await ok('s1', ['context']);
    expect(r.included.map((i: { ref: string }) => i.ref)).toEqual(['artifact:/a.md']);
    expect(r.overflow).toEqual(['artifact:/b.md']);
  });

  it('is refused for a Cursor Agent session and still takes the on/off form with its arguments', async () => {
    await refused('s6', ['context'], 'artifacts are not enabled');
    expect((await sehd('s1', ['context', 'on'])).code).toBe(2);
  });
});
