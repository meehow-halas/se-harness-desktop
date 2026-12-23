import { describe, expect, it } from 'vitest';
import { IPC } from '../../src/shared/api';
import { AttachManager, type AttachTarget, type PtyLike, type PtySpawnOptions } from '../../src/main/sessions/attach';
import {
  registerSessionIpc,
  type SessionTaskPort,
  toSessionDto,
  type OrchestrationIpcPort,
  type SessionIpcTarget,
  type SessionLookup,
  type ThumbnailCapture,
} from '../../src/main/sessions/ipc';
import type { Session } from '../../src/main/sessions/sessionStore';

// Stubs: the PTY (the only process boundary) and the session lookup. Handlers are captured from the IPC target
// exactly as Electron would call them.

interface Spawned {
  file: string;
  args: readonly string[];
  options: PtySpawnOptions;
  killed: boolean;
  written: string[];
}

interface Calls {
  starts: { workspaceId: string; name?: string; cols: number; rows: number }[];
  ends: string[];
  restarts: [string, { cols: number; rows: number }][];
  renames: [string, string][];
  visible: string[][];
  captures: string[];
  jumps: [string, number][];
}

function harness(sessions: Record<string, Session>, attachTargets: Record<string, Promise<AttachTarget>>) {
  const calls: Calls = { starts: [], ends: [], restarts: [], renames: [], visible: [], captures: [], jumps: [] };
  const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
  const listeners = new Map<string, (event: unknown, ...args: unknown[]) => void>();
  const target: SessionIpcTarget = {
    handle: (channel, listener) => handlers.set(channel, listener),
    on: (channel, listener) => listeners.set(channel, listener),
  };
  const spawned: Spawned[] = [];
  const attach = new AttachManager({
    spawn: (file, args, options) => {
      const record: Spawned = { file, args, options, killed: false, written: [] };
      spawned.push(record);
      const pty: PtyLike = {
        onData: () => ({ dispose: () => undefined }),
        onExit: () => ({ dispose: () => undefined }),
        write: (data) => {
          record.written.push(data);
        },
        resize: () => undefined,
        kill: () => {
          record.killed = true;
        },
      };
      return pty;
    },
    env: () => ({}),
    cwd: () => '/',
    emit: () => undefined,
  });
  const lookup: SessionLookup = {
    get: (id) => sessions[id] ?? null,
    attachCommand: (id) => {
      const pending = attachTargets[id];
      if (!pending) throw new Error(`no attach target for ${id}`);
      return pending;
    },
    list: (workspaceId) => Object.values(sessions).filter((s) => s.workspaceId === workspaceId),
    capture: () => Promise.resolve('row-01\nthe Needle is here\nrow-03\n'),
    jumpTo: (id, line) => {
      calls.jumps.push([id, line]);
      return Promise.resolve();
    },
    start: (input) => {
      calls.starts.push(input);
      return Promise.resolve(session('new', { workspaceId: input.workspaceId, name: input.name?.trim() ? input.name : 'Stub 1' }));
    },
    end: (id) => {
      calls.ends.push(id);
      return Promise.resolve(session(id, { status: 'exited', exitReason: 'killed', exitCode: null }));
    },
    restart: (id, size) => {
      calls.restarts.push([id, size]);
      return Promise.resolve(session(id, { agentSessionId: 'agent-1' }));
    },
    rename: (id, name) => {
      calls.renames.push([id, name]);
      return session(id, { name });
    },
  };
  const thumbs: ThumbnailCapture = {
    setVisible: (panes) => calls.visible.push(panes.map((p) => p.sessionId)),
    get: (id) => (id === 'a' ? 'stored-a' : null),
    captureNow: (pane) => {
      calls.captures.push(pane.sessionId);
      return Promise.resolve('captured');
    },
  };
  const sentNow: string[] = [];
  const orchestration: OrchestrationIpcPort = {
    view: (id) => ({
      orchestratorId: id === 'a' ? 'orch-1' : null,
      orchestratorName: id === 'a' ? 'Lead' : null,
      orchestratorEnded: false,
      liveChildren: id === 'a' ? 2 : 0,
      pendingEvents: id === 'a' ? 1 : 0,
    }),
    sendNow: (id) => {
      if (id === 'refused') return Promise.reject(new Error('pane gone'));
      sentNow.push(id);
      return Promise.resolve();
    },
  };
  const opened: unknown[] = [];
  const taskPort: SessionTaskPort = {
    opened: (id, skill, key) => {
      opened.push([id, skill, key]);
      return key === 'unreadable' ? Promise.reject(new Error('no project')) : Promise.resolve();
    },
    insert: () => Promise.resolve(true),
  };
  registerSessionIpc(target, lookup, attach, thumbs, orchestration, taskPort);
  const invoke = (channel: string, ...args: unknown[]): Promise<unknown> => {
    const handler = handlers.get(channel);
    if (!handler) throw new Error(`no handler for ${channel}`);
    return Promise.resolve().then(() => handler({}, ...args));
  };
  const send = (channel: string, ...args: unknown[]): void => {
    const listener = listeners.get(channel);
    if (!listener) throw new Error(`no listener for ${channel}`);
    listener({}, ...args);
  };
  return { invoke, send, spawned, attach, calls, sentNow, opened };
}

