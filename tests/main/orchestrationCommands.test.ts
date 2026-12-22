import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import type { BuiltInKind, HarnessProfile } from '../../src/main/harness/profiles';
import { AgentLinks } from '../../src/main/orchestration/agentLinks';
import { clampMaxChildren, OrchestrationCommands, type OrchestrationPorts } from '../../src/main/orchestration/commands';
import { TurnStore, type TurnEnd } from '../../src/main/orchestration/turns';
import type { StartSessionInput } from '../../src/main/sessions/sessionService';
import type { Session } from '../../src/main/sessions/sessionStore';

// 016 `sehd` commands behind the socket: the caller is the token's session; start, list, get and wait stay in its
// workspace; a child's idle, error or exited status wakes its orchestrator.
let dir: string;
let db: Db;
let sessions: Map<string, Session>;
let started: StartSessionInput[];
let seq: number;
let links: AgentLinks;
let turnRows: Map<string, TurnEnd>;
let hooksInstalled: boolean;

function profile(id: string, builtIn: BuiltInKind | null, promptTemplate: string): HarnessProfile {
  return {
    id,
    name: `Profile ${id}`,
    builtIn,
    command: id,
    args: [],
    env: {},
    icon: '',
    defaultModel: null,
    modelTemplate: '',
    promptTemplate,
    statusAdapter: 'hooks',
    usageAdapter: '',
    provider: null,
    resolvedPath: `/bin/${id}`,
    detectedVersion: null,
  };
}

const PROFILES = new Map<string, HarnessProfile>([
  ['claude', profile('claude', 'claude-code', '{prompt}')],
  ['plain', profile('plain', 'claude-code', '')],
  ['omp', profile('omp', 'omp', '{prompt}')],
  ['cursor', profile('cursor', 'cursor-agent', '{prompt}')],
]);

function record(id: string, workspaceId: string, harnessProfileId: string, status: 'running' | 'exited', directory: string | null): Session {
  return {
    id,
    workspaceId,
    harnessProfileId,
    name: `name-${id}`,
    model: null,
    initialPrompt: null,
    tmuxName: `seh-${id}`,
    status,
    exitCode: null,
    exitReason: null,
    killRequested: false,
    createdAt: '2026-12-02T10:00:00.000Z',
    endedAt: null,
    deletedAt: null,
    directory,
  };
}

