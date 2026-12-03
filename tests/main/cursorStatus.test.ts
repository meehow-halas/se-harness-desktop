import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cursorProvider, cursorStatus, harnessStatus } from '../../src/main/status/adapters';
import {
  CURSOR_HOOK_EVENTS,
  CursorHooksFileError,
  cursorHookCommand,
  hasAppEntry,
  planCursorHooksAdd,
  planCursorHooksRemove,
} from '../../src/main/status/cursorHooks';
import {
  CursorCandidateWindow,
  isTestedCursorVersion,
  parseCursorAdapterConfig,
  paneTail,
} from '../../src/main/status/cursorWindow';
import { CURSOR_TRUST_ANNOTATION, StatusMonitor } from '../../src/main/status/monitor';
import { POSSIBLE_WAITING_ANNOTATION, SessionStatusStore, type StatusChange } from '../../src/main/status/store';

const repo = join(__dirname, '../..');
const configText = readFileSync(join(repo, 'resources/adapters/cursor.json'), 'utf8');
const config = parseCursorAdapterConfig(configText);
const approvalFixture = readFileSync(join(__dirname, 'fixtures/cursor/2026.11.22-e9042b2.approval.txt'), 'utf8');
const approvalFixture2 = readFileSync(join(__dirname, 'fixtures/cursor/2026.12.02-5c6ebdc.approval.txt'), 'utf8');

const entry = (event: string) => ({ command: cursorHookCommand(event as (typeof CURSOR_HOOK_EVENTS)[number]) });