const session = (id: string, overrides: Partial<Session> = {}): Session => ({
  id,
  workspaceId: 'w1',
  harnessProfileId: 'p1',
  name: `name-${id}`,
  model: null,
  initialPrompt: null,
  tmuxName: `seh-${id}`,
  status: 'running',
  exitCode: null,
  exitReason: null,
  killRequested: false,
  createdAt: '2026-12-01T00:00:00.000Z',
  endedAt: null,
  deletedAt: null,
  ...overrides,
});

const TARGET = (id: string): AttachTarget => ({ file: 'tmux', args: ['-L', 'seh', '-u', 'attach-session', '-t', `=seh-${id}`] });

describe('session IPC: open', () => {
  it('attaches a running session at the sizes given', async () => {
    const h = harness({ a: session('a') }, { a: Promise.resolve(TARGET('a')) });
    await h.invoke(IPC.sessionOpen, 'a', 100, 30);
    expect(h.spawned).toHaveLength(1);
    expect(h.spawned[0].args).toEqual(['-L', 'seh', '-u', 'attach-session', '-t', '=seh-a']);
    expect(h.spawned[0].options).toEqual(expect.objectContaining({ cols: 100, rows: 30 }));
  });

  it('refuses a lost session and spawns nothing', async () => {
    const h = harness({ a: session('a', { exitReason: 'lost', status: 'exited' }) }, { a: Promise.resolve(TARGET('a')) });
    await expect(h.invoke(IPC.sessionOpen, 'a', 80, 24)).rejects.toThrow('no live terminal');
    expect(h.spawned).toHaveLength(0);
  });

  it('refuses an unknown session', async () => {
    const h = harness({}, {});
    await expect(h.invoke(IPC.sessionOpen, 'missing', 80, 24)).rejects.toThrow('does not exist');
  });

  it.each([
    ['cols 0', ['a', 0, 24]],
    ['rows 1.5', ['a', 80, 1.5]],
    ['cols as a string', ['a', '80', 24]],
    ['cols above 1000', ['a', 1001, 24]],
    ['empty id', ['', 80, 24]],
  ])('refuses bad input (%s) and spawns nothing', async (_label, args) => {
    const h = harness({ a: session('a') }, { a: Promise.resolve(TARGET('a')) });
    await expect(h.invoke(IPC.sessionOpen, ...args)).rejects.toThrow();
    expect(h.spawned).toHaveLength(0);
  });

  it('does not attach when close arrives while tmux is still answering', async () => {
    let answer: (t: AttachTarget) => void = () => undefined;
    const pending = new Promise<AttachTarget>((resolve) => {
      answer = resolve;
    });
    const h = harness({ a: session('a') }, { a: pending });
    const opening = h.invoke(IPC.sessionOpen, 'a', 80, 24);
    await Promise.resolve();
    h.invoke(IPC.sessionClose, 'a');
    answer(TARGET('a'));
    await opening;
    expect(h.spawned).toHaveLength(0);
  });

  it('closing the previous view does not cancel a pending open of another session', async () => {
    let answerB: (t: AttachTarget) => void = () => undefined;
    const pendingB = new Promise<AttachTarget>((resolve) => {
      answerB = resolve;
    });
    const h = harness({ a: session('a'), b: session('b') }, { a: Promise.resolve(TARGET('a')), b: pendingB });
    await h.invoke(IPC.sessionOpen, 'a', 80, 24);
    const opening = h.invoke(IPC.sessionOpen, 'b', 80, 24);
    await Promise.resolve();
    await h.invoke(IPC.sessionClose, 'a');
    answerB(TARGET('b'));
    await opening;
    expect(h.spawned.map((s) => s.args[s.args.length - 1])).toEqual(['=seh-a', '=seh-b']);
    expect(h.spawned[1].killed).toBe(false);
  });

  it('a newer open supersedes an older pending one', async () => {
    let answerA: (t: AttachTarget) => void = () => undefined;
    const pendingA = new Promise<AttachTarget>((resolve) => {
      answerA = resolve;
    });
    const h = harness({ a: session('a'), b: session('b') }, { a: pendingA, b: Promise.resolve(TARGET('b')) });
    const openingA = h.invoke(IPC.sessionOpen, 'a', 80, 24);
    await Promise.resolve();
    await h.invoke(IPC.sessionOpen, 'b', 80, 24);
    answerA(TARGET('a'));
    await openingA;
    expect(h.spawned.map((s) => s.args[s.args.length - 1])).toEqual(['=seh-b']);
  });
});

