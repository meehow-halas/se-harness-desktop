import { execFileSync } from 'node:child_process';
import { afterAll, describe, expect, it } from 'vitest';
import { parseTmuxVersion, TmuxServer } from '../../src/main/sessions/tmuxServer';
import { tmuxScrollbarStyle } from '../../src/shared/theme';

// Real tmux: a started session's server shows pane scrollbars where tmux knows the option (3.6+), and a session still
// starts where it does not.
const socket = `seh-scroll-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;

function tmuxVersion(): number | null {
  try {
    const out = execFileSync('tmux', ['-V'], { encoding: 'utf8' });
    const m = /(\d+)\.(\d+)/.exec(out);
    return m ? Number(m[1]) + Number(m[2]) / 100 : null;
  } catch {
    return null;
  }
}

const version = tmuxVersion();

afterAll(async () => {
  await new TmuxServer(socket).run(['kill-server']);
});

describe.skipIf(version === null)('pane scrollbars', () => {
  it('starts the session and turns pane scrollbars on when tmux supports them', async () => {
    const tmux = new TmuxServer(socket);
    await tmux.createSession({ name: 'scroll-a', cols: 80, rows: 24, cwd: process.cwd(), command: 'sleep 30', serverOptions: [], hooks: [] });
    expect(await tmux.hasSession('scroll-a')).toBe(true);
    if ((version ?? 0) < 3.06) return;
    expect((await tmux.run(['show-options', '-gv', 'pane-scrollbars'])).stdout.trim()).toBe('on');
  });

  it('turns pane scrollbars on for a server that was already running', async () => {
    const tmux = new TmuxServer(socket);
    await tmux.createSession({ name: 'scroll-b', cols: 80, rows: 24, cwd: process.cwd(), command: 'sleep 30', serverOptions: [], hooks: [] });
    await tmux.run(['set-option', '-g', 'pane-scrollbars', 'off']);
    await tmux.applyNewerOptions();
    if ((version ?? 0) < 3.06) return;
    expect((await tmux.run(['show-options', '-gv', 'pane-scrollbars'])).stdout.trim()).toBe('on');
  });
});

describe.skipIf(version === null || version < 3.06)('scrollbar colours', () => {
  const style = async (tmux: TmuxServer): Promise<string> => (await tmux.run(['show-options', '-gv', 'pane-scrollbars-style'])).stdout.trim();

  it('a server started after the theme was set takes its scrollbar colours', async () => {
    const own = `${socket}-c`;
    const tmux = new TmuxServer(own);
    try {
      await tmux.setScrollbarStyle(tmuxScrollbarStyle('light'));
      await tmux.createSession({ name: 'scroll-c', cols: 80, rows: 24, cwd: process.cwd(), command: 'sleep 30', serverOptions: [], hooks: [] });
      expect(await style(tmux)).toContain('bg=#e3e3e3');
      expect(await style(tmux)).toContain('fg=#bdbdbd');
    } finally {
      await tmux.run(['kill-server']);
    }
  });

  it('a theme change recolours the scrollbars of a running server', async () => {
    const tmux = new TmuxServer(socket);
    await tmux.createSession({ name: 'scroll-d', cols: 80, rows: 24, cwd: process.cwd(), command: 'sleep 30', serverOptions: [], hooks: [] });
    await tmux.setScrollbarStyle(tmuxScrollbarStyle('light'));
    expect(await style(tmux)).toContain('bg=#e3e3e3');
    await tmux.setScrollbarStyle(tmuxScrollbarStyle('dark'));
    expect(await style(tmux)).toContain('bg=themedarkgrey');
  });
});

describe('tmuxScrollbarStyle', () => {
  it('gives the light theme a track and a darker slider, and keeps one column with no padding in both', () => {
    expect(tmuxScrollbarStyle('light')).toBe('bg=#e3e3e3,fg=#bdbdbd,width=1,pad=0');
    expect(tmuxScrollbarStyle('dark')).toBe('bg=themedarkgrey,fg=themelightgrey,width=1,pad=0');
  });
});

describe('parseTmuxVersion', () => {
  it('reads major and minor, so 3.10 is above 3.6', () => {
    expect(parseTmuxVersion('tmux 3.8\n')).toBe(3.08);
    expect(parseTmuxVersion('tmux 3.6a')).toBe(3.06);
    expect(parseTmuxVersion('tmux next-3.7')).toBe(3.07);
    expect((parseTmuxVersion('tmux 3.5a') ?? 99) < 3.06).toBe(true);
    expect((parseTmuxVersion('tmux 3.10') ?? 0) > 3.06).toBe(true);
    expect(parseTmuxVersion('tmux master')).toBeNull();
  });
});
