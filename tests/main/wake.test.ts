import { readFileSync } from "node:fs";
import { join } from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { WakeEvent } from '../../src/main/orchestration/commands';
import { RESTART_STATUS } from '../../src/main/orchestration/commands';
import {
  BATCH_MS,
  PasteSubmitError,
  RETRY_MS,
  WakeEngine,
  inputLineEmpty,
  pasteInto,
  parseInputClassifier,
  parseInputPattern,
  visiblePaneText,
  wakeMessage,
  type WakePorts,
} from '../../src/main/orchestration/wake';
import type { SessionStatus } from '../../src/main/status/adapters';
import { TmuxServer } from '../../src/main/sessions/tmuxServer';

// The wake engine against in-memory ports (016): the queue, statuses and pane state are set by the test. Timers are
// faked; the batching window and the retry are the real constants.

interface Fake {
  ports: WakePorts;
  queue: Map<string, WakeEvent[]>;
  statuses: Map<string, SessionStatus>;
  prompts: Map<string, string>;
  pastes: { id: string; text: string }[];
  state: { empty: boolean; running: boolean; failPaste: boolean; submitFails: boolean };
}

function fake(): Fake {
  const queue = new Map<string, WakeEvent[]>();
  const statuses = new Map<string, SessionStatus>();
  const prompts = new Map<string, string>();
  const pastes: { id: string; text: string }[] = [];
  const state = { empty: true, running: true, failPaste: false, submitFails: false };
  const ports: WakePorts = {
    pending: (id) => [...(queue.get(id) ?? [])],
    take: (id) => {
      const events = queue.get(id) ?? [];
      queue.delete(id);
      return events;
    },
    requeue: (id, events) => queue.set(id, [...events, ...(queue.get(id) ?? [])]),
    orchestratorOf: (id) => (id.startsWith('child') ? 'orch' : null),
    statusOf: (id) => statuses.get(id) ?? null,
    isRunning: () => state.running,
    inputLineEmpty: async () => state.empty,
    takePendingPrompt: (id) => {
      const prompt = prompts.get(id) ?? null;
      prompts.delete(id);
      return prompt;
    },
    restorePendingPrompt: (id, prompt) => prompts.set(id, prompt),
    paste: async (id, text) => {
      if (state.failPaste) throw new Error('pane gone');
      if (state.submitFails) {
        pastes.push({ id, text });
        throw new PasteSubmitError('Enter refused');
      }
      pastes.push({ id, text });
    },
  };
  return { ports, queue, statuses, prompts, pastes, state };
}

function event(child: string, status: string, exit: number | null = null): WakeEvent {
  return { child, name: `name ${child}`, status, exit_code: exit };
}