describe('session IPC: list, start, end, rename', () => {
  it('lists sessions of a workspace as DTOs with the lost and killed mapping', async () => {
    const h = harness(
      {
        a: session('a', { exitReason: 'lost', status: 'exited' }),
        b: session('b', { exitReason: 'killed', status: 'exited', exitCode: null }),
        c: session('c', { workspaceId: 'other' }),
      },
      {},
    );
    const listed = (await h.invoke(IPC.sessionList, 'w1')) as { id: string; status: string }[];
    expect(listed.map((s) => [s.id, s.status])).toEqual([
      ['a', 'lost'],
      ['b', 'killed'],
    ]);
  });

  it('starts a session with the workspace and sizes; a null name is passed on as no name', async () => {
    const h = harness({}, {});
    await h.invoke(IPC.sessionStart, { workspaceId: 'w1', name: null, cols: 120, rows: 40 });
    await h.invoke(IPC.sessionStart, { workspaceId: 'w2', name: 'Review', cols: 80, rows: 24 });
    expect(h.calls.starts).toEqual([
      { workspaceId: 'w1', name: undefined, cols: 120, rows: 40 },
      { workspaceId: 'w2', name: 'Review', cols: 80, rows: 24 },
    ]);
  });

  it('names a session opened from a task action, refuses a bad task before starting, and keeps a start whose task cannot be read (100)', async () => {
    const h = harness({}, {});
    const size = { cols: 80, rows: 24 };
    const started = (await h.invoke(IPC.sessionStart, { workspaceId: 'w1', ...size, task: { skill: 'doit', key: '002-login' } })) as { id: string };
    expect(h.opened).toEqual([[started.id, 'doit', '002-login']]);
    await expect(h.invoke(IPC.sessionStart, { workspaceId: 'w1', ...size, task: { skill: 'shipit', key: '002-login' } })).rejects.toThrow();
    expect(h.calls.starts).toHaveLength(1);
    await expect(h.invoke(IPC.sessionStart, { workspaceId: 'w1', ...size, task: { skill: 'runit', key: 'unreadable' } })).resolves.toMatchObject({ id: started.id });
  });

  it('refuses a start with bad sizes or a missing workspace and starts nothing', async () => {
    const h = harness({}, {});
    await expect(h.invoke(IPC.sessionStart, { workspaceId: 'w1', name: null, cols: 0, rows: 40 })).rejects.toThrow();
    await expect(h.invoke(IPC.sessionStart, { workspaceId: '', name: null, cols: 80, rows: 24 })).rejects.toThrow();
    await expect(h.invoke(IPC.sessionStart, null)).rejects.toThrow();
    expect(h.calls.starts).toEqual([]);
  });

  it('ends a session and returns the row mapped to killed', async () => {
    const h = harness({}, {});
    const ended = (await h.invoke(IPC.sessionEnd, 'a')) as { status: string };
    expect(h.calls.ends).toEqual(['a']);
    expect(ended.status).toBe('killed');
  });

  it('renames with the given name and refuses a non-string (blank names are refused by SessionService.rename)', async () => {
    const h = harness({}, {});
    const renamed = (await h.invoke(IPC.sessionRename, 'a', 'Review')) as { name: string };
    expect(h.calls.renames).toEqual([['a', 'Review']]);
    expect(renamed.name).toBe('Review');
    await expect(h.invoke(IPC.sessionRename, 'a', 7)).rejects.toThrow();
    expect(h.calls.renames).toHaveLength(1);
  });

  it('lists running and exited sessions with their own status', async () => {
    const h = harness(
      {
        r: session('r'),
        e: session('e', { status: 'exited', exitReason: null, exitCode: 0, endedAt: '2026-12-01T01:00:00.000Z' }),
      },
      {},
    );
    const listed = (await h.invoke(IPC.sessionList, 'w1')) as { id: string; status: string; exitCode: number | null }[];
    expect(listed).toEqual([
      expect.objectContaining({ id: 'r', status: 'running' }),
      expect.objectContaining({ id: 'e', status: 'exited', exitCode: 0 }),
    ]);
  });
});