describe('Cursor hooks.json merge and removal (010)', () => {
  it('a new file gets one app entry per event with harness cursor', () => {
    const plan = planCursorHooksAdd(null);
    expect(plan.kind).toBe('create');
    const parsed = JSON.parse(plan.text) as { hooks: Record<string, Array<{ command: string }>> };
    expect(Object.keys(parsed.hooks).sort()).toEqual([...CURSOR_HOOK_EVENTS].sort());
    for (const event of CURSOR_HOOK_EVENTS) {
      expect(parsed.hooks[event]).toEqual([{ command: cursorHookCommand(event) }]);
      expect(parsed.hooks[event][0].command).toContain(`"$SEHD_HOOK" cursor ${event}`);
    }
  });

  it('merge keeps unrelated entries and their values, and adds only missing app entries', () => {
    const existing = JSON.stringify({
      version: 1,
      hooks: {
        stop: [{ command: 'notify-me' }],
        beforeSubmitPrompt: [entry('beforeSubmitPrompt')],
      },
    });
    const plan = planCursorHooksAdd(existing);
    expect(plan.kind).toBe('merge');
    const parsed = JSON.parse(plan.text) as { hooks: Record<string, Array<{ command: string }>> };
    expect(parsed.hooks.stop).toEqual([{ command: 'notify-me' }, entry('stop')]);
    expect(parsed.hooks.beforeSubmitPrompt).toEqual([entry('beforeSubmitPrompt')]);
    expect(plan.changedEvents).not.toContain('beforeSubmitPrompt');
    expect(plan.changedEvents).toContain('sessionStart');
  });

  it('merge leaves unrelated entries byte-identical (no re-serialization)', () => {
    const existing =
      '{\n    "hooks":{"stop":[ {"command":"notify-me",  "timeout" : 5 } ],"custom":  [1.50, "x"]},\n' +
      '  "other": {"keep":true}\n}\n';
    const plan = planCursorHooksAdd(existing);
    expect(plan.kind).toBe('merge');
    expect(plan.text.startsWith('{\n    "hooks":{"stop":[ {"command":"notify-me",  "timeout" : 5 }')).toBe(true);
    expect(plan.text).toContain('"custom":  [1.50, "x"]');
    expect(plan.text).toContain('  "other": {"keep":true}');
    expect(plan.text).toContain(JSON.stringify(cursorHookCommand('stop')));
    expect(JSON.parse(plan.text).other).toEqual({ keep: true });
  });

  it('merge adds the hooks object and version when the file has neither', () => {
    const plan = planCursorHooksAdd('{\n  "name": "x"\n}\n');
    expect(plan.kind).toBe('merge');
    expect(plan.text.startsWith('{\n  "name": "x",\n')).toBe(true);
    const parsed = JSON.parse(plan.text) as { version: number; name: string; hooks: Record<string, unknown> };
    expect(parsed.name).toBe('x');
    expect(parsed.version).toBe(1);
    expect(Object.keys(parsed.hooks).sort()).toEqual([...CURSOR_HOOK_EVENTS].sort());
  });

  it('merge diff shows real file text with at most two context lines around each change', () => {
    const existing = '{\n  "version": 1,\n  "hooks": {\n    "stop": [\n      {"command": "notify-me"}\n    ]\n  }\n}\n';
    const plan = planCursorHooksAdd(existing);
    const added = plan.diff.filter((l) => l.mark === '+');
    expect(added.length).toBeGreaterThan(0);
    for (const line of added) expect(plan.text).toContain(line.text);
    const context = plan.diff.filter((l) => l.mark === ' ').map((l) => l.text);
    for (const text of context) expect(existing.split('\n')).toContain(text);
    expect(plan.diff.map((l) => l.text)).toContain('      {"command": "notify-me"}');
  });

  it('a file that already has every app entry is unchanged', () => {
    const full = planCursorHooksAdd(null).text;
    const plan = planCursorHooksAdd(full);
    expect(plan.kind).toBe('unchanged');
    expect(plan.changedEvents).toEqual([]);
  });

  it('removal removes only app entries and keeps the others', () => {
    const existing = JSON.stringify({
      version: 1,
      hooks: { stop: [{ command: 'notify-me' }, entry('stop')] },
    });
    const plan = planCursorHooksRemove(existing);
    expect(plan).not.toBeNull();
    const parsed = JSON.parse(plan!.text) as { hooks: Record<string, unknown> };
    expect(parsed.hooks).toEqual({ stop: [{ command: 'notify-me' }] });
    expect(hasAppEntry(plan!.text, 'stop')).toBe(false);
    expect(plan!.text).toContain('"notify-me"');
  });

  it('removal keeps other entries byte-identical', () => {
    const existing = `{\n  "hooks": {\n    "stop": [\n      {"command": "notify-me", "timeout":  5},\n      ${JSON.stringify(entry('stop'))}\n    ]\n  },\n  "other": [1,2]\n}\n`;
    const plan = planCursorHooksRemove(existing);
    expect(plan).not.toBeNull();
    expect(plan!.text).toContain('{"command": "notify-me", "timeout":  5}');
    expect(plan!.text).toContain('"other": [1,2]');
    expect(plan!.text).not.toContain('cursor stop');
  });

  it('removal of a file without app entries plans nothing', () => {
    expect(planCursorHooksRemove('{"version":1,"hooks":{"stop":[{"command":"x"}]}}')).toBeNull();
  });

  it('a command that only looks like the app entry is not treated as ours', () => {
    const lookalike = "sh -c '[ -n \"$SEHD_HOOK\" ] && exec \"$SEHD_HOOK\" cursor stop || echo {} # custom'";
    const existing = JSON.stringify({ hooks: { stop: [{ command: lookalike }] } });
    expect(planCursorHooksAdd(existing).changedEvents).toContain('stop');
    expect(planCursorHooksRemove(existing)).toBeNull();
  });

  it('invalid JSON reports the line and throws without a plan', () => {
    const broken = '{\n  "version": 1,\n  "hooks": {,\n}';
    try {
      planCursorHooksAdd(broken);
      expect.fail('should throw');
    } catch (err) {
      expect(err).toBeInstanceOf(CursorHooksFileError);
      expect((err as CursorHooksFileError).reason).toBe('invalid-json');
    }
  });

  it('an unexpected hooks shape is refused', () => {
    expect(() => planCursorHooksAdd('{"hooks": []}')).toThrow(CursorHooksFileError);
    expect(() => planCursorHooksAdd('{"hooks": {"stop": {}}}')).toThrow(CursorHooksFileError);
  });

  it('caps the diff at 200 lines and reports the total', () => {
    // 220 app entries in one pretty-printed event give a removal diff of several hundred real lines, over the cap.
    const entries = Array.from({ length: 220 }, () => entry('stop'));
    const existing = JSON.stringify({ hooks: { stop: entries } }, null, 2);
    const plan = planCursorHooksRemove(existing);
    expect(plan).not.toBeNull();
    expect(plan!.diff).toHaveLength(200);
    expect(plan!.truncated).toBe(true);
    expect(plan!.totalLines).toBeGreaterThan(200);
  });
});