function addRow(session: Session): void {
  db.prepare(
    `INSERT INTO sessions (id, workspace_id, harness_profile_id, name, tmux_name, status, kill_requested, created_at, directory)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
  ).run(session.id, session.workspaceId, session.harnessProfileId, session.name, session.tmuxName, session.status, session.createdAt, session.directory);
  sessions.set(session.id, session);
}

function portsWith(maxChildren: number): OrchestrationPorts {
  return {
    sessions: {
      get: (id) => sessions.get(id) ?? null,
      list: (workspaceId) => [...sessions.values()].filter((s) => s.workspaceId === workspaceId && s.deletedAt === null),
      start: async (input) => {
        started.push(input);
        seq += 1;
        const id = `child-${seq}`;
        const session = record(id, input.workspaceId, input.harnessProfileId, 'running', input.directory ?? null);
        addRow(session);
        return session;
      },
    },
    profiles: { get: (id) => PROFILES.get(id) ?? null },
    links,
    turns: { get: (id) => turnRows.get(id) ?? null },
    statusOf: () => 'working',
    maxChildren: () => maxChildren,
    directoryOf: (session) => session.directory ?? '/work/default',
    cursorHooksInstalled: () => hooksInstalled,
  };
}

function commandsWith(maxChildren: number): OrchestrationCommands {
  return new OrchestrationCommands(portsWith(maxChildren));
}

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-orch-'));
  db = openDatabase(path.join(dir, 'test.db'));
  runMigrations(db);
  for (const id of PROFILES.keys()) {
    db.prepare(`INSERT INTO harness_profiles (id, name, command) VALUES (?, 'H', 'h')`).run(id);
  }
  db.prepare(`INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('p1', 'P', 'claude', '2026-12-01T00:00:00.000Z')`).run();
  db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at) VALUES ('w1', 'p1', 'W1', 'claude', '2026-12-01T00:00:00.000Z')`).run();
  db.prepare(`INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at) VALUES ('w2', 'p1', 'W2', 'claude', '2026-12-01T00:00:00.000Z')`).run();
  sessions = new Map();
  started = [];
  seq = 0;
  links = new AgentLinks(db);
  turnRows = new Map();
  hooksInstalled = true;
  addRow(record('orch', 'w1', 'claude', 'running', '/work/alpha'));
  addRow(record('other', 'w2', 'claude', 'running', '/work/beta'));
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('sehd session start (016)', () => {
  it('starts a child in the caller workspace and directory, with the prompt as its first turn, and links it', async () => {
    const result = await commandsWith(10).handle('orch', 'session.start', { prompt: 'say hi', name: 'kid' });
    expect(result).toEqual({ id: 'child-1', name: 'name-child-1' });
    expect(started).toHaveLength(1);
    expect(started[0]).toMatchObject({ workspaceId: 'w1', directory: '/work/alpha', initialPrompt: 'say hi', name: 'kid' });
    expect(links.orchestratorOf('child-1')).toBe('orch');
  });

  it('keeps the prompt for the wake paste when the harness profile has no prompt template', async () => {
    await commandsWith(10).handle('orch', 'session.start', { prompt: 'do it', harness: 'plain' });
    expect(started[0]).toMatchObject({ harnessProfileId: 'plain', initialPrompt: null });
    const pending = db.prepare('SELECT pending_prompt AS p FROM agent_links WHERE child_id = ?').get('child-1') as { p: string | null };
    expect(pending.p).toBe('do it');
  });

  it('refuses a start from a child session and creates nothing', async () => {
    await commandsWith(10).handle('orch', 'session.start', { prompt: 'first' });
    await expect(commandsWith(10).handle('child-1', 'session.start', { prompt: 'second' })).rejects.toThrow(
      'a child session cannot start sessions',
    );
    expect(started).toHaveLength(1);
  });

  it('refuses a start from a session that is not running', async () => {
    addRow(record('ended', 'w1', 'claude', 'exited', null));
    await expect(commandsWith(10).handle('ended', 'session.start', { prompt: 'x' })).rejects.toThrow('not running');
    expect(started).toHaveLength(0);
  });

  it('refuses a start from an orchestrator whose harness is not enabled, naming the harness', async () => {
    addRow(record('cursor-orch', 'w1', 'cursor', 'running', null));
    await expect(commandsWith(10).handle('cursor-orch', 'session.start', { prompt: 'x' })).rejects.toThrow('Profile cursor');
    expect(started).toHaveLength(0);
  });

  it('refuses the start that would exceed the limit, and allows one again after a child exits', async () => {
    const cmd = commandsWith(3);
    for (let i = 0; i < 3; i += 1) await cmd.handle('orch', 'session.start', { prompt: `p${i}` });
    await expect(cmd.handle('orch', 'session.start', { prompt: 'four' })).rejects.toThrow('limit 3');
    expect(started).toHaveLength(3);
    db.prepare(`UPDATE sessions SET status = 'exited' WHERE id = 'child-2'`).run();
    await cmd.handle('orch', 'session.start', { prompt: 'five' });
    expect(started).toHaveLength(4);
  });

  it('refuses a payload without a prompt', async () => {
    await expect(commandsWith(10).handle('orch', 'session.start', { name: 'no prompt' })).rejects.toThrow(
      'start needs a non-empty prompt',
    );
  });

  it('a Cursor child in a folder without the app hooks starts with Status off and a warning', async () => {
    hooksInstalled = false;
    const result = (await commandsWith(10).handle('orch', 'session.start', { prompt: 'p', harness: 'cursor' })) as { warning?: string };
    expect(started[0]).toMatchObject({ harnessProfileId: 'cursor', statusOff: true });
    expect(result.warning).toContain('/work/alpha');
  });

  it('a Cursor child with the hooks installed starts tracked, without a warning', async () => {
    const result = (await commandsWith(10).handle('orch', 'session.start', { prompt: 'p', harness: 'cursor' })) as { warning?: string };
    expect(started[0]).toMatchObject({ statusOff: false });
    expect(result.warning).toBeUndefined();
  });
});

describe('sehd session list and get (016 scope)', () => {
  it('lists only the caller workspace, with the orchestrator of each child', async () => {
    await commandsWith(10).handle('orch', 'session.start', { prompt: 'a' });
    const list = commandsWith(10).handle('orch', 'session.list', {}) as Array<{ id: string; orchestrator: string | null }>;
    expect(list.map((s) => s.id).sort()).toEqual(['child-1', 'orch']);
    expect(list.find((s) => s.id === 'child-1')?.orchestrator).toBe('orch');
    expect(list.find((s) => s.id === 'orch')?.orchestrator).toBeNull();
  });

  it('refuses get of a session in another workspace', () => {
    expect(() => commandsWith(10).handle('orch', 'session.get', { id: 'other' })).toThrow('no session other in this workspace');
  });

  it('refuses get of a deleted session of the same workspace', () => {
    sessions.set('gone', { ...record('gone', 'w1', 'claude', 'exited', null), deletedAt: '2026-12-02T12:00:00.000Z' });
    expect(() => commandsWith(10).handle('orch', 'session.get', { id: 'gone' })).toThrow('no session gone in this workspace');
  });

  it('get returns the harness, and the last turn end and reply of the session', () => {
    turnRows.set('orch', { endedAt: '2026-12-02T11:00:00.000Z', lastReply: 'finished the task' });
    const got = commandsWith(10).handle('orch', 'session.get', { id: 'orch' }) as Record<string, unknown>;
    expect(got).toMatchObject({
      id: 'orch',
      harness: 'claude-code',
      last_turn_end: '2026-12-02T11:00:00.000Z',
      last_reply: 'finished the task',
    });
  });

  it('a session with no turn end has null last_turn_end and last_reply', () => {
    const got = commandsWith(10).handle('orch', 'session.get', { id: 'orch' }) as Record<string, unknown>;
    expect(got).toMatchObject({ last_turn_end: null, last_reply: null });
  });
});

describe('sehd session wait (016 wake events)', () => {
  it('a child going idle wakes its orchestrator with that event, and it is taken once', async () => {
    await commandsWith(10).handle('orch', 'session.start', { prompt: 'a' });
    const cmd = commandsWith(10);
    const waiting = cmd.handle('orch', 'session.wait', { timeout: 5 }) as Promise<unknown[]>;
    cmd.childStatusChanged('child-1', 'idle');
    expect(await waiting).toEqual([{ child: 'child-1', name: 'name-child-1', status: 'idle', exit_code: null }]);
    expect(await (cmd.handle('orch', 'session.wait', { timeout: 0.05 }) as Promise<unknown[]>)).toEqual([]);
  });

  it('events that arrived before the wait are returned at once, all together', async () => {
    await commandsWith(10).handle('orch', 'session.start', { prompt: 'a' });
    await commandsWith(10).handle('orch', 'session.start', { prompt: 'b' });
    const cmd = commandsWith(10);
    cmd.childStatusChanged('child-1', 'error');
    cmd.childStatusChanged('child-2', 'idle');
    const events = (await (cmd.handle('orch', 'session.wait', { timeout: 5 }) as Promise<unknown[]>)) as Array<{ child: string; status: string }>;
    expect(events.map((e) => [e.child, e.status])).toEqual([
      ['child-1', 'error'],
      ['child-2', 'idle'],
    ]);
  });

  it('needs_input is not a wake event', async () => {
    await commandsWith(10).handle('orch', 'session.start', { prompt: 'a' });
    const cmd = commandsWith(10);
    cmd.childStatusChanged('child-1', 'needs_input');
    expect(await (cmd.handle('orch', 'session.wait', { timeout: 0.05 }) as Promise<unknown[]>)).toEqual([]);
  });

  it('a child of another orchestrator does not wake this one', async () => {
    addRow(record('other-kid', 'w2', 'claude', 'running', null));
    new AgentLinks(db).link('other-kid', 'other', null);
    const cmd = commandsWith(10);
    cmd.childStatusChanged('other-kid', 'idle');
    expect(await (cmd.handle('orch', 'session.wait', { timeout: 0.05 }) as Promise<unknown[]>)).toEqual([]);
  });

  it.each([-1, 0, 86_401])('a timeout of %j seconds is refused', async (timeout) => {
    await expect(Promise.resolve().then(() => commandsWith(10).handle('orch', 'session.wait', { timeout }))).rejects.toThrow(
      'timeout must be a number of seconds',
    );
  });

  it('an expired wait is removed, so the next event goes to the next wait', async () => {
    await commandsWith(10).handle('orch', 'session.start', { prompt: 'a' });
    const cmd = commandsWith(10);
    expect(await (cmd.handle('orch', 'session.wait', { timeout: 0.05 }) as Promise<unknown[]>)).toEqual([]);
    cmd.childStatusChanged('child-1', 'idle');
    const next = (await (cmd.handle('orch', 'session.wait', { timeout: 5 }) as Promise<unknown[]>)) as Array<{ status: string }>;
    expect(next.map((e) => e.status)).toEqual(['idle']);
  });

  it('a take of queued events tells the window the queue changed', async () => {
    await commandsWith(10).handle('orch', 'session.start', { prompt: 'a' });
    const changedFor: string[] = [];
    const cmd = new OrchestrationCommands({ ...portsWith(10), changed: (id) => changedFor.push(id) });
    cmd.childStatusChanged('child-1', 'idle');
    expect(changedFor).toEqual(['orch']);
    expect(cmd.take('orch')).toHaveLength(1);
    expect(changedFor).toEqual(['orch', 'orch']);
    expect(cmd.take('orch')).toEqual([]);
    expect(changedFor).toEqual(['orch', 'orch']);
  });

  it('an orchestrator that is not running shows no pending events', async () => {
    await commandsWith(10).handle('orch', 'session.start', { prompt: 'a' });
    const orch = sessions.get('orch');
    if (orch === undefined) throw new Error('fixture: orch is missing');
    const cmd = commandsWith(10);
    cmd.childStatusChanged('child-1', 'idle');
    expect(cmd.viewOf('orch').pendingEvents).toBe(1);
    sessions.set('orch', { ...orch, status: 'exited' });
    expect(cmd.viewOf('orch').pendingEvents).toBe(0);
  });

  it('viewOf gives a child its orchestrator name and an orchestrator its children and pending events', async () => {
    await commandsWith(10).handle('orch', 'session.start', { prompt: 'a' });
    const cmd = commandsWith(10);
    cmd.childStatusChanged('child-1', 'idle');
    expect(cmd.viewOf('child-1')).toMatchObject({ orchestratorId: 'orch', orchestratorName: 'name-orch', orchestratorEnded: false, pendingEvents: 0 });
    expect(cmd.viewOf('orch')).toMatchObject({ orchestratorId: null, liveChildren: 1, pendingEvents: 1 });
  });

  it('an orchestrator that is not running gets no wake event and no restart event', async () => {
    await commandsWith(10).handle('orch', 'session.start', { prompt: 'a' });
    const orch = sessions.get('orch');
    if (orch === undefined) throw new Error('fixture: orch is missing');
    sessions.set('orch', { ...orch, status: 'exited' });
    const cmd = commandsWith(10);
    cmd.childStatusChanged('child-1', 'idle');
    cmd.queueRestart('orch');
    expect(cmd.pending('orch')).toEqual([]);
  });

  it('ending the orchestrator drops its queued events and ends its waits with none', async () => {
    await commandsWith(10).handle('orch', 'session.start', { prompt: 'a' });
    const cmd = commandsWith(10);
    const waiting = cmd.handle('orch', 'session.wait', { timeout: 5 }) as Promise<unknown[]>;
    cmd.orchestratorEnded('orch');
    expect(await waiting).toEqual([]);
    cmd.childStatusChanged('child-1', 'idle');
    cmd.orchestratorEnded('orch');
    expect(await (cmd.handle('orch', 'session.wait', { timeout: 0.05 }) as Promise<unknown[]>)).toEqual([]);
  });
});

describe('clampMaxChildren (016 Q1)', () => {
  it.each([
    [0, 1],
    [1, 1],
    [4, 4],
    [10, 10],
    [11, 10],
    [3.5, 10],
    ['4', 10],
    [null, 10],
  ])('%j becomes %j', (input, expected) => {
    expect(clampMaxChildren(input)).toBe(expected);
  });
});

describe('child end (016): killed and lost children reach the orchestrator', () => {
  async function linkedChild(): Promise<OrchestrationCommands> {
    await commandsWith(10).handle('orch', 'session.start', { prompt: 'a' });
    return commandsWith(10);
  }

  function endChild(id: string, exitReason: 'killed' | 'lost' | null, exitCode: number | null): void {
    const child = sessions.get(id);
    if (child === undefined) throw new Error(`fixture: ${id} is missing`);
    sessions.set(id, { ...child, status: 'exited', exitReason, exitCode });
  }

  it('an End-session child (killed) queues one event naming the reason', async () => {
    const cmd = await linkedChild();
    endChild('child-1', 'killed', null);
    cmd.childEnded('child-1');
    expect(cmd.pending('orch')).toEqual([{ child: 'child-1', name: 'name-child-1', status: 'killed', exit_code: null }]);
  });

  it('a lost child queues an event with status lost', async () => {
    const cmd = await linkedChild();
    endChild('child-1', 'lost', null);
    cmd.childEnded('child-1');
    expect(cmd.pending('orch')).toEqual([{ child: 'child-1', name: 'name-child-1', status: 'lost', exit_code: null }]);
  });

  it('a harness exit reported twice (status store, then session end) queues one event', async () => {
    const cmd = await linkedChild();
    endChild('child-1', null, 3);
    cmd.childEnded('child-1');
    cmd.childEnded('child-1');
    expect(cmd.pending('orch')).toEqual([{ child: 'child-1', name: 'name-child-1', status: 'exited', exit_code: 3 }]);
  });

  it('the status store exit alone does not queue a second event through childStatusChanged', async () => {
    const cmd = await linkedChild();
    endChild('child-1', 'killed', null);
    cmd.childStatusChanged('child-1', 'exited');
    expect(cmd.pending('orch')).toEqual([]);
    cmd.childEnded('child-1');
    expect(cmd.pending('orch')).toHaveLength(1);
  });

  it('a child being stopped by Restart harness queues nothing, and its later end still does', async () => {
    await linkedChild();
    let restarting = true;
    const cmd = new OrchestrationCommands({ ...portsWith(10), stoppingForRestart: (id) => restarting && id === 'child-1' });
    endChild('child-1', 'killed', null);
    cmd.childStatusChanged('child-1', 'idle');
    cmd.childStatusChanged('child-1', 'error');
    cmd.childEnded('child-1');
    expect(cmd.pending('orch')).toEqual([]);
    restarting = false;
    cmd.childEnded('child-1');
    expect(cmd.pending('orch')).toHaveLength(1);
  });

  it('an end of a session that is not a child, or under a stopped orchestrator, queues nothing', async () => {
    const cmd = await linkedChild();
    endChild('child-1', 'killed', null);
    cmd.childEnded('orch');
    expect(cmd.pending('orch')).toEqual([]);
    const orch = sessions.get('orch');
    if (orch === undefined) throw new Error('fixture: orch is missing');
    sessions.set('orch', { ...orch, status: 'exited' });
    cmd.childEnded('child-1');
    expect(cmd.pending('orch')).toEqual([]);
  });
});