describe('session IPC: thumbnails', () => {
  it('sets only live sessions as the visible tiles; ended and lost ones are never captured', () => {
    const h = harness(
      {
        a: session('a'),
        e: session('e', { status: 'exited', exitReason: null, exitCode: 0 }),
        l: session('l', { status: 'exited', exitReason: 'lost' }),
      },
      {},
    );
    h.send(IPC.sessionVisible, ['a', 'e', 'l']);
    expect(h.calls.visible).toEqual([['a']]);
  });

  it('returns the last thumbnail per id, null when there is none', async () => {
    const h = harness({}, {});
    expect(await h.invoke(IPC.sessionThumbnails, ['a', 'b'])).toEqual({ a: 'stored-a', b: null });
  });

  it('captures the open live view at close, before the view is detached', async () => {
    const h = harness({ a: session('a') }, { a: Promise.resolve(TARGET('a')) });
    await h.invoke(IPC.sessionOpen, 'a', 80, 24);
    await h.invoke(IPC.sessionClose, 'a');
    expect(h.calls.captures).toEqual(['a']);
    expect(h.spawned[0].killed).toBe(true);
  });

  it('captures a live session at End session, before it is ended', async () => {
    const h = harness({ a: session('a') }, {});
    await h.invoke(IPC.sessionEnd, 'a');
    expect(h.calls.captures).toEqual(['a']);
    expect(h.calls.ends).toEqual(['a']);
  });
});

describe('session IPC: history search and jump', () => {
  it('searches the session history and returns the matches with their line numbers', async () => {
    const h = harness({ a: session('a') }, {});
    const result = (await h.invoke(IPC.sessionSearch, 'a', 'needle')) as { total: number; matches: { line: number; match: string }[] };
    expect(result.total).toBe(1);
    expect(result.matches).toEqual([expect.objectContaining({ line: 1, match: 'Needle' })]);
  });

  it('refuses a search for a session that does not exist', async () => {
    const h = harness({}, {});
    await expect(h.invoke(IPC.sessionSearch, 'missing', 'x')).rejects.toThrow('does not exist');
  });

  it('jumps to a history line of the session', async () => {
    const h = harness({ a: session('a') }, {});
    await h.invoke(IPC.sessionJump, 'a', 7);
    expect(h.calls.jumps).toEqual([['a', 7]]);
  });

  it.each([-1, 1.5, '3', null])('refuses a jump to %j and jumps nowhere', async (line) => {
    const h = harness({ a: session('a') }, {});
    await expect(h.invoke(IPC.sessionJump, 'a', line)).rejects.toThrow();
    expect(h.calls.jumps).toEqual([]);
  });
});

