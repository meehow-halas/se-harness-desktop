import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import { SessionTasks, SessionTaskStore, taskSessionName } from '../../src/main/seh/sessionTasks';
import { insertedPathText } from '../../src/main/sessions/insertedPaths';
import { deriveAutoName } from '../../src/main/sessions/sessionName';
import { SessionStore } from '../../src/main/sessions/sessionStore';
import { quotePathForShell } from '../../src/shared/shellQuote';
import payloads from '../fixtures/plainPromptPayloads.json';
import { git, sehRepo, spec, STATUSES, tempDir, write } from '../fixtures/sehProject';

let dir: string;
let repo: string;
let dbFile: string;
let db: Db;
let store: SessionStore;
let tasks: SessionTasks;
let directory: string;
let changes: number;

// A non-default prefix and a tracker, so nothing hardcoded would pass.
const CONFIG = JSON.stringify({ seh: { generatedPrefix: 'x-' }, agents: { statuses: STATUSES, tracker: { kind: 'jira', url: 'https://acme.example/' } } });

function open(): void {
  db = openDatabase(dbFile);
  runMigrations(db);
  store = new SessionStore(db);
  tasks = new SessionTasks({
    links: new SessionTaskStore(db),
    names: store,
    autoName: (id, prompt) => {
      const name = deriveAutoName(prompt);
      return name !== null && store.setAutoName(id, name);
    },
    directoryOf: () => directory,
    changed: () => (changes += 1),
  });
}

function addSession(id: string, nameSource: 'default' | 'auto' | 'user' = 'default', name = `Claude ${id}`): void {
  store.insert({ id, workspaceId: 'w1', harnessProfileId: 'h1', name, nameSource, model: null, initialPrompt: null, tmuxName: `seh-${id}`, createdAt: '2026-12-23T00:00:00.000Z', directory: null, agentSessionId: null });
}
const nameOf = (id: string): string | undefined => store.get(id)?.name;
const counted = (key: string): string[] => tasks.sessionsOf(repo).filter((s) => s.taskKey === key).map((s) => s.id);