describe('Cursor event mapping (010)', () => {
  const cases: Array<[string, string | null]> = [
    ['sessionStart', 'starting'],
    ['beforeSubmitPrompt', 'working'],
    ['stop', 'idle'],
    ['sessionEnd', 'exited'],
    ['beforeShellExecution', null],
    ['preToolUse', null],
    ['afterShellExecution', null],
    ['SomethingElse', null],
  ];
  it.each(cases)('%s → %s', (event, expected) => {
    expect(cursorStatus(event, {})).toBe(expected);
    expect(harnessStatus('cursor', event, {})).toBe(expected);
  });

  it('provider comes from the model through the mapping; unknown otherwise', () => {
    const mapping = { 'model-a': 'provider-a' };
    expect(cursorProvider({ model: 'model-a' }, mapping)).toBe('provider-a');
    expect(cursorProvider({ model: 'model-b' }, mapping)).toBe('unknown');
    expect(cursorProvider({}, mapping)).toBe('unknown');
    expect(cursorProvider({ model: 'constructor' }, mapping)).toBe('unknown');
  });
});

describe('Cursor candidate window and matcher (010)', () => {
  it('the 2026.12.02 approval fixture matches inside an open window too', () => {
    const win = new CursorCandidateWindow(config);
    win.onEvent('beforeShellExecution', 1000);
    expect(win.check(approvalFixture2, 1100)).toBe('needs_input');
  });

  it('the approval fixture matches only inside an open window', () => {
    const win = new CursorCandidateWindow(config);
    expect(win.check(approvalFixture, 0)).toBeNull();
    win.onEvent('beforeShellExecution', 1000);
    expect(win.check(approvalFixture, 1100)).toBe('needs_input');
  });

  it('no match after 4 s gives possible waiting; match after that is needs_input', () => {
    const win = new CursorCandidateWindow(config);
    win.onEvent('preToolUse', 0);
    expect(win.check('plain output', 3999)).toBeNull();
    expect(win.check('plain output', 4001)).toBe('possible_waiting');
    expect(win.check(approvalFixture, 4001)).toBe('needs_input');
  });

  it('closing the window stops matching', () => {
    const win = new CursorCandidateWindow(config);
    win.onEvent('beforeShellExecution', 0);
    expect(win.onEvent('afterShellExecution', 10)).toBe(true);
    expect(win.check(approvalFixture, 20)).toBeNull();
  });

  it('a pattern outside the last 20 lines does not match inside a window', () => {
    const win = new CursorCandidateWindow(config);
    win.onEvent('beforeShellExecution', 0);
    const pane = `Run this command?\n${'filler\n'.repeat(25)}`;
    expect(paneTail(pane, 20)).not.toContain('Run this command?');
    expect(win.check(pane, 100)).toBeNull();
  });

  it('the trust dialog pattern is in the config', () => {
    expect(config.trustDialogPatterns.some((p) => p.test('Workspace Trust Required'))).toBe(true);
    expect(config.trustCheckAfterMs).toBe(10000);
  });
});

describe('Cursor tested versions (010)', () => {
  it('ships both starting versions as exact strings', () => {
    expect(config.testedVersions).toEqual(['2026.11.22-e9042b2', '2026.12.01-2cce722', '2026.12.02-5c6ebdc']);
  });

  it('matches only the exact string', () => {
    expect(isTestedCursorVersion('2026.11.22-e9042b2', config.testedVersions)).toBe(true);
    expect(isTestedCursorVersion('2026.11.22-0000000', config.testedVersions)).toBe(false);
    expect(isTestedCursorVersion('2026.11.23-e9042b2', config.testedVersions)).toBe(false);
    expect(isTestedCursorVersion('2026.11.22', config.testedVersions)).toBe(false);
  });
});

