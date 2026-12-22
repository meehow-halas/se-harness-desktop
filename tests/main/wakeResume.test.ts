import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../../src/main/db/database';
import { runMigrations } from '../../src/main/db/migrate';
import type { HarnessProfile } from '../../src/main/harness/profiles';
import { AgentLinks } from '../../src/main/orchestration/agentLinks';
import { OrchestrationCommands } from '../../src/main/orchestration/commands';
import { orchestrationResumed } from '../../src/main/orchestration/resumed';
import { BATCH_MS, WakeEngine } from '../../src/main/orchestration/wake';
import type { Project, Workspace } from '../../src/main/projects/projectStore';
import { EventLog } from '../../src/main/sessions/eventLog';
import { SessionService } from '../../src/main/sessions/sessionService';
import { SessionStore } from '../../src/main/sessions/sessionStore';
import { TmuxServer } from '../../src/main/sessions/tmuxServer';

// 093: an orchestrator or child that ended and was resumed takes wake events again. The real session service (real tmux
// on a throwaway socket), commands and wake engine, connected by the service hooks as main.ts connects them.

const SOCKET = `seh-wake-resume-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
const tmux = new TmuxServer(SOCKET);
const SIZE = { cols: 100, rows: 30 };
let dir: string;
let stub: string;
let db: Db;

async function killServer(): Promise<void> {
  await tmux.run(['kill-server']);
  for (let i = 0; i < 80 && (await tmux.serverState()) !== 'absent'; i += 1) await new Promise((r) => setTimeout(r, 100));
}

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-wake-resume-'));
  stub = path.join(dir, 'stub');
  fs.writeFileSync(stub, '#!/bin/sh\nsleep 1000\n', { mode: 0o755 });
});

afterAll(async () => {
  await killServer();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});

let harness: ReturnType<typeof make>;

function make() {
  const pastes: string[] = [];
  const guard = { allowed: true };
  const profile: HarnessProfile = {
    id: 'stub', name: 'Stub', builtIn: 'claude-code', command: 'stub', args: [], env: {}, icon: '', defaultModel: null,
    modelTemplate: '', promptTemplate: '{prompt}', statusAdapter: 'hooks', usageAdapter: '', provider: null,
    resolvedPath: stub, detectedVersion: null,
  };
  const ws: Workspace = {
    id: 'ws1', projectId: 'p1', name: 'WS', harnessProfileId: 'stub', directory: dir,
    x: 0, y: 0, width: 784, height: 224, createdAt: 'now', deletedAt: null,
  };
  const project: Project = { id: 'p1', name: 'P', harnessProfileId: 'stub', directory: null, createdAt: 'now', deletedAt: null };
  const links = new AgentLinks(db);
  let commands: OrchestrationCommands | null = null;
  let wake: WakeEngine | null = null;
  const svc: SessionService = new SessionService({
    store: new SessionStore(db),
    tmux,
    events: new EventLog(path.join(dir, 'events.log')),
    profiles: { get: () => profile },
    projects: { getWorkspace: () => ws, getProject: () => project },
    guard: async () => (guard.allowed ? { allowed: true, version: '3.8' } : { allowed: false, reason: 'no tmux', command: 'x' }) as never,
    baseEnv: () => ({ PATH: process.env.PATH ?? '', LANG: 'en_US.UTF-8' }),
    onEnded: (id) => {
      commands?.childEnded(id);
      wake?.statusChanged(id, 'exited');
      commands?.orchestratorEnded(id);
      wake?.drop(id);
    },
    onResumed: (id) => orchestrationResumed(id, commands, wake),
  });
  commands = new OrchestrationCommands({
    sessions: { get: (id) => svc.get(id), list: () => [], start: (input) => svc.start(input) },
    profiles: { get: () => profile },
    links,
    turns: { get: () => null },
    statusOf: () => 'idle',
    maxChildren: () => 10,
    directoryOf: () => dir,
    cursorHooksInstalled: () => true,
    stoppingForRestart: (id) => svc.isStoppingForRestart(id),
  });
  const queue = commands;
  wake = new WakeEngine({
    pending: (id) => queue.pending(id),
    take: (id) => queue.take(id),
    requeue: (id, events) => queue.requeue(id, events),
    orchestratorOf: (id) => links.orchestratorOf(id),
    statusOf: () => 'idle',
    isRunning: (id) => svc.get(id)?.status === 'running',
    inputLineEmpty: async () => true,
    takePendingPrompt: () => null,
    restorePendingPrompt: () => undefined,
    paste: async (_id, text) => {
      pastes.push(text);
    },
  });
  return { svc, commands: queue, wake, links, pastes, guard };
}

// An orchestrator and its child, both running with a stored conversation.
async function family() {
  const orch = await harness.svc.start({ workspaceId: 'ws1', ...SIZE });
  const child = await harness.svc.start({ workspaceId: 'ws1', ...SIZE });
  harness.links.link(child.id, orch.id, null);
  return { orch: orch.id, child: child.id };
}

// The child ends a turn, as main.ts reports it.
function childIdle(child: string): void {
  harness.commands.childStatusChanged(child, 'idle');
  harness.wake.statusChanged(child, 'idle');
}

beforeEach(async () => {
  await killServer();
  db = new Database(':memory:');
  runMigrations(db);
  db.exec(`
    INSERT INTO harness_profiles (id, name, command) VALUES ('stub', 'Stub', 'stub');
    INSERT INTO projects (id, name, harness_profile_id, created_at) VALUES ('p1', 'P', 'stub', 'now');
    INSERT INTO workspaces (id, project_id, name, harness_profile_id, created_at) VALUES ('ws1', 'p1', 'WS', 'stub', 'now');
  `);
  harness = make();
});

afterEach(() => {
  harness.wake.drop('');
  for (const s of db.prepare('SELECT id FROM sessions').all() as { id: string }[]) harness.wake.drop(s.id);
  db.close();
});

describe('wake events after resume (093)', () => {
  it.each(['resume', 'restart'] as const)('an orchestrator gets the automatic paste again after %s', async (how) => {
    const { orch, child } = await family();
    if (how === 'resume') {
      await harness.svc.end(orch);
      await harness.svc.resume(orch, SIZE);
    } else await harness.svc.restart(orch, SIZE);
    childIdle(child);
    await sleep(BATCH_MS + 500);
    expect(harness.pastes).toHaveLength(1);
    expect(harness.pastes[0]).toContain(`(${child}) is idle`);
    expect(harness.commands.pending(orch)).toEqual([]);
  });

  it('a lost orchestrator takes events again after resume', async () => {
    const { orch, child } = await family();
    await killServer();
    await harness.svc.reconcile();
    await expect(harness.wake.sendNow(orch)).rejects.toThrow('the orchestrator is not running');
    await harness.svc.resume(orch, SIZE);
    harness.commands.childStatusChanged(child, 'idle');
    await harness.wake.sendNow(orch);
    expect(harness.pastes).toHaveLength(1);
  });

  it('Send now delivers to a resumed orchestrator', async () => {
    const { orch, child } = await family();
    await harness.svc.end(orch);
    await harness.svc.resume(orch, SIZE);
    harness.commands.childStatusChanged(child, 'idle');
    await harness.wake.sendNow(orch);
    expect(harness.pastes).toHaveLength(1);
  });

  it('an ended orchestrator gets no paste, also with a batch armed, and Send now is refused', async () => {
    const { orch, child } = await family();
    childIdle(child);
    await sleep(100);
    await harness.svc.end(orch);
    childIdle(child);
    await sleep(BATCH_MS + 500);
    expect(harness.pastes).toEqual([]);
    await expect(harness.wake.sendNow(orch)).rejects.toThrow('the orchestrator is not running');
  });

  it('a failed Resume leaves the orchestrator ended, and dropped events stay dropped after a later one', async () => {
    const { orch, child } = await family();
    harness.commands.childStatusChanged(child, 'idle');
    await harness.svc.end(orch);
    harness.guard.allowed = false;
    await expect(harness.svc.resume(orch, SIZE)).rejects.toThrow('no tmux');
    childIdle(child);
    await expect(harness.wake.sendNow(orch)).rejects.toThrow('the orchestrator is not running');
    harness.guard.allowed = true;
    await harness.svc.resume(orch, SIZE);
    expect(harness.commands.pending(orch)).toEqual([]);
  });

  it('a resumed child that ends again reports each end once, though two sources report it', async () => {
    const { orch, child } = await family();
    for (let round = 1; round <= 2; round += 1) {
      await harness.svc.end(child);
      harness.commands.childEnded(child);
      const events = harness.commands.take(orch);
      expect(events.map((e) => e.child)).toEqual([child]);
      await harness.svc.resume(child, SIZE);
    }
  });

  it('Restart harness on a resumed child queues nothing for the stop, and its later end does', async () => {
    const { orch, child } = await family();
    await harness.svc.end(child);
    harness.commands.take(orch);
    await harness.svc.resume(child, SIZE);
    await harness.svc.restart(child, SIZE);
    expect(harness.commands.pending(orch)).toEqual([]);
    await harness.svc.end(child);
    expect(harness.commands.pending(orch).map((e) => e.child)).toEqual([child]);
  });
});
