import { afterAll, describe, expect, it } from 'vitest';
import { TmuxServer } from '../../src/main/sessions/tmuxServer';
import { searchHistory } from '../../src/main/sessions/historySearch';

// Real tmux on a throwaway socket. A pane prints 60 numbered rows and waits. The search reads the same capture the app
// reads; the jump is checked on tmux's own copy-mode state, not on the code that sends it.

const socket = `seh-hist-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
const tmux = new TmuxServer(socket);
const NAME = 'seh-history-real';

async function startPane(): Promise<void> {
  await tmux.createSession({
    name: NAME,
    cols: 80,
    rows: 10,
    cwd: '/tmp',
    command: "sh -c 'i=0; while [ $i -lt 60 ]; do echo row-$(printf %02d $i); i=$((i+1)); done; sleep 60'",
    serverOptions: [{ scope: 'global', key: 'status', value: 'off' }],
    hooks: [],
  });
  // Wait until the last row is printed.
  for (let i = 0; i < 100; i++) {
    const text = await tmux.capture(NAME, true);
    if (text.includes('row-59')) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('the pane did not print its rows');
}

describe('history search and jump on real tmux', () => {
  afterAll(async () => {
    await tmux.run(['kill-server']);
  });

  it('finds a line that has scrolled off the screen, with its history number', async () => {
    await startPane();
    const result = searchHistory(await tmux.capture(NAME, true), 'row-42');
    expect(result.total).toBe(1);
    expect(result.matches[0].match).toBe('row-42');
    // Row 42 is the 43rd history line of the capture, numbered from the oldest line.
    const lines = (await tmux.capture(NAME, true)).split('\n');
    expect(lines[result.matches[0].line]).toBe('row-42');
  });

  it('jump puts the wanted line on the top row of the copy view', async () => {
    await tmux.copyModeAt(NAME, 10);
    const mode = await tmux.exec(['display', '-p', '-t', `=${NAME}:`, '#{pane_mode}']);
    expect(mode.trim()).toBe('copy-mode');
    // The copy cursor sits on screen row 9; with the top at line 10 that is line 19.
    const cursorLine = await tmux.exec(['display', '-p', '-t', `=${NAME}:`, '#{copy_cursor_line}']);
    expect(cursorLine.trim()).toBe('row-19');
  }, 15_000);

  it('line 0 puts the oldest history line on the top row', async () => {
    await tmux.copyModeAt(NAME, 0);
    const cursorLine = await tmux.exec(['display', '-p', '-t', `=${NAME}:`, '#{copy_cursor_line}']);
    // Top is line 0, the copy cursor sits on screen row 9: line 9.
    expect(cursorLine.trim()).toBe('row-09');
  });

  it('a line past the history clamps to offset 0, the live screen (no negative offset)', async () => {
    await tmux.copyModeAt(NAME, 100_000);
    // Offset 0 is the live bottom: copy-mode stays, at scroll position 0, and the line is on the visible screen.
    const scroll = await tmux.exec(['display', '-p', '-t', `=${NAME}:`, '#{scroll_position}']);
    expect(scroll.trim()).toBe('0');
    const screen = await tmux.capture(NAME, false);
    expect(screen).toContain('row-59');
  });
});

// An ended session keeps its dead pane (remain-on-exit, 005): search and jump still work there (006 D14, D17).
describe('history on a dead pane', () => {
  const DEAD = 'seh-history-dead';
  // Its own socket: the block above has just killed its server, and a client that connects while that server is still
  // going down fails ("tmux could not start session", seen on a loaded arm64 runner).
  const tmux = new TmuxServer(`${socket}-dead`);

  afterAll(async () => {
    await tmux.run(['kill-server']);
  });

  it('is searchable and jumpable after the process exited', async () => {
    await tmux.createSession({
      name: DEAD,
      cols: 80,
      rows: 10,
      cwd: '/tmp',
      command: "sh -c 'echo dead-row-a; echo dead-row-b; exit 3'",
      serverOptions: [
        { scope: 'global', key: 'remain-on-exit', value: 'on' },
        { scope: 'global', key: 'status', value: 'off' },
      ],
      hooks: [],
    });
    for (let i = 0; i < 100; i++) {
      const dead = await tmux.exec(['display', '-p', '-t', `=${DEAD}:`, '#{pane_dead}']);
      if (dead.trim() === '1') break;
      await new Promise((r) => setTimeout(r, 50));
    }
    const result = searchHistory(await tmux.capture(DEAD, true), 'dead-row');
    expect(result.total).toBe(2);
    await tmux.copyModeAt(DEAD, result.matches[1].line);
    const mode = await tmux.exec(['display', '-p', '-t', `=${DEAD}:`, '#{pane_mode}']);
    expect(mode.trim()).toBe('copy-mode');
  }, 15_000);
});