// Lets pending promises and fake timers run for `ms`.
async function elapse(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms);
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('wake delivery (016)', () => {
  it('pastes the queued events as one line after the batching window, when idle and empty', async () => {
    const f = fake();
    const engine = new WakeEngine(f.ports);
    f.statuses.set('orch', 'idle');
    f.queue.set('orch', [event('child-a', 'idle'), event('child-b', 'error', 3)]);
    engine.poke('orch');
    await elapse(BATCH_MS - 1);
    expect(f.pastes).toEqual([]);
    await elapse(1);
    expect(f.pastes).toEqual([
      { id: 'orch', text: '[sehd] name child-a (child-a) is idle; name child-b (child-b) is error, exit code 3. See sehd session list.' },
    ]);
    expect(f.queue.get('orch')).toBeUndefined();
  });

  it('pastes nothing while the orchestrator is working, and delivers when it becomes idle', async () => {
    const f = fake();
    const engine = new WakeEngine(f.ports);
    f.statuses.set('orch', 'working');
    f.queue.set('orch', [event('child-a', 'idle')]);
    engine.poke('orch');
    await elapse(BATCH_MS * 3);
    expect(f.pastes).toEqual([]);
    f.statuses.set('orch', 'idle');
    engine.statusChanged('orch', 'idle');
    await elapse(BATCH_MS);
    expect(f.pastes.map((p) => p.id)).toEqual(['orch']);
  });

  it('pastes nothing while the input line is not empty, and retries', async () => {
    const f = fake();
    const engine = new WakeEngine(f.ports);
    f.statuses.set('orch', 'idle');
    f.state.empty = false;
    f.queue.set('orch', [event('child-a', 'idle')]);
    engine.poke('orch');
    await elapse(RETRY_MS * 2 + BATCH_MS);
    expect(f.pastes).toEqual([]);
    f.state.empty = true;
    await elapse(RETRY_MS + BATCH_MS);
    expect(f.pastes).toHaveLength(1);
  });

  it('events taken by a wait are not pasted', async () => {
    const f = fake();
    const engine = new WakeEngine(f.ports);
    f.statuses.set('orch', 'idle');
    f.queue.set('orch', [event('child-a', 'idle')]);
    engine.poke('orch');
    f.ports.take('orch');
    await elapse(BATCH_MS * 2);
    expect(f.pastes).toEqual([]);
  });

  it('a paste that fails keeps the events queued and retries them later', async () => {
    const f = fake();
    const engine = new WakeEngine(f.ports);
    f.statuses.set('orch', 'idle');
    f.state.failPaste = true;
    f.queue.set('orch', [event('child-a', 'idle')]);
    engine.poke('orch');
    await elapse(BATCH_MS);
    expect(f.queue.get('orch')).toHaveLength(1);
    f.state.failPaste = false;
    await elapse(RETRY_MS + BATCH_MS);
    expect(f.pastes).toHaveLength(1);
    expect(f.queue.get('orch')).toBeUndefined();
  });

  it('a dropped orchestrator gets no paste, even when a batch was armed', async () => {
    const f = fake();
    const engine = new WakeEngine(f.ports);
    f.statuses.set('orch', 'idle');
    f.queue.set('orch', [event('child-a', 'idle')]);
    engine.poke('orch');
    engine.drop('orch');
    await elapse(BATCH_MS * 3);
    expect(f.pastes).toEqual([]);
  });

  it('a send whose Enter failed is not queued again and is not pasted twice', async () => {
    const f = fake();
    const engine = new WakeEngine(f.ports);
    f.state.submitFails = true;
    f.queue.set('orch', [event('child-a', 'idle')]);
    await engine.sendNow('orch');
    expect(f.pastes).toHaveLength(1);
    expect(f.queue.get('orch')).toBeUndefined();
  });

  it('a child prompt whose Enter failed is not restored for a second paste', async () => {
    const f = fake();
    const engine = new WakeEngine(f.ports);
    f.state.submitFails = true;
    f.prompts.set('child-1', 'fix the bug');
    engine.statusChanged('child-1', 'idle');
    await vi.advanceTimersByTimeAsync(0);
    expect(f.pastes).toHaveLength(1);
    expect(f.prompts.has('child-1')).toBe(false);
  });

  it('after drop, child events are not delivered and Send now is refused', async () => {
    const f = fake();
    const engine = new WakeEngine(f.ports);
    engine.drop('orch');
    f.statuses.set('orch', 'idle');
    f.state.running = false;
    f.queue.set('orch', [event('child-a', 'idle')]);
    engine.statusChanged('child-a', 'idle');
    await elapse(BATCH_MS * 2);
    expect(f.pastes).toEqual([]);
    await expect(engine.sendNow('orch')).rejects.toThrow('not running');
  });

  it('a child that is not running gets no paste', async () => {
    const f = fake();
    const engine = new WakeEngine(f.ports);
    f.statuses.set('orch', 'idle');
    f.state.running = false;
    f.queue.set('orch', [event('child-a', 'idle')]);
    engine.poke('orch');
    await elapse(BATCH_MS * 3);
    expect(f.pastes).toEqual([]);
  });
});

describe('Send now (016 D6)', () => {
  it('pastes at once, without the idle check, when the input line is empty', async () => {
    const f = fake();
    const engine = new WakeEngine(f.ports);
    f.statuses.set('orch', 'working');
    f.state.empty = true;
    f.queue.set('orch', [event('child-a', 'idle')]);
    await engine.sendNow('orch');
    expect(f.pastes.map((p) => p.id)).toEqual(['orch']);
    expect(f.queue.get('orch')).toBeUndefined();
  });

  it('is refused while the input line holds text: nothing is pasted and the events stay queued', async () => {
    const f = fake();
    const engine = new WakeEngine(f.ports);
    f.statuses.set('orch', 'idle');
    f.state.empty = false;
    f.queue.set('orch', [event('child-a', 'idle')]);
    await expect(engine.sendNow('orch')).rejects.toThrow('the input line has text');
    expect(f.pastes).toEqual([]);
    expect(f.queue.get('orch')).toHaveLength(1);
  });

  it('a failed send keeps the events queued and reports the reason', async () => {
    const f = fake();
    const engine = new WakeEngine(f.ports);
    f.state.failPaste = true;
    f.queue.set('orch', [event('child-a', 'idle')]);
    await expect(engine.sendNow('orch')).rejects.toThrow('pane gone');
    expect(f.queue.get('orch')).toHaveLength(1);
  });
});

