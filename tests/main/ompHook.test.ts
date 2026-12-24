import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import sehStatusHook from '../../resources/status/omp-hook';
import { OMP_HOOK_EVENTS } from '../../src/main/status/harnessArgs';

// The module is loaded by omp, so it may only use node built-ins. Its spawn is recorded, not run.
const recorded = vi.hoisted(() => ({
  spawned: [] as Array<{ file: string; args: string[]; stdin: string[] }>,
}));

vi.mock('node:child_process', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:child_process')>()),
  spawn: (file: string, args: string[]) => {
    const stdin: string[] = [];
    recorded.spawned.push({ file, args, stdin });
    return {
      on: () => undefined,
      stdin: { on: () => undefined, end: (text: string) => stdin.push(text) },
    };
  },
}));

type Handler = (e: unknown, ctx?: unknown) => void;
function registeredPi(): { on: (event: string, handler: Handler) => void; handlers: Map<string, Handler> } {
  const handlers = new Map<string, Handler>();
  return { on: (event, handler) => handlers.set(event, handler), handlers };
}

describe('omp status hook module (009)', () => {
  const saved = process.env.SEHD_HOOK;
  beforeEach(() => {
    recorded.spawned.length = 0;
    process.env.SEHD_HOOK = '/opt/sehd-hook';
  });

  it('registers exactly the events the omp adapter maps (same list as the app side)', () => {
    const pi = registeredPi();
    sehStatusHook(pi);
    // message_end is only collected for the usage (013), it is not sent on its own. session_start (037) sets the branch line.
    expect([...pi.handlers.keys()].sort()).toEqual([...OMP_HOOK_EVENTS, 'message_end', 'session_start'].sort());
  });

  describe('branch status line (037)', () => {
    const git = (cwd: string, ...args: string[]): string =>
      execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { cwd, encoding: 'utf8' }).trim();
    let root: string;
    beforeEach(() => {
      root = mkdtempSync(join(tmpdir(), 'seh-omp-git-'));
    });
    afterEach(() => {
      rmSync(root, { recursive: true, force: true });
    });
    function sessionAt(cwd: string | undefined): { status: Array<string | undefined>; pi: ReturnType<typeof registeredPi>; ctx: unknown } {
      const status: Array<string | undefined> = [];
      const pi = registeredPi();
      sehStatusHook(pi);
      const ctx = { cwd, ui: { setStatus: (key: string, text: string | undefined) => status.push(key === 'seh-git-branch' ? text : `?${key}`) } };
      pi.handlers.get('session_start')?.({}, ctx);
      return { status, pi, ctx };
    }

    it('a repository root shows the branch at session start', () => {
      git(root, 'init', '-q', '-b', 'main', root);
      const { status, pi, ctx } = sessionAt(root);
      expect(status).toEqual(['\u2800⑂ main']);
      pi.handlers.get('session_shutdown')?.({}, ctx);
    });

    it('a subdirectory shows the branch of the enclosing repository', () => {
      git(root, 'init', '-q', '-b', 'main', root);
      const sub = join(root, 'src', 'deep');
      mkdirSync(sub, { recursive: true });
      const { status, pi, ctx } = sessionAt(sub);
      expect(status).toEqual(['\u2800⑂ main']);
      pi.handlers.get('session_shutdown')?.({}, ctx);
    });

    it('a linked worktree shows its own branch, and a checkout there updates it', async () => {
      git(root, 'init', '-q', '-b', 'main', root);
      git(root, 'commit', '-q', '--allow-empty', '-m', 'first');
      const wt = join(root, 'wt-feature');
      git(root, 'worktree', 'add', '-q', '-b', 'feat-wt', wt);
      const { status, pi, ctx } = sessionAt(wt);
      expect(status).toEqual(['\u2800⑂ feat-wt']);
      git(wt, 'checkout', '-q', '-b', 'feat-wt-2');
      await vi.waitFor(() => expect(status.at(-1)).toBe('\u2800⑂ feat-wt-2'), { timeout: 3000, interval: 50 });
      pi.handlers.get('session_shutdown')?.({}, ctx);
    });

    it('a checkout in another shell updates the line without any user message, once per change', async () => {
      git(root, 'init', '-q', '-b', 'main', root);
      git(root, 'commit', '-q', '--allow-empty', '-m', 'first');
      const { status, pi, ctx } = sessionAt(root);
      git(root, 'checkout', '-q', '-b', 'other');
      await vi.waitFor(() => expect(status.at(-1)).toBe('\u2800⑂ other'), { timeout: 3000, interval: 50 });
      expect(status).toEqual(['\u2800⑂ main', '\u2800⑂ other']);
      pi.handlers.get('session_shutdown')?.({}, ctx);
    });

    it('a detached HEAD shows the first 7 characters of the commit', () => {
      git(root, 'init', '-q', '-b', 'main', root);
      git(root, 'commit', '-q', '--allow-empty', '-m', 'first');
      const sha = git(root, 'rev-parse', 'HEAD');
      git(root, 'checkout', '-q', '--detach');
      const { status, pi, ctx } = sessionAt(root);
      expect(status).toEqual([`\u2800⑂ detached ${sha.slice(0, 7)}`]);
      pi.handlers.get('session_shutdown')?.({}, ctx);
    });

    it('with a theme API the text is drawn by theme.fg in the muted colour; a failing theme falls back to plain text', () => {
      git(root, 'init', '-q', '-b', 'main', root);
      const calls: Array<[string, string]> = [];
      const status: Array<string | undefined> = [];
      const theme = { fg: (colour: string, text: string): string => (calls.push([colour, text]), `<${colour}>${text}</${colour}>`) };
      const pi = registeredPi();
      sehStatusHook(pi);
      const ctx = { cwd: root, ui: { theme, setStatus: (_k: string, t: string | undefined) => status.push(t) } };
      pi.handlers.get('session_start')?.({}, ctx);
      expect(calls).toEqual([['muted', '⑂ main']]);
      expect(status).toEqual(['\u2800<muted>⑂ main</muted>']);
      pi.handlers.get('session_shutdown')?.({}, ctx);

      const broken: Array<string | undefined> = [];
      const pi2 = registeredPi();
      sehStatusHook(pi2);
      const throwing = { fg: (): string => { throw new Error('no theme'); } };
      const ctx2 = { cwd: root, ui: { theme: throwing, setStatus: (_k: string, t: string | undefined) => broken.push(t) } };
      pi2.handlers.get('session_start')?.({}, ctx2);
      expect(broken).toEqual(['\u2800⑂ main']);
      pi2.handlers.get('session_shutdown')?.({}, ctx2);
    });

    it('without a theme API the text is plain, with no ANSI escape codes', () => {
      git(root, 'init', '-q', '-b', 'main', root);
      const { status, pi, ctx } = sessionAt(root);
      expect(status).toEqual(['\u2800⑂ main']);
      expect(status[0]).not.toMatch(/\u001b/);
      pi.handlers.get('session_shutdown')?.({}, ctx);
    });

    it('outside a repository nothing is set and nothing is thrown', () => {
      const { status, pi, ctx } = sessionAt(root);
      expect(status).toEqual([]);
      pi.handlers.get('session_shutdown')?.({}, ctx);
    });

    it('after session_shutdown the watcher is closed: a later checkout sets nothing', async () => {
      git(root, 'init', '-q', '-b', 'main', root);
      git(root, 'commit', '-q', '--allow-empty', '-m', 'first');
      const { status, pi, ctx } = sessionAt(root);
      pi.handlers.get('session_shutdown')?.({}, ctx);
      git(root, 'checkout', '-q', '-b', 'after-shutdown');
      await new Promise((resolve) => setTimeout(resolve, 400));
      expect(status).toEqual(['\u2800⑂ main']);
    });

    it('a subagent starts no watcher and sets no status', async () => {
      git(root, 'init', '-q', '-b', 'main', root);
      git(root, 'commit', '-q', '--allow-empty', '-m', 'first');
      const dir = mkdtempSync(join(tmpdir(), 'seh-omp-sub-git-'));
      writeFileSync(join(dir, 'parent.jsonl'), '');
      mkdirSync(join(dir, 'parent'));
      const status: Array<string | undefined> = [];
      const pi = registeredPi();
      sehStatusHook(pi);
      const child = { cwd: root, sessionManager: { getSessionFile: () => join(dir, 'parent', 'Child.jsonl') }, ui: { setStatus: (_k: string, t: string | undefined) => status.push(t) } };
      pi.handlers.get('session_start')?.({}, child);
      git(root, 'checkout', '-q', '-b', 'sub-change');
      await new Promise((resolve) => setTimeout(resolve, 400));
      expect(status).toEqual([]);
      rmSync(dir, { recursive: true, force: true });
    });
  });

  it('sends each event to sehd-hook as `omp <event>`, with willContinue for agent_end', () => {
    const pi = registeredPi();
    sehStatusHook(pi);
    pi.handlers.get('agent_end')?.({ willContinue: true });
    pi.handlers.get('agent_start')?.({});
    expect(recorded.spawned).toEqual([
      { file: '/opt/sehd-hook', args: ['omp', 'agent_end'], stdin: ['{"willContinue":true,"usage":[]}'] },
      { file: '/opt/sehd-hook', args: ['omp', 'agent_start'], stdin: ['{}'] },
    ]);
  });

  it('sends the prompt text of a typed prompt with before_agent_start (021), and nothing for a subagent or another reason', () => {
    const pi = registeredPi();
    sehStatusHook(pi);
    const parent = { sessionManager: { getSessionFile: () => '/no/such/dir/session.jsonl' } };
    pi.handlers.get('before_agent_start')?.({ reason: 'prompt', prompt: 'Fix the login redirect bug', images: undefined }, parent);
    expect(recorded.spawned).toEqual([
      { file: '/opt/sehd-hook', args: ['omp', 'before_agent_start'], stdin: ['{"prompt":"Fix the login redirect bug"}'] },
    ]);
    pi.handlers.get('before_agent_start')?.({ reason: 'revive', prompt: '' }, parent);
    expect(recorded.spawned).toHaveLength(1);
  });

  it('sends a typed slash command from the input event, and not the text omp expands it to (100)', () => {
    const pi = registeredPi();
    sehStatusHook(pi);
    const parent = { sessionManager: { getSessionFile: () => '/no/such/dir/session.jsonl' } };
    pi.handlers.get('input')?.({ text: '/_runit 002-login\nMode: critical' }, parent);
    pi.handlers.get('before_agent_start')?.({ reason: 'prompt', prompt: 'Load the skill `_runit`' }, parent);
    pi.handlers.get('input')?.({ text: 'thanks' }, parent);
    pi.handlers.get('before_agent_start')?.({ reason: 'prompt', prompt: 'thanks' }, parent);
    expect(recorded.spawned.map((s) => [s.args[1], s.stdin[0]])).toEqual([
      ['input', JSON.stringify({ prompt: '/_runit 002-login\nMode: critical' })],
      ['before_agent_start', JSON.stringify({ prompt: 'thanks' })],
    ]);
  });

  it('sends willContinue as null when omp does not give it', () => {
    const pi = registeredPi();
    sehStatusHook(pi);
    pi.handlers.get('agent_end')?.({});
    expect(recorded.spawned[0]?.stdin).toEqual(['{"willContinue":null,"usage":[]}']);
  });

  it('sends the usage of this turn’s responses with agent_end, without any message text', () => {
    const pi = registeredPi();
    sehStatusHook(pi);
    const response = (output: number) => ({
      message: {
        role: 'assistant',
        model: 'm',
        provider: 'p',
        content: 'SECRET REPLY',
        usage: { input: 4, output, cacheRead: 7, cacheWrite: 9, cttl: { ephemeral1h: 9 }, cost: { total: 0.5 } },
      },
    });
    const sent = () => JSON.parse(recorded.spawned.at(-1)?.stdin[0] ?? '') as { usage: unknown[] };
    pi.handlers.get('agent_start')?.({});
    pi.handlers.get('message_end')?.({ message: { role: 'user', content: 'SECRET PROMPT' } });
    pi.handlers.get('message_end')?.(response(11));
    pi.handlers.get('message_end')?.(response(12));
    // Only agent_start was sent so far.
    expect(recorded.spawned).toHaveLength(1);
    pi.handlers.get('agent_end')?.({});
    const one = { model: 'm', provider: 'p', input: 4, cacheRead: 7, cacheWrite: 9, cacheWrite1h: 9, costUsd: 0.5 };
    expect(sent().usage).toEqual([{ ...one, output: 11 }, { ...one, output: 12 }]);
    expect(recorded.spawned.at(-1)?.stdin[0]).not.toContain('SECRET');
    // The next turn starts empty.
    pi.handlers.get('agent_start')?.({});
    pi.handlers.get('message_end')?.(response(13));
    pi.handlers.get('agent_end')?.({});
    expect(sent().usage).toEqual([{ ...one, output: 13 }]);
  });

  it('a subagent sends no status events, only its usage and approval requests', () => {
    const dir = mkdtempSync(join(tmpdir(), 'seh-omp-sub-'));
    writeFileSync(join(dir, 'parent.jsonl'), '');
    mkdirSync(join(dir, 'parent'));
    const ctx = (file: string) => ({ sessionManager: { getSessionFile: () => file } });
    const child = ctx(join(dir, 'parent', 'Child.jsonl'));
    const pi = registeredPi();
    sehStatusHook(pi);
    pi.handlers.get('agent_start')?.({}, child);
    pi.handlers.get('message_end')?.({ message: { role: 'assistant', model: 'm', usage: { output: 5 } } }, child);
    pi.handlers.get('tool_approval_requested')?.({}, child);
    pi.handlers.get('tool_approval_resolved')?.({ approved: true }, child);
    pi.handlers.get('agent_end')?.({}, child);
    pi.handlers.get('session_shutdown')?.({}, child);
    // A subagent turn without usage sends nothing.
    pi.handlers.get('agent_end')?.({}, child);
    expect(recorded.spawned.map((s) => s.args[1])).toEqual(['tool_approval_requested', 'tool_approval_resolved', 'subagent_usage']);
    expect(JSON.parse(recorded.spawned[2]?.stdin[0] ?? '')).toEqual({ usage: [{ model: 'm', output: 5 }] });

    recorded.spawned.length = 0;
    const parent = ctx(join(dir, 'parent.jsonl'));
    pi.handlers.get('agent_start')?.({}, parent);
    pi.handlers.get('tool_approval_resolved')?.({ approved: true }, parent);
    pi.handlers.get('session_shutdown')?.({}, parent);
    expect(recorded.spawned.map((s) => s.args[1])).toEqual(['agent_start', 'tool_approval_resolved', 'session_shutdown']);
    rmSync(dir, { recursive: true, force: true });
  });

  it('sends the directory omp works in with every event of the session, as it is at that event (105)', () => {
    const pi = registeredPi();
    sehStatusHook(pi);
    const ctx = (cwd: string) => ({ cwd, sessionManager: { getSessionFile: () => '/no/such/dir/session.jsonl' } });
    pi.handlers.get('session_start')?.({}, ctx('/repo'));
    pi.handlers.get('input')?.({ text: '/_runit 002-login' }, ctx('/repo'));
    pi.handlers.get('agent_start')?.({}, ctx('/repo'));
    pi.handlers.get('agent_end')?.({ willContinue: false }, ctx('/moved'));
    pi.handlers.get('input')?.({ text: 'thanks' }, ctx('/moved'));
    pi.handlers.get('before_agent_start')?.({ reason: 'prompt', prompt: 'thanks' }, ctx('/moved'));
    expect(recorded.spawned.map((s) => [s.args[1], JSON.parse(s.stdin[0] ?? '')])).toEqual([
      ['session_start', { cwd: '/repo' }],
      ['input', { prompt: '/_runit 002-login', cwd: '/repo' }],
      ['agent_start', { cwd: '/repo' }],
      ['agent_end', { willContinue: false, usage: [], cwd: '/moved' }],
      ['before_agent_start', { prompt: 'thanks', cwd: '/moved' }],
    ]);
  });

  it('never sends the directory of a subagent (105)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'seh-omp-sub-'));
    writeFileSync(join(dir, 'parent.jsonl'), '');
    mkdirSync(join(dir, 'parent'));
    const child = { cwd: '/sub', sessionManager: { getSessionFile: () => join(dir, 'parent', 'Child.jsonl') } };
    const pi = registeredPi();
    sehStatusHook(pi);
    pi.handlers.get('session_start')?.({}, child);
    pi.handlers.get('tool_approval_requested')?.({}, child);
    pi.handlers.get('message_end')?.({ message: { role: 'assistant', model: 'm', usage: { output: 5 } } }, child);
    pi.handlers.get('agent_end')?.({}, child);
    expect(recorded.spawned.map((s) => s.args[1])).toEqual(['tool_approval_requested', 'subagent_usage']);
    expect(recorded.spawned.map((s) => s.stdin[0]).join()).not.toContain('/sub');
    rmSync(dir, { recursive: true, force: true });
  });

  it('does nothing without SEHD_HOOK (a session the app did not start)', () => {
    delete process.env.SEHD_HOOK;
    const pi = registeredPi();
    sehStatusHook(pi);
    pi.handlers.get('agent_start')?.({});
    expect(recorded.spawned).toEqual([]);
    if (saved !== undefined) process.env.SEHD_HOOK = saved;
  });
});