// Monitor with a fake clock: timers fire in order when `advance` moves time; pane text is a settable value.
function cursorMonitor(paneRef: { text: string | null; trust?: RegExp[] }) {
  let now = 0;
  let next = 1;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const published: StatusChange[] = [];
  const store = new SessionStatusStore((c) => published.push(c), () => now);
  const monitor = new StatusMonitor({
    store,
    tmuxName: (id) => `seh-${id}`,
    paneText: async () => paneRef.text,
    windowActivity: async () => 1,
    trust: { cursor: { patterns: config.trustDialogPatterns, afterMs: config.trustCheckAfterMs } },
    cursor: config,
    now: () => now,
    setTimer: (fn, ms) => {
      const handle = next++;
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
  return { monitor, store, advance, flush };
}

describe('Cursor status in the monitor (010)', () => {
  it('a candidate window with an approval prompt turns working into needs_input and back after the answer', async () => {
    const pane = { text: 'plain output' as string | null };
    const h = cursorMonitor(pane);
    h.monitor.started('s1', 'cursor-agent');
    h.monitor.onHook('s1', 'cursor', 'beforeSubmitPrompt', {});
    h.monitor.onHook('s1', 'cursor', 'beforeShellExecution', {});
    pane.text = approvalFixture;
    await h.advance(500);
    expect(h.store.get('s1')?.status).toBe('needs_input');
    expect(h.store.get('s1')?.annotation).toBeNull();
    pane.text = 'output after answer';
    await h.advance(500);
    expect(h.store.get('s1')?.status).toBe('working');
    h.monitor.onHook('s1', 'cursor', 'afterShellExecution', {});
    h.monitor.onHook('s1', 'cursor', 'stop', {});
    expect(h.store.get('s1')?.status).toBe('idle');
  });

  it('text matching a pattern outside a candidate window changes nothing', async () => {
    const pane = { text: approvalFixture as string | null };
    const h = cursorMonitor(pane);
    h.monitor.started('s1', 'cursor-agent');
    h.monitor.onHook('s1', 'cursor', 'beforeSubmitPrompt', {});
    await h.advance(5000);
    expect(h.store.get('s1')?.status).toBe('working');
    expect(h.store.get('s1')?.annotation).toBeNull();
  });

  it('a window open more than 4 s without a match shows the possible-waiting variant', async () => {
    const pane = { text: 'plain output' as string | null };
    const h = cursorMonitor(pane);
    h.monitor.started('s1', 'cursor-agent');
    h.monitor.onHook('s1', 'cursor', 'beforeSubmitPrompt', {});
    h.monitor.onHook('s1', 'cursor', 'preToolUse', {});
    await h.advance(3900);
    expect(h.store.get('s1')?.status).toBe('working');
    await h.advance(1000);
    expect(h.store.get('s1')).toMatchObject({ status: 'needs_input', annotation: POSSIBLE_WAITING_ANNOTATION });
  });

  it('a Cursor session still at its workspace trust prompt after 10 s is needs_input with the trust reason', async () => {
    const pane = { text: 'Workspace Trust Required\nTrust this folder?' as string | null };
    const h = cursorMonitor(pane);
    h.monitor.started('s1', 'cursor-agent');
    await h.advance(10_000);
    expect(h.store.get('s1')).toMatchObject({ status: 'needs_input', annotation: CURSOR_TRUST_ANNOTATION });
  });

  it('a Cursor session that started cleanly stays starting after 10 s with no trust text', async () => {
    const pane = { text: 'ready' as string | null };
    const h = cursorMonitor(pane);
    h.monitor.started('s1', 'cursor-agent');
    await h.advance(10_000);
    expect(h.store.get('s1')?.status).toBe('starting');
  });
});