describe('child first prompt and restart (016)', () => {
  it('pastes a child prompt once, when the child first gets idle', async () => {
    const f = fake();
    const engine = new WakeEngine(f.ports);
    f.prompts.set('child-1', 'fix the bug');
    engine.statusChanged('child-1', 'idle');
    await vi.advanceTimersByTimeAsync(0);
    engine.statusChanged('child-1', 'idle');
    await vi.advanceTimersByTimeAsync(0);
    expect(f.pastes).toEqual([{ id: 'child-1', text: 'fix the bug' }]);
  });

  it('a restart event is one message naming the restart', async () => {
    const f = fake();
    const engine = new WakeEngine(f.ports);
    f.statuses.set('orch', 'idle');
    f.queue.set('orch', [{ child: '', name: '', status: RESTART_STATUS, exit_code: null }]);
    engine.poke('orch');
    await elapse(BATCH_MS);
    expect(f.pastes[0]?.text).toBe(
      '[sehd] the app restarted; children that were running are still running. See sehd session list.',
    );
  });
});

describe('wake message and input line (016)', () => {
  it('keeps the message on one line, with control characters in names replaced', () => {
    const text = wakeMessage([{ child: 'c1', name: 'two\nlines\tand\u0001bell', status: 'idle', exit_code: null }]);
    expect(text).toBe('[sehd] two lines and bell (c1) is idle. See sehd session list.');
    expect(text.includes('\n')).toBe(false);
  });

  it('names the exit code of an exited child', () => {
    expect(wakeMessage([{ child: 'c2', name: 'x', status: 'exited', exit_code: 7 }])).toBe(
      '[sehd] x (c2) is exited, exit code 7. See sehd session list.',
    );
  });

  it('an unclassified input line counts as not empty', () => {
    expect(inputLineEmpty('> \n', null)).toBe(false);
  });

  it('the input line is the last non-empty pane line; trailing blank lines are ignored', () => {
    const pattern = /^> ?$/;
    expect(inputLineEmpty('output\n> \n\n\n', pattern)).toBe(true);
    expect(inputLineEmpty('output\n> typed text\n', pattern)).toBe(false);
    expect(inputLineEmpty('', pattern)).toBe(false);
  });

  it('a dim prompt suggestion after the input prompt leaves the input empty', () => {
    // The bytes capture-pane -e gives for Claude Code's idle input with a suggestion (seen in a live check).
    const pane = '\x1b[39m❯ \x1b[2mrun sehd session wait --timeout 120\x1b[0m\n';
    const pattern = parseInputPattern('{"inputEmptyPattern": "^❯\\\\s*(Try \\".*\\")?$"}');
    expect(inputLineEmpty(visiblePaneText(pane), pattern)).toBe(true);
  });

  it('the omp input line stays empty when its thinking-effort hint is cut by a narrow pane (016 live check)', () => {
    // Seen live: the pane was narrow, so the hint was cut to "⇧⇥" and the full-hint pattern counted the input as typed.
    const pattern = parseInputPattern(readFileSync(join(__dirname, '../../resources/adapters/omp.json'), 'utf8'));
    expect(inputLineEmpty('❯ ⇧⇥ \n', pattern)).toBe(true);
    expect(inputLineEmpty('❯ ⇧⇥ to change thinking effort\n', pattern)).toBe(true);
    expect(inputLineEmpty('❯\n', pattern)).toBe(true);
    expect(inputLineEmpty('❯ szkic\n', pattern)).toBe(false);
    expect(inputLineEmpty('❯ szkic ⇧⇥\n', pattern)).toBe(false);
  });

  it('typed text in the input line is not dim, so the input is not empty', () => {
    const pattern = /^❯\s*(Try ".*")?$/;
    expect(inputLineEmpty(visiblePaneText('\x1b[39m❯ \x1b[39mtyped\x1b[0m\n'), pattern)).toBe(false);
    expect(inputLineEmpty(visiblePaneText('\x1b[2mdim\x1b[22m typed\n'), /^❯ typed$/)).toBe(false);
    expect(visiblePaneText('\x1b[2mdim\x1b[22m typed\n')).toBe(' typed\n');
  });

  it('a dim run left open on one line does not hide the lines after it (the omp input line was lost this way)', () => {
    // Seen live (016 wake, omp): the pane had SGR 2 at its start with no reset, so the input line below was dropped.
    expect(visiblePaneText('\x1b[2mhint\n❯ \n')).toBe('\n❯ \n');
    expect(inputLineEmpty(visiblePaneText('\x1b[2mhint\n❯\n'), /^❯$/)).toBe(true);
  });

  it('a truecolour sequence is not read as dim: typed text in a 38;2;r;g;b colour stays visible (016 live check)', () => {
    // Seen live: the omp input line was drawn with 38;2;229;229;231 and its "2" turned dim on, so the draft vanished
    // and the wake events were pasted into it.
    const pattern = parseInputPattern(readFileSync(join(__dirname, '../../resources/adapters/omp.json'), 'utf8'));
    expect(visiblePaneText('\x1b[38;2;229;229;231mszkic\x1b[39m\n')).toBe('szkic\n');
    expect(inputLineEmpty(visiblePaneText('\x1b[39m❯ \x1b[38;2;229;229;231mszkic dziewięć\x1b[39m\n'), pattern)).toBe(false);
    expect(visiblePaneText('\x1b[48;2;1;2;3mx\x1b[49my\n')).toBe('xy\n');
    expect(visiblePaneText('\x1b[38;5;2mx\x1b[39my\n')).toBe('xy\n');
    expect(visiblePaneText('\x1b[38;2;1;2;3m\x1b[2mdim\x1b[22mtext\n')).toBe('text\n');
  });

  it('dim ends with a reset (0) or an intensity reset (22); other attributes do not end it', () => {
    expect(visiblePaneText('\x1b[2ma\x1b[0mb')).toBe('b');
    expect(visiblePaneText('\x1b[2ma\x1b[22mb')).toBe('b');
    expect(visiblePaneText('\x1b[2ma\x1b[1mb')).toBe('');
    expect(visiblePaneText('\x1b[1;2mx\x1b[39my')).toBe('');
  });

  it('reads inputEmptyPattern from an adapter config, null when absent', () => {
    expect(parseInputPattern('{"inputEmptyPattern": "^> $"}')?.source).toBe('^> $');
    expect(parseInputPattern('{"inputEmptyPattern": null}')).toBeNull();
    expect(parseInputPattern('{"other": 1}')).toBeNull();
  });
});

