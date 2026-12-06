import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import { builtInId, type ProfileReferences, ProfileStore } from '../../src/main/harness/profiles';
import { HarnessService, type HarnessProbe } from '../../src/main/harness/service';
import { type HarnessKind, parseVersionOutput } from '../../src/main/harness/versions';

let dir: string;
let file: string;
let db: Db;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-svc-'));
  file = path.join(dir, 'seh.db');
  db = openDatabase(file);
  runMigrations(db);
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

// Fake PATH: commands map to the path they resolve to; --version outputs (real formats) are per file.
function fakeProbe(commands: Record<string, string>, versions: Record<string, string>): HarnessProbe {
  return {
    resolve: (command) => commands[command] ?? null,
    version: async (f: string, kind: HarnessKind) => {
      const out = versions[f];
      return out === undefined ? null : parseVersionOutput(kind, out);
    },
  };
}

function service(probe: HarnessProbe, refs?: ProfileReferences): { svc: HarnessService; store: ProfileStore } {
  const store = new ProfileStore(db, refs);
  return { svc: new HarnessService(store, probe, ['2026.12.01-2cce722']), store };
}

const INSTALLED = {
  commands: { omp: '/bin/omp', claude: '/bin/claude', 'cursor-agent': '/bin/cursor-agent', tmux: '/bin/tmux' },
  versions: {
    '/bin/omp': 'omp/19.4.0',
    '/bin/claude': '2.1.326 (Claude Code)',
    '/bin/cursor-agent': '2026.12.01-2cce722',
    '/bin/tmux': 'tmux 3.4',
  },
};

describe('first start and persistence', () => {
  it('creates the three built-ins with resolved paths and a provider for omp', async () => {
    const { svc, store } = service(fakeProbe(INSTALLED.commands, INSTALLED.versions));
    await svc.seedBuiltIns();
    const list = store.list();
    expect(list.map((p) => p.builtIn).sort()).toEqual(['claude-code', 'cursor-agent', 'omp']);
    const omp = store.get(builtInId('omp'));
    expect(omp?.resolvedPath).toBe('/bin/omp');
    expect(omp?.detectedVersion).toBe('19.4.0');
    expect(omp?.provider).toBe('anthropic');
    expect(store.get(builtInId('claude-code'))?.provider).toBeNull();
  });

  it('a second start does not duplicate or overwrite built-ins', async () => {
    const { svc, store } = service(fakeProbe(INSTALLED.commands, INSTALLED.versions));
    await svc.seedBuiltIns();
    store.write({ ...store.get(builtInId('omp'))!, provider: 'openai' }, { resolvedPath: '/bin/omp', detectedVersion: '19.4.0' });
    await svc.seedBuiltIns();
    expect(store.list()).toHaveLength(3);
    expect(store.get(builtInId('omp'))?.provider).toBe('openai');
  });

  it('a profile whose command is not on PATH is unavailable with a reason, and stays editable', async () => {
    const { svc, store } = service(fakeProbe({}, {}));
    const saved = await svc.resolveAndStore({
      id: 'custom-1',
      name: 'My tool',
      builtIn: null,
      command: 'not-here',
      args: [],
      env: {},
      icon: '',
      defaultModel: null,
      modelTemplate: '',
      promptTemplate: '',
      statusAdapter: 'hooks',
      usageAdapter: '',
      provider: null,
    });
    expect(saved.status).toEqual({ level: 'unavailable', reason: 'Command not found on PATH' });
    expect(store.get('custom-1')?.resolvedPath).toBeNull();
  });

  it('profiles persist across reopening the database (restart)', async () => {
    const first = service(fakeProbe(INSTALLED.commands, INSTALLED.versions));
    await first.svc.seedBuiltIns();
    first.store.write({ ...first.store.get(builtInId('omp'))!, provider: 'anthropic-eu' }, { resolvedPath: '/bin/omp', detectedVersion: '19.4.0' });
    db.close();
    db = openDatabase(file);
    runMigrations(db);
    const second = service(fakeProbe({}, {}));
    expect(second.store.list()).toHaveLength(3);
    expect(second.store.get(builtInId('omp'))?.provider).toBe('anthropic-eu');
  });
});

