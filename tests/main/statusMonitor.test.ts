import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseClaudeAdapterConfig } from '../../src/main/status/adapterConfig';
import { IDLE_RULE_MS, STALE_ANNOTATION, StatusMonitor } from '../../src/main/status/monitor';
import { SessionStatusStore, type StatusChange } from '../../src/main/status/store';

// The adapter file is the source of the pattern; the dialog text is what Claude Code 2.1.326 showed live.
const CLAUDE_ADAPTER_CONFIG = path.join(__dirname, '..', '..', 'resources', 'adapters', 'claude-code.json');
const LIVE_TRUST_DIALOG = 'Quick safety check: Is this a project you created or one you trust?';

// A fake clock: timers fire in order when `advance` moves time past them. Async reads are flushed between steps.
function harness(options: {
  pane?: string | null;
  activity?: () => number | null;
  activityRead?: () => Promise<number | null>;
  trustAfterMs?: number;
}) {
  let now = 0;
  let nextHandle = 1;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const published: StatusChange[] = [];
  const paneCalls: string[] = [];
  const store = new SessionStatusStore((c) => published.push(c), () => now);
  const monitor = new StatusMonitor({
    store,
    tmuxName: (id) => `seh-${id}`,
    paneText: async (name) => {
      paneCalls.push(name);
      return options.pane ?? null;
    },
    windowActivity: async () => {
      if (options.activityRead) return options.activityRead();
      return options.activity ? options.activity() : null;
    },
    trust: {
      claude: {
        patterns: parseClaudeAdapterConfig(readFileSync(CLAUDE_ADAPTER_CONFIG, "utf8")).trustDialogPatterns,
        afterMs: options.trustAfterMs ?? 10_000,
      },
    },
    setTimer: (fn, ms) => {
      const handle = nextHandle++;
      timers.set(handle, { at: now + ms, fn });
      return handle;
    },
    clearTimer: (handle) => {
      timers.delete(handle as number);
    },
  });
  const flush = async (): Promise<void> => {
    for (let i = 0; i < 5; i++) await new Promise<void>((r) => setImmediate(r));
  };
  const advance = async (ms: number): Promise<void> => {
    const end = now + ms;
    for (;;) {
      const due = [...timers.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      now = due[1].at;
      timers.delete(due[0]);
      due[1].fn();
      await flush();
    }
    now = end;
    await flush();
  };
  return { monitor, store, published, paneCalls, advance, flush, timerCount: () => timers.size };
}

describe('trust dialog check (009)', () => {
  it('moves a starting Claude Code session to needs_input when the pane shows the trust dialog after 10 s', async () => {
    const h = harness({ pane: LIVE_TRUST_DIALOG });
    h.monitor.started('s1', 'claude-code');
    await h.advance(9_999);
    expect(h.paneCalls).toEqual([]);
    expect(h.store.get('s1')?.status).toBe('starting');
    await h.advance(1);
    expect(h.paneCalls).toEqual(['seh-s1']);
    expect(h.store.get('s1')?.status).toBe('needs_input');
  });

  it('keeps starting when the pane has no trust dialog', async () => {
    const h = harness({ pane: 'welcome, ready' });
    h.monitor.started('s1', 'claude-code');
    await h.advance(10_000);
    expect(h.store.get('s1')?.status).toBe('starting');
  });

  it('does not read the screen when a hook event moved the session on before 10 s', async () => {
    const h = harness({ pane: LIVE_TRUST_DIALOG });
    h.monitor.started('s1', 'claude-code');
    h.monitor.onHook('s1', 'claude', 'UserPromptSubmit', {});
    await h.advance(10_000);
    expect(h.paneCalls).toEqual([]);
    expect(h.store.get('s1')?.status).toBe('working');
  });
});

describe('60 s idle rule (009 Q4/Q5)', () => {
  it('moves a working session to idle with the stale annotation when no hook and no output change for 60 s', async () => {
    const h = harness({ activity: () => 100 });
    h.monitor.started('s1', 'claude-code');
    h.monitor.onHook('s1', 'claude', 'UserPromptSubmit', {});
    await h.flush();
    await h.advance(IDLE_RULE_MS - 1);
    expect(h.store.get('s1')?.status).toBe('working');
    await h.advance(1);
    expect(h.store.get('s1')).toMatchObject({ status: 'idle', annotation: STALE_ANNOTATION });
  });

  it('stays working while the pane output keeps changing', async () => {
    let activity = 100;
    const h = harness({ activity: () => activity });
    h.monitor.started('s1', 'claude-code');
    h.monitor.onHook('s1', 'claude', 'PreToolUse', {});
    await h.flush();
    // Baseline 100 is read at the hook; output changes to 200 before the first check.
    activity = 200;
    await h.advance(IDLE_RULE_MS);
    expect(h.store.get('s1')?.status).toBe('working');
    // Unchanged since the last check (200) for a full period → idle.
    await h.advance(IDLE_RULE_MS);
    expect(h.store.get('s1')).toMatchObject({ status: 'idle', annotation: STALE_ANNOTATION });
  });

  it('restarts the 60 s wait at every hook event', async () => {
    const h = harness({ activity: () => 100 });
    h.monitor.started('s1', 'claude-code');
    h.monitor.onHook('s1', 'claude', 'UserPromptSubmit', {});
    await h.flush();
    await h.advance(45_000);
    h.monitor.onHook('s1', 'claude', 'PreToolUse', {});
    await h.flush();
    await h.advance(45_000);
    expect(h.store.get('s1')?.status).toBe('working');
    await h.advance(15_000);
    expect(h.store.get('s1')).toMatchObject({ status: 'idle', annotation: STALE_ANNOTATION });
  });

  it('a stale baseline read that resolves after a newer hook does not arm a timer', async () => {
    // Each read stays pending until the test resolves it; reads are resolved in the order they were started.
    const resolvers: Array<(value: number | null) => void> = [];
    let reads = 0;
    const h = harness({
      // The first two reads stay pending; later reads (the idle check itself) answer at once with an unchanged 100.
      activityRead: () => {
        reads += 1;
        if (reads > 2) return Promise.resolve(100);
        return new Promise<number | null>((resolve) => resolvers.push(resolve));
      },
    });
    h.monitor.started('s1', 'claude-code');
    h.monitor.onHook('s1', 'claude', 'UserPromptSubmit', {}); // read #1 pending
    await h.advance(30_000);
    h.monitor.onHook('s1', 'claude', 'PreToolUse', {}); // read #2 pending; read #1 is now stale
    resolvers[0]?.(100);
    await h.flush();
    expect(h.timerCount()).toBe(0);
    resolvers[1]?.(100);
    await h.flush();
    // Armed by the newer hook at t=30 s: idle at t=90 s, not at t=60 s.
    await h.advance(IDLE_RULE_MS - 1);
    expect(h.store.get('s1')?.status).toBe('working');
    await h.advance(1);
    expect(h.store.get('s1')).toMatchObject({ status: 'idle', annotation: STALE_ANNOTATION });
  });

  it('clears the annotation on the next hook event', async () => {
    const h = harness({ activity: () => 100 });
    h.monitor.started('s1', 'claude-code');
    h.monitor.onHook('s1', 'claude', 'UserPromptSubmit', {});
    await h.flush();
    await h.advance(IDLE_RULE_MS);
    expect(h.store.get('s1')?.annotation).toBe(STALE_ANNOTATION);
    h.monitor.onHook('s1', 'claude', 'UserPromptSubmit', {});
    expect(h.store.get('s1')).toMatchObject({ status: 'working', annotation: null });
  });

  it('applies the idle rule to a Cursor session (010): working → idle with the stale annotation after 60 s of no hook and no output change', async () => {
    const h = harness({ activity: () => 100 });
    h.monitor.started('s1', 'cursor');
    h.monitor.onHook('s1', 'cursor', 'beforeSubmitPrompt', {});
    await h.flush();
    await h.advance(IDLE_RULE_MS - 1);
    expect(h.store.get('s1')?.status).toBe('working');
    await h.advance(1);
    expect(h.store.get('s1')).toMatchObject({ status: 'idle', annotation: STALE_ANNOTATION });
  });

  it('does not apply the idle rule to omp sessions', async () => {
    const h = harness({ activity: () => 100 });
    h.monitor.started('s1', 'omp');
    h.monitor.onHook('s1', 'omp', 'agent_start', {});
    await h.advance(IDLE_RULE_MS * 3);
    expect(h.store.get('s1')?.status).toBe('working');
  });
});

describe('monitor lifecycle', () => {
  it('maps hook events to status and stops timers when the session ends', async () => {
    const h = harness({ activity: () => 100, pane: LIVE_TRUST_DIALOG });
    h.monitor.started('s1', 'claude-code');
    h.monitor.onHook('s1', 'claude', 'PermissionRequest', {});
    expect(h.store.get('s1')?.status).toBe('needs_input');
    h.monitor.onHook('s1', 'claude', 'Stop', {});
    expect(h.store.get('s1')?.status).toBe('idle');
    h.monitor.onHook('s1', 'claude', 'SessionEnd', {});
    expect(h.store.get('s1')?.status).toBe('exited');
    h.monitor.ended('s1');
    expect(h.timerCount()).toBe(0);
    await h.advance(IDLE_RULE_MS * 2);
    expect(h.store.get('s1')?.status).toBe('exited');
  });

  it('ignores hook events for sessions it does not track', () => {
    const h = harness({});
    h.monitor.onHook('unknown', 'claude', 'UserPromptSubmit', {});
    expect(h.published).toEqual([]);
  });
});

describe('provider carried on the session (009 Q6)', () => {
  it('a started omp session carries the provider it was started with; a new session carries the changed value', () => {
    const h = harness({});
    h.monitor.started('s1', 'omp', 'anthropic');
    expect(h.store.providerOf('s1')).toBe('anthropic');
    h.monitor.ended('s1');
    h.monitor.started('s2', 'omp', 'openai');
    expect(h.store.providerOf('s2')).toBe('openai');
    expect(h.store.providerOf('s1')).toBe('anthropic');
  });

  it('a session started without a provider carries none', () => {
    const h = harness({});
    h.monitor.started('s1', 'claude-code');
    expect(h.store.providerOf('s1')).toBeNull();
  });
});