beforeEach(() => {
  dir = tempDir();
  // A directory with a space: its prompt paths are inserted quoted.
  repo = sehRepo(path.join(dir, 'a b')).replace(/\/+$/, '');
  write(repo, 'harness.config.json', CONFIG);
  write(repo, 'docs/features/020-quoted.feature.md', spec('"Quoted: title"', 'Nowe'));
  write(repo, 'docs/features/030-bound.feature.md', spec('Bound work', 'Nowe', 'tracker: ABC-7\n'));
  write(repo, 'docs/features/unnumbered.feature.md', spec('No number', 'Nowe'));
  directory = path.join(repo, 'frontend');
  dbFile = path.join(dir, 'app.db');
  changes = 0;
  open();
  db.exec(`INSERT INTO harness_profiles (id, name, command) VALUES ('h1', 'Claude', 'claude')`);
  db.exec(`INSERT INTO projects (id, name, harness_profile_id, directory, created_at) VALUES ('p1', 'Shop', 'h1', '/x', 'now')`);
  db.exec(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, x, y, width, height, created_at) VALUES ('w1', 'p1', 'Backend', 'h1', 0, 0, 100, 100, 'now')`);
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('session names from seh commands (100)', () => {
  it('names a default session from a command, also with a Mode line, and links it to the task', async () => {
    addSession('s1');
    await tasks.onPrompt('s1', '/x-checkit 002-login\nMode: critical');
    expect(nameOf('s1')).toBe('Check 002 Login screen');
    expect(counted('002-login')).toEqual(['s1']);
    expect(changes).toBe(1);
  });

  it('replaces an automatic name, the last command wins, and an ordinary prompt keeps it', async () => {
    addSession('s1');
    await tasks.onPrompt('s1', 'Fix the login redirect');
    expect(nameOf('s1')).toBe('Fix the login redirect');
    await tasks.onPrompt('s1', '/x-doit 002-login');
    expect(nameOf('s1')).toBe('Do 002 Login screen');
    await tasks.onPrompt('s1', '/x-checkit 010-search');
    await tasks.onPrompt('s1', 'And one more thing');
    expect(nameOf('s1')).toBe('Check 010 Search box');
  });

  it('never replaces a name the user gave, but still counts the session', async () => {
    addSession('s1', 'user', 'Mine');
    await tasks.onPrompt('s1', '/x-runit 002-login');
    addSession('s2');
    store.rename('s2', 'Renamed');
    await tasks.onPrompt('s2', '/x-runit 002-login');
    expect([nameOf('s1'), nameOf('s2')]).toEqual(['Mine', 'Renamed']);
    expect(counted('002-login')).toEqual(['s1', 's2']);
  });

  it('changes nothing for an unknown task, another prefix, another slash command or a directory without seh', async () => {
    addSession('s1');
    for (const prompt of ['/x-runit 999-nope', '/runit 002-login', '/_runit 002-login', '/planit 002-login', '/x-planit add a dark mode', '/x-runit', '/model opus']) await tasks.onPrompt('s1', prompt);
    directory = dir;
    await tasks.onPrompt('s1', '/x-runit 002-login');
    expect(nameOf('s1')).toBe('Claude s1');
    expect(tasks.sessionsOf(repo)).toEqual([]);
  });

  it('names by tracker key, by basename without a number, and without YAML quotes', async () => {
    for (const id of ['a', 'b', 'c']) addSession(id);
    await tasks.onPrompt('a', '/x-runit 030-bound');
    await tasks.onPrompt('b', '/x-runit unnumbered');
    await tasks.onPrompt('c', '/x-runit 020-quoted');
    expect(['a', 'b', 'c'].map(nameOf)).toEqual(['Run ABC-7 Bound work', 'Run unnumbered', 'Run 020 Quoted: title']);
  });

  it('cuts a task name at 80 characters and an ordinary one at 40', async () => {
    const words = 'word '.repeat(30).trim();
    const name = taskSessionName('runit', { key: '100-long', title: words, tracker: null });
    expect(Array.from(name).length).toBeGreaterThan(70);
    expect(Array.from(name).length).toBeLessThanOrEqual(81);
    expect(name.endsWith('…')).toBe(true);
    addSession('s1');
    await tasks.onPrompt('s1', words);
    expect(Array.from(nameOf('s1') ?? '').length).toBeLessThanOrEqual(41);
  });

  it('names and links a session of "Plan it", opened or submitted, with seh and without it (127)', async () => {
    addSession('opened');
    await tasks.opened('opened', 'planit', '002-login');
    addSession('typed');
    await tasks.onPrompt('typed', '/x-planit ABC-7\nMode: autonomous');
    addSession('seh-plain-line');
    await tasks.onPrompt('seh-plain-line', 'Write the spec of task 002-login.');
    expect(['opened', 'typed'].map(nameOf)).toEqual(['Plan 002 Login screen', 'Plan ABC-7 Bound work']);
    expect(counted('002-login')).toEqual(['opened']);
    expect(counted('030-bound')).toEqual(['typed']);
    fs.rmSync(path.join(repo, '.seh'), { recursive: true });
    addSession('plain');
    await tasks.onPrompt('plain', 'Write the spec of task 002-login.\nImplement nothing.');
    expect(nameOf('plain')).toBe('Plan 002 Login screen');
    expect(counted('002-login')).toEqual(['opened', 'plain']);
  });

  it('names a session opened from an action at once', async () => {
    addSession('s1');
    await tasks.opened('s1', 'doit', '002-login');
    expect(nameOf('s1')).toBe('Do 002 Login screen');
    expect(counted('002-login')).toEqual(['s1']);
  });

  it('handles a prompt sent while the session is being opened after the opening', async () => {
    addSession('s1');
    await Promise.all([tasks.opened('s1', 'doit', '002-login'), tasks.onPrompt('s1', '/x-checkit 010-search')]);
    expect(nameOf('s1')).toBe('Check 010 Search box');
  });

  it('keeps the order of prompts submitted together', async () => {
    addSession('s1');
    await Promise.all([tasks.onPrompt('s1', '/x-doit 002-login'), tasks.onPrompt('s1', '/x-checkit 002-login'), tasks.onPrompt('s1', 'thanks')]);
    expect(nameOf('s1')).toBe('Check 002 Login screen');
  });
});

describe('session names from prompt paths (100)', () => {
  const prompt = (root: string, rel = 'docs/prompt/002-login.prompt.md'): string => quotePathForShell(path.join(root, rel));

  it('names a default session from the quoted path, alone or followed by words, in a subdirectory session', async () => {
    addSession('s1');
    addSession('s2');
    expect(prompt(repo).startsWith("'")).toBe(true);
    await tasks.onPrompt('s1', `${prompt(repo)} `);
    await tasks.onPrompt('s2', `${prompt(repo)} please start\nnow`);
    expect([nameOf('s1'), nameOf('s2')]).toEqual(['002 Login screen', '002 Login screen']);
    expect(counted('002-login')).toEqual(['s1', 's2']);
  });

  it('reads a quoted path with an apostrophe', async () => {
    const odd = sehRepo(path.join(dir, "it's here"));
    write(odd, 'harness.config.json', CONFIG);
    directory = odd;
    addSession('s1');
    await tasks.onPrompt('s1', `${prompt(odd)} go`);
    expect(nameOf('s1')).toBe('002 Login screen');
  });

  it('accepts a bare path, the task worktree and an archived prompt', async () => {
    const plain = sehRepo(path.join(dir, 'plain'));
    write(plain, 'harness.config.json', CONFIG);
    write(plain, 'docs/archive/prompt/000-old.prompt.md', 'old');
    git(plain, 'worktree', 'add', '-q', '-b', '002-login', path.join(plain, '.git/seh-worktrees/002-login'));
    directory = plain;
    for (const id of ['a', 'b', 'c']) addSession(id);
    expect(prompt(plain).startsWith('/')).toBe(true);
    await tasks.onPrompt('a', prompt(plain));
    await tasks.onPrompt('b', prompt(path.join(plain, '.git/seh-worktrees/002-login')));
    await tasks.onPrompt('c', prompt(plain, 'docs/archive/prompt/000-old.prompt.md'));
    expect(['a', 'b', 'c'].map(nameOf)).toEqual(['002 Login screen', '002 Login screen', '000 Old work']);
  });

  it('replaces no automatic or user name, and a later command replaces it', async () => {
    addSession('s1', 'auto', 'Earlier words');
    addSession('s2');
    await tasks.onPrompt('s1', prompt(repo));
    expect(nameOf('s1')).toBe('Earlier words');
    expect(counted('002-login')).toEqual(['s1']);
    await tasks.onPrompt('s2', prompt(repo));
    await tasks.onPrompt('s2', '/x-runit 002-login');
    expect(nameOf('s2')).toBe('Run 002 Login screen');
  });

  it('treats any other path as before', async () => {
    write(dir, 'docs/prompt/002-login.prompt.md', 'elsewhere');
    addSession('s1');
    addSession('s2');
    await tasks.onPrompt('s1', prompt(repo, 'docs/prompt/404-gone.prompt.md'));
    await tasks.onPrompt('s2', `${path.join(dir, 'docs/prompt/002-login.prompt.md')} go`);
    expect(nameOf('s1')).toBe(deriveAutoName(prompt(repo, 'docs/prompt/404-gone.prompt.md')));
    expect(nameOf('s2')).toBe('Claude s2');
    expect(tasks.sessionsOf(repo)).toEqual([]);
  });
});

describe('session names from inserted references (105)', () => {
  const file = 'docs/prompt/002-login.prompt.md';
  let plain: string;
  let worktree: string;
  // The text "Insert prompt" puts into the input of a harness that works in `cwd`.
  const inserted = (cwd: string | null, prompt: string): Promise<string> => insertedPathText('claude-code', cwd, [prompt]);

  beforeEach(() => {
    plain = sehRepo(path.join(dir, 'plain')).replace(/\/+$/, '');
    write(plain, 'harness.config.json', CONFIG);
    worktree = path.join(plain, '.git/seh-worktrees/002-login');
    git(plain, 'worktree', 'add', '-q', '-b', '002-login', worktree);
    // The session's directory is not where the harness works.
    directory = path.join(plain, 'docs');
  });

  it('links the relative, absolute and quoted forms, for the project and the task worktree', async () => {
    const cases: [string, string | null, string][] = [
      ['relative', plain, path.join(plain, file)],
      ['relative-wt', worktree, path.join(worktree, file)],
      ['wt-from-root', plain, path.join(worktree, file)],
      ['absolute', null, path.join(plain, file)],
      ['absolute-wt', null, path.join(worktree, file)],
    ];
    const texts: string[] = [];
    for (const [id, cwd, prompt] of cases) {
      addSession(id);
      texts.push(await inserted(cwd, prompt));
      await tasks.onPrompt(id, `${texts.at(-1)}go`, cwd);
      expect([id, nameOf(id)]).toEqual([id, '002 Login screen']);
    }
    expect(texts.map((t) => t.slice(0, 2))).toEqual(['@d', '@d', '@.', '@/', '@/']);
    expect(tasks.sessionsOf(fs.realpathSync(plain)).concat(tasks.sessionsOf(plain)).map((s) => s.id)).toEqual(expect.arrayContaining(cases.map(([id]) => id)));
    // A directory with a space: both the absolute and the relative form are quoted.
    directory = repo;
    addSession('quoted');
    addSession('quoted-relative');
    const quoted = await inserted(null, path.join(repo, file));
    const above = await inserted(dir, path.join(repo, file));
    expect([quoted.slice(0, 3), above.slice(0, 3)]).toEqual(['@"/', '@"a']);
    await tasks.onPrompt('quoted', quoted, null);
    await tasks.onPrompt('quoted-relative', above, dir);
    expect([nameOf('quoted'), nameOf('quoted-relative')]).toEqual(['002 Login screen', '002 Login screen']);
  });

  it('links nothing for a relative reference from a directory where it names no task prompt, or without one', async () => {
    write(dir, 'other/docs/prompt/002-login.prompt.md', 'elsewhere');
    addSession('s1');
    for (const cwd of [path.join(dir, 'other'), path.join(plain, 'docs'), null]) await tasks.onPrompt('s1', `@${file} go`, cwd);
    expect(tasks.sessionsOf(plain)).toEqual([]);
    expect(nameOf('s1')).not.toContain('Login screen');
  });

  it('links a prompt file dropped with the plain-path key as before', async () => {
    addSession('s1');
    await tasks.onPrompt('s1', `${quotePathForShell(path.join(plain, file))} `, '/elsewhere');
    expect(nameOf('s1')).toBe('002 Login screen');
  });
});

it('keeps the sessions of a task over a restart, without ended and archived ones', async () => {
  for (const id of ['a', 'b', 'c']) {
    addSession(id);
    await tasks.onPrompt(id, '/x-runit 002-login');
  }
  store.end('b', { exitCode: 0, exitReason: null }, 'later');
  store.softDelete('c', 'later');
  db.close();
  open();
  expect(tasks.sessionsOf(repo)).toEqual([{ taskKey: '002-login', id: 'a', name: 'Run 002 Login screen', workspaceId: 'w1', workspaceName: 'Backend', projectId: 'p1' }]);
});

describe('session names from plain prompts (109)', () => {
  const PLAIN: [string, string][] = [
    ['Implement task 002-login.', 'Do 002 Login screen'],
    ['Review task 002-login against its spec.', 'Check 002 Login screen'],
    ['Complete task ABC-7 from implementation to review.', 'Run ABC-7 Bound work'],
  ];

  it('names and links from the first line, typed or inserted, only without seh', async () => {
    addSession('s0');
    await tasks.onPrompt('s0', 'Implement task 002-login.\nSpec: x.');
    expect(nameOf('s0')).toBe('Implement task 002-login.');
    expect(counted('002-login')).toEqual([]);
    fs.rmSync(path.join(repo, '.seh'), { recursive: true });
    for (const [index, [line, name]] of PLAIN.entries()) {
      const id = `p${index}`;
      addSession(id);
      await tasks.onPrompt(id, `${line}\nSpec: docs/features/x.feature.md.\nDo not commit or push.`);
      expect(nameOf(id)).toBe(name);
    }
    expect(counted('002-login')).toEqual(['p0', 'p1']);
    expect(counted('030-bound')).toEqual(['p2']);
    addSession('u');
    await tasks.onPrompt('u', 'Implement task 999-nope.');
    expect(nameOf('u')).toBe('Implement task 999-nope.');
  });

  it('knows no seh command where there is no config', async () => {
    fs.rmSync(path.join(repo, '.seh'), { recursive: true });
    fs.rmSync(path.join(repo, 'harness.config.json'));
    addSession('c');
    await tasks.onPrompt('c', '/doit 002-login');
    expect(counted('002-login')).toEqual([]);
  });
});

// What Claude Code 2.1.357 and omp 19.8.9 reported for a "Run it" prompt with open changes, pasted by the app's own tmux
// commands and submitted; both showed it shortened in their input (109, AC 33).
describe('the reported long prompt (109)', () => {
  it.each(Object.entries(payloads))('is recognised as reported by %s', async (_harness, payload) => {
    write(repo, 'docs/features/001-login.feature.md', spec('Login', 'Nowe'));
    fs.rmSync(path.join(repo, '.seh'), { recursive: true });
    expect(payload.prompt).toContain('- a second change\n  over two lines MARKER_CHANGE_TWO');
    expect(payload.prompt.trimEnd().endsWith('record your decisions in the log.')).toBe(true);
    addSession('s1');
    await tasks.onPrompt('s1', payload.prompt, payload.cwd);
    expect(nameOf('s1')).toBe('Run 001 Login');
  });
});