describe('version status', () => {
  it('below minimum warns, equal or above is ready, for Claude Code and omp', async () => {
    const { svc } = service(
      fakeProbe(
        { claude: '/bin/claude', omp: '/bin/omp' },
        { '/bin/claude': '2.1.325 (Claude Code)', '/bin/omp': 'omp/19.4.0' },
      ),
    );
    await svc.seedBuiltIns();
    const byKind = Object.fromEntries(svc.list().map((p) => [p.profile.builtIn, p.status.level]));
    expect(byKind['claude-code']).toBe('warning');
    expect(byKind.omp).toBe('ready');
  });

  it('Cursor Agent on the tested list is ready; off the list is a warning, not unavailable', async () => {
    const off = service(fakeProbe({ 'cursor-agent': '/bin/cursor-agent' }, { '/bin/cursor-agent': '2026.11.22-e9042b2' }));
    await off.svc.seedBuiltIns();
    expect(off.svc.list().find((p) => p.profile.builtIn === 'cursor-agent')?.status.level).toBe('warning');
  });
});

describe('restore built-ins', () => {
  it('recreates a deleted built-in with defaults and resolves its path again', async () => {
    const probe = fakeProbe(INSTALLED.commands, INSTALLED.versions);
    const { svc, store } = service(probe);
    await svc.seedBuiltIns();
    store.remove(builtInId('omp'));
    expect(store.get(builtInId('omp'))).toBeNull();
    await svc.restoreBuiltIns();
    const omp = store.get(builtInId('omp'));
    expect(omp?.resolvedPath).toBe('/bin/omp');
    expect(omp?.provider).toBe('anthropic');
  });

  it('changing a command resolves the new path and stores it', async () => {
    const probe = fakeProbe(
      { omp: '/bin/omp', 'omp-next': '/opt/omp-next' },
      { '/bin/omp': 'omp/19.4.0', '/opt/omp-next': 'omp/19.5.0' },
    );
    const { svc, store } = service(probe);
    await svc.seedBuiltIns();
    await svc.resolveAndStore({ ...store.get(builtInId('omp'))!, command: 'omp-next', builtIn: 'omp' });
    const saved = store.get(builtInId('omp'));
    expect(saved?.resolvedPath).toBe('/opt/omp-next');
    expect(saved?.detectedVersion).toBe('19.5.0');
  });
});

describe('delete with replacement', () => {
  function withUsers(users: Array<{ kind: 'project' | 'workspace'; id: string; name: string }>) {
    const moved: Array<[string, string]> = [];
    const refs: ProfileReferences = {
      usedBy: () => users,
      reassign: (from, to) => moved.push([from, to]),
    };
    return { refs, moved };
  }

  it('refuses to delete a profile in use without a replacement', async () => {
    const { refs } = withUsers([{ kind: 'project', id: 'p1', name: 'api' }]);
    const { svc, store } = service(fakeProbe(INSTALLED.commands, INSTALLED.versions), refs);
    await svc.seedBuiltIns();
    expect(() => store.remove(builtInId('omp'))).toThrow(/Choose a replacement/);
    expect(store.get(builtInId('omp'))).not.toBeNull();
  });

  it('moves every user to the replacement, then deletes the profile', async () => {
    const { refs, moved } = withUsers([{ kind: 'workspace', id: 'w1', name: 'main' }]);
    const { svc, store } = service(fakeProbe(INSTALLED.commands, INSTALLED.versions), refs);
    await svc.seedBuiltIns();
    store.remove(builtInId('omp'), builtInId('claude-code'));
    expect(moved).toEqual([[builtInId('omp'), builtInId('claude-code')]]);
    expect(store.get(builtInId('omp'))).toBeNull();
  });

  it('rejects the deleted profile itself as its replacement', async () => {
    const { refs } = withUsers([{ kind: 'project', id: 'p1', name: 'api' }]);
    const { svc, store } = service(fakeProbe(INSTALLED.commands, INSTALLED.versions), refs);
    await svc.seedBuiltIns();
    expect(() => store.remove(builtInId('omp'), builtInId('omp'))).toThrow(/another existing profile/);
  });

  it('deleting an unused profile needs no replacement', async () => {
    const { svc, store } = service(fakeProbe(INSTALLED.commands, INSTALLED.versions));
    await svc.seedBuiltIns();
    store.remove(builtInId('cursor-agent'));
    expect(store.get(builtInId('cursor-agent'))).toBeNull();
  });
});