describe('paste into a real pane (016)', () => {
  const socket = `seh-wake-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
  const tmux = new TmuxServer(socket);

  afterAll(async () => {
    await tmux.run(['kill-server']);
  });

  it('a paste that fails deletes its buffer and is not reported as a submit error', async () => {
    vi.useRealTimers();
    let caught: unknown = null;
    try {
      await pasteInto(tmux, 'seh-no-such-session', 'text that is never pasted');
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(Error);
    expect(caught).not.toBeInstanceOf(PasteSubmitError);
    const buffers = await tmux.run(['list-buffers', '-F', '#{buffer_name}']);
    expect(buffers.stdout).not.toContain('seh-wake-');
  }, 20_000);

  it('the pasted text arrives as typed input, followed by Enter', async () => {
    vi.useRealTimers();
    const name = 'seh-wake-real';
    await tmux.createSession({
      name,
      cols: 200,
      rows: 24,
      cwd: process.cwd(),
      command: 'cat',
      serverOptions: [],
      hooks: [],
      env: {},
    });
    const text = '[sehd] alpha (c1) is idle; beta (c2) is error, exit code 3. See sehd session list.';
    await pasteInto(tmux, name, text);
    let screen = '';
    for (let i = 0; i < 50 && !screen.includes(text); i++) {
      screen = await tmux.exec(['capture-pane', '-p', '-t', `=${name}:`]);
      if (!screen.includes(text)) await new Promise((r) => setTimeout(r, 100));
    }
    expect(screen).toContain(text);
  }, 20_000);
});

describe('cursor input line with keepDimText (016 wake)', () => {
  // The cursor adapter file as the app reads it (resources/adapters/cursor.json).
  const cursorConfig = JSON.stringify(
    JSON.parse(readFileSync('resources/adapters/cursor.json', 'utf8')),
  );

  it('the whole idle input line is dim (placeholder): the input counts as empty', () => {
    // The bytes capture-pane -e gave for an idle Cursor Agent orchestrator (live check, 2026-12-03).
    const pane = '  {"id":"x"}\n   \n \x1b[48;2;18;18;18m\x1b[2m→ Add a follow-up\x1b[0m\x1b[48;2;18;18;18m   \x1b[49m\n';
    const classifier = parseInputClassifier(cursorConfig);
    expect(classifier.keepDim).toBe(true);
    expect(inputLineEmpty(visiblePaneText(pane, classifier.keepDim), classifier.pattern)).toBe(true);
  });

  it('the typed text in the same line is not empty', () => {
    const pane = '\x1b[48;2;18;18;18m→ typed text\x1b[0m\n';
    const classifier = parseInputClassifier(cursorConfig);
    expect(inputLineEmpty(visiblePaneText(pane, classifier.keepDim), classifier.pattern)).toBe(false);
  });

  it('without keepDimText the dim placeholder is dropped and the input is not classified empty', () => {
    const pane = '\x1b[2m→ Add a follow-up\x1b[0m\n';
    const pattern = parseInputPattern(cursorConfig);
    expect(inputLineEmpty(visiblePaneText(pane), pattern)).toBe(false);
  });

  it('keepDimText defaults to false when absent', () => {
    expect(parseInputClassifier('{"inputEmptyPattern": "^> $"}')).toEqual({ pattern: /^> $/, keepDim: false });
  });
});
