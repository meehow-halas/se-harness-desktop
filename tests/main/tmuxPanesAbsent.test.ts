import { writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { TmuxServer } from '../../src/main/sessions/tmuxServer';

// Real tmux on a socket that no server has started: "no server yet" must read as no panes, not as tmux not answering.
const socket = `seh-absent-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;

const savedTmpdir = process.env.TMUX_TMPDIR;
afterEach(() => {
  if (savedTmpdir === undefined) delete process.env.TMUX_TMPDIR;
  else process.env.TMUX_TMPDIR = savedTmpdir;
});

describe('panes() on a tmux server that is not running (shell start, 029)', () => {
  it('returns an empty list when no server has started on the socket', async () => {
    const tmux = new TmuxServer(socket);
    expect(await tmux.panes()).toEqual([]);
    expect(await tmux.serverState()).toBe('absent');
  });

  it('returns null when tmux fails for another reason, so the caller does not treat it as absent', async () => {
    // A regular file where tmux expects its socket directory: tmux fails with an error that is not "no server".
    const blocker = path.join(os.tmpdir(), `seh-absent-blocker-${process.pid}`);
    writeFileSync(blocker, '');
    process.env.TMUX_TMPDIR = blocker;
    const tmux = new TmuxServer(socket);
    expect(await tmux.panes()).toBeNull();
  });
});