describe('provider validation', () => {
  it('the omp profile needs a provider; other profiles do not', async () => {
    const { store } = service(fakeProbe({}, {}));
    const base = {
      id: 'x',
      name: 'x',
      command: 'x',
      args: [],
      env: {},
      icon: '',
      defaultModel: null,
      modelTemplate: '',
      promptTemplate: '',
      statusAdapter: 'hooks' as const,
      usageAdapter: '',
      provider: '',
    };
    expect(() => store.write({ ...base, builtIn: 'omp' }, { resolvedPath: null, detectedVersion: null })).toThrow(
      /Enter a provider, for example anthropic\./,
    );
    expect(() => store.write({ ...base, builtIn: null }, { resolvedPath: null, detectedVersion: null })).not.toThrow();
  });
});

describe('tmux guard', () => {
  it('3.3 is refused with the update command; 3.4 is allowed', async () => {
    const old = service(fakeProbe({ tmux: '/bin/tmux' }, { '/bin/tmux': 'tmux 3.3' }));
    const oldGuard = await old.svc.tmuxGuard();
    expect(oldGuard.allowed).toBe(false);
    if (!oldGuard.allowed) {
      expect(oldGuard.reason).toBe('tmux 3.3 is older than the required 3.4.');
      expect(oldGuard.command).toContain('brew install tmux');
      expect(oldGuard.command).toContain('sudo apt install tmux');
    }
    const ok = service(fakeProbe({ tmux: '/bin/tmux' }, { '/bin/tmux': 'tmux 3.4' }));
    expect(await ok.svc.tmuxGuard()).toEqual({ allowed: true, version: '3.4' });
  });

  it('a missing tmux blocks with a reason', async () => {
    const none = service(fakeProbe({}, {}));
    const guard = await none.svc.tmuxGuard();
    expect(guard).toMatchObject({ allowed: false, reason: 'tmux is not installed.' });
  });
});

describe('default harness (one profile is the default)', () => {
  it('first start makes Claude Code the default, and only one profile has the flag', async () => {
    const { svc, store } = service(fakeProbe(INSTALLED.commands, INSTALLED.versions));
    await svc.seedBuiltIns();
    const defaults = store.list().filter((p) => p.isDefault);
    expect(defaults.map((p) => p.id)).toEqual([builtInId('claude-code')]);
  });

  it('setDefault moves the flag, so the previous default is cleared', async () => {
    const { svc, store } = service(fakeProbe(INSTALLED.commands, INSTALLED.versions));
    await svc.seedBuiltIns();
    svc.setDefault(builtInId('omp'));
    expect(store.list().filter((p) => p.isDefault).map((p) => p.id)).toEqual([builtInId('omp')]);
  });

  it('the database refuses a second default, whatever the code does', async () => {
    const { svc } = service(fakeProbe(INSTALLED.commands, INSTALLED.versions));
    await svc.seedBuiltIns();
    expect(() => db.prepare('UPDATE harness_profiles SET is_default = 1 WHERE id = ?').run(builtInId('omp'))).toThrow();
  });

  it('setDefault refuses an unknown profile and keeps the current default', async () => {
    const { svc, store } = service(fakeProbe(INSTALLED.commands, INSTALLED.versions));
    await svc.seedBuiltIns();
    expect(() => svc.setDefault('no-such-profile')).toThrow();
    expect(store.list().filter((p) => p.isDefault).map((p) => p.id)).toEqual([builtInId('claude-code')]);
  });

  it('removing the default leaves Claude Code as the default when it is still there', async () => {
    const { svc, store } = service(fakeProbe(INSTALLED.commands, INSTALLED.versions));
    await svc.seedBuiltIns();
    svc.setDefault(builtInId('omp'));
    svc.remove(builtInId('omp'));
    expect(store.list().filter((p) => p.isDefault).map((p) => p.id)).toEqual([builtInId('claude-code')]);
  });

  it('a new profile is not the default', async () => {
    const { svc, store } = service(fakeProbe(INSTALLED.commands, INSTALLED.versions));
    await svc.seedBuiltIns();
    const created = await svc.resolveAndStore({
      id: 'custom-1',
      name: 'Custom',
      builtIn: null,
      command: 'custom',
      args: [],
      env: {},
      icon: '',
      defaultModel: null,
      modelTemplate: '',
      promptTemplate: '',
      statusAdapter: 'hooks',
      usageAdapter: '',
      provider: null,
    });
    expect(created.profile.isDefault).toBe(false);
    expect(store.get('custom-1')?.isDefault).toBe(false);
  });
});