describe('session IPC: read-only ended sessions', () => {
  it('forwards typed input to a running session', async () => {
    const h = harness({ a: session('a') }, { a: Promise.resolve(TARGET('a')) });
    await h.invoke(IPC.sessionOpen, 'a', 80, 24);
    h.send(IPC.sessionInput, 'a', 'ls\r');
    expect(h.spawned[0].written).toEqual(['ls\r']);
  });

  it('drops input to an exited session: its dead pane is read-only (006 D14)', async () => {
    const h = harness({ a: session('a', { status: 'exited', exitCode: 7, exitReason: null }) }, { a: Promise.resolve(TARGET('a')) });
    await h.invoke(IPC.sessionOpen, 'a', 80, 24);
    h.send(IPC.sessionInput, 'a', 'rm -rf /\r');
    expect(h.spawned[0].written).toEqual([]);
  });
});

describe('session IPC: input and resize listeners', () => {
  it('drops malformed input and resize without throwing', () => {
    const h = harness({ a: session('a') }, { a: Promise.resolve(TARGET('a')) });
    expect(() => h.send(IPC.sessionInput, 42, 'x')).not.toThrow();
    expect(() => h.send(IPC.sessionResize, 'a', -1, 10)).not.toThrow();
  });
});

describe('session IPC: orchestration (016 D2, D6)', () => {
  it('the session list carries each session its orchestration facts', async () => {
    const h = harness({ a: session('a'), refused: session('refused') }, {});
    const listed = (await h.invoke(IPC.sessionList, 'w1')) as { id: string; orchestration: { orchestratorName: string | null; pendingEvents: number } }[];
    const a = listed.find((s) => s.id === 'a');
    expect(a?.orchestration).toMatchObject({ orchestratorName: 'Lead', pendingEvents: 1 });
  });

  it('Send now passes the orchestrator id to the wake engine', async () => {
    const h = harness({ a: session('a') }, {});
    await h.invoke(IPC.sessionSendNow, 'a');
    expect(h.sentNow).toEqual(['a']);
  });

  it('a refused Send now rejects with the reason, so the window can show it', async () => {
    const h = harness({ refused: session('refused') }, {});
    await expect(h.invoke(IPC.sessionSendNow, 'refused')).rejects.toThrow('pane gone');
  });
});

describe('session IPC: restart harness (087)', () => {
  it('captures the screen, restarts at the given size and returns a restartable row', async () => {
    const h = harness({ a: session('a', { agentSessionId: 'agent-1' }) }, {});
    await expect(h.invoke(IPC.sessionRestart, 'a', 90, 20)).resolves.toMatchObject({ id: 'a', status: 'running', restartable: true });
    expect(h.calls.captures).toEqual(['a']);
    expect(h.calls.restarts).toEqual([['a', { cols: 90, rows: 20 }]]);
  });

  it.each([
    ['empty id', ['', 80, 24]],
    ['cols 0', ['a', 0, 24]],
  ])('refuses bad input (%s)', async (_label, args) => {
    const h = harness({ a: session('a') }, {});
    await expect(h.invoke(IPC.sessionRestart, ...args)).rejects.toThrow();
    expect(h.calls.restarts).toEqual([]);
  });

  it.each([
    ['running with a stored id', {}, true],
    ['running without a stored id', { agentSessionId: null }, false],
    ['killed', { status: 'exited', exitReason: 'killed' }, false],
    ['lost', { status: 'exited', exitReason: 'lost' }, false],
    ['exited', { status: 'exited' }, false],
    ['archived', { deletedAt: '2026-12-02T00:00:00.000Z' }, false],
  ] as const)('restartable for a session %s: %s', (_label, overrides, expected) => {
    expect(toSessionDto(session('a', { agentSessionId: 'agent-1', ...overrides })).restartable).toBe(expected);
  });
});
