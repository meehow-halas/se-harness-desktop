import os from 'node:os';
import { afterAll, describe, expect, it } from 'vitest';
import { TmuxServer } from '../../src/main/sessions/tmuxServer';

// Real tmux on a throwaway socket: the session variables reach the harness process, and the token is not in the
// command string tmux records for the pane (008: never in command arguments).
const socket = `seh-statusenv-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
const tmux = new TmuxServer(socket);

afterAll(async () => {
  await tmux.run(['kill-server']);
});

describe('session status variables on real tmux (008)', () => {
  it('the variables reach the pane process and the command string does not contain the token', async () => {
    const name = 'seh-statusenv-real';
    const token = 'f00dfacefeedbeef0123456789abcdef0123456789abcdef0123456789abcdef';
    await tmux.createSession({
      name,
      cols: 200,
      rows: 24,
      cwd: os.tmpdir(),
      command: `sh -c 'printf "GOT=%s|%s\\n" "$SEHD_TOKEN" "$SEHD_SOCKET"; sleep 30'`,
      serverOptions: [{ scope: 'global', key: 'status', value: 'off' }],
      hooks: [],
      env: { SEHD_TOKEN: token, SEHD_SOCKET: '/tmp/seh-test.sock', SEHD_HOOK: '/tmp/sehd-hook' },
    });
    let screen = '';
    for (let i = 0; i < 50 && !screen.includes('GOT='); i++) {
      screen = (await tmux.run(['capture-pane', '-p', '-t', `=${name}:`])).stdout;
      if (!screen.includes('GOT=')) await new Promise((r) => setTimeout(r, 100));
    }
    expect(screen).toContain(`GOT=${token}|/tmp/seh-test.sock`);
    const command = (await tmux.run(['display', '-p', '-t', `=${name}:`, '#{pane_start_command}'])).stdout;
    expect(command).toContain('sh -c');
    expect(command).not.toContain(token);
  }, 20_000);
});
