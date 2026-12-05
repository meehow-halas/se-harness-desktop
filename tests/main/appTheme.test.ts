import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as pty from 'node-pty';
import { afterAll, describe, expect, it } from 'vitest';
import { AppTheme, type NativeThemePort } from '../../src/main/appTheme';
import { AttachManager } from '../../src/main/sessions/attach';
import { TmuxServer } from '../../src/main/sessions/tmuxServer';
import { claudeSettingsJson, harnessHookArgs } from '../../src/main/status/harnessArgs';
import { THEME_COLOURS, THEME_KEY, colourSchemeReport, tmuxWindowStyle, type ThemeChoice } from '../../src/shared/theme';

// nativeTheme as Electron behaves: the source decides, System follows the OS, and a change reports `updated`.
function fakeNativeTheme(osDark: boolean) {
  const listeners: Array<() => void> = [];
  let source: ThemeChoice = 'system';
  let os = osDark;
  const emit = () => listeners.forEach((l) => l());
  const port: NativeThemePort & { setOs(dark: boolean): void } = {
    get themeSource() {
      return source;
    },
    set themeSource(next: ThemeChoice) {
      source = next;
      emit();
    },
    get shouldUseDarkColors() {
      return source === 'system' ? os : source === 'dark';
    },
    on: (_event, listener) => listeners.push(listener),
    setOs(dark) {
      os = dark;
      emit();
    },
  };
  return port;
}

function setup(stored: unknown, osDark: boolean) {
  const values: Record<string, unknown> = stored === undefined ? {} : { [THEME_KEY]: stored };
  const native = fakeNativeTheme(osDark);
  const theme = new AppTheme({ nativeTheme: native, settings: { get: (key, fallback) => values[key] ?? fallback } });
  const log: string[] = [];
  const follow = () =>
    theme.follow({
      styleTerminals: async (style) => void log.push(`style ${style}`),
      notifyOpenTerminal: (data) => void log.push(`notify ${JSON.stringify(data)}`),
      paintWindow: (resolved) => void log.push(`paint ${resolved}`),
    });
  return { values, native, theme, log, follow };
}

describe('the app theme (017)', () => {
  it('a fresh install is System and follows the OS', () => {
    const dark = setup(undefined, true);
    expect(dark.native.themeSource).toBe('system');
    expect(dark.theme.resolved()).toBe('dark');
    expect(setup(undefined, false).theme.resolved()).toBe('light');
  });

  it.each([
    ['light', true, 'light'],
    ['dark', false, 'dark'],
    ['purple', true, 'dark'],
  ])('stored %s with a dark OS=%s resolves to %s', (stored, osDark, resolved) => {
    expect(setup(stored, osDark).theme.resolved()).toBe(resolved);
  });

  it('a saved choice applies at once: tmux first, then the open terminal is told', async () => {
    const t = setup(undefined, false);
    t.follow();
    await t.theme.settled();
    t.log.length = 0;
    t.values[THEME_KEY] = 'dark';
    t.theme.reload();
    await t.theme.settled();
    expect(t.log).toEqual(['paint dark', `style ${tmuxWindowStyle('dark')}`, 'notify "\\u001b[?997;1n"']);
  });

  it('with System, an OS change is followed; with Light it is not', async () => {
    const t = setup(undefined, true);
    t.follow();
    await t.theme.settled();
    t.log.length = 0;
    t.native.setOs(false);
    await t.theme.settled();
    expect(t.log).toEqual(['paint light', `style ${tmuxWindowStyle('light')}`, 'notify "\\u001b[?997;2n"']);
    t.values[THEME_KEY] = 'light';
    t.theme.reload();
    t.log.length = 0;
    t.native.setOs(true);
    await t.theme.settled();
    expect(t.log).toEqual([]);
  });

  it('at start the terminals are styled, with no notification', async () => {
    const t = setup('dark', false);
    t.follow();
    await t.theme.settled();
    expect(t.log).toEqual(['paint dark', `style ${tmuxWindowStyle('dark')}`]);
  });

  it('the window style carries the terminal background and foreground of the theme', () => {
    expect(tmuxWindowStyle('light')).toBe(`bg=${THEME_COLOURS.light.termBg},fg=${THEME_COLOURS.light.termFg}`);
    expect(tmuxWindowStyle('dark')).toBe(`bg=${THEME_COLOURS.dark.termBg},fg=${THEME_COLOURS.dark.termFg}`);
  });
});

describe('Claude Code gets the resolved theme in its one --settings JSON (017)', () => {
  const statusLine = { helperPath: '/h.sh', userCommand: 'bar' };

  it.each(['light', 'dark'] as const)('%s, next to the hooks and the statusline', (theme) => {
    const args = harnessHookArgs('claude-code', '/unused.ts', statusLine, theme);
    expect(args.filter((a) => a === '--settings')).toHaveLength(1);
    const settings = JSON.parse(args[1]) as { theme: string; hooks: object; statusLine: { type: string } };
    expect(settings.theme).toBe(theme);
    expect(Object.keys(settings.hooks).length).toBeGreaterThan(0);
    expect(settings.statusLine.type).toBe('command');
  });

  it('without a statusline too', () => {
    expect((JSON.parse(claudeSettingsJson(undefined, 'dark')) as { theme: string }).theme).toBe('dark');
  });

  it('other harnesses get no theme argument', () => {
    expect(harnessHookArgs('omp', '/m.ts', undefined, 'dark')).toEqual(['--hook', '/m.ts']);
    expect(harnessHookArgs('cursor-agent', '/m.ts', undefined, 'dark')).toEqual(['--trust']);
  });
});

// Real tmux on a throwaway socket: the pane asks its terminal for colours, with nobody attached.
describe('terminal colours through tmux (017)', () => {
  const socket = `seh-theme-${process.pid}-${Math.random().toString(36).slice(2, 8)}`;
  const tmux = new TmuxServer(socket);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-theme-'));
  afterAll(async () => {
    await tmux.run(['kill-server']);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  async function waitFor(check: () => boolean): Promise<void> {
    const deadline = Date.now() + 15_000;
    while (!check()) {
      if (Date.now() > deadline) throw new Error('condition not met in time');
      await new Promise((r) => setTimeout(r, 50));
    }
  }
  const read = (file: string): string => (fs.existsSync(file) ? fs.readFileSync(file, 'latin1') : '');

  // A stand-in harness: each time `<name>.go` appears it sends the OSC 11 query and stores what it reads back.
  function askScript(): string {
    const script = path.join(dir, 'ask.js');
    fs.writeFileSync(
      script,
      `const fs = require('node:fs');
       process.stdin.setRawMode(true);
       const [dir] = process.argv.slice(2);
       let current = null;
       process.stdin.on('data', (d) => { if (current) fs.appendFileSync(current, d); });
       setInterval(() => {
         for (const name of ['first', 'second']) {
           const go = dir + '/' + name + '.go';
           if (!fs.existsSync(go)) continue;
           fs.unlinkSync(go);
           current = dir + '/' + name;
           process.stdout.write('\\x1b]11;?\\x07');
         }
       }, 20);
       fs.writeFileSync(dir + '/ready', '');`,
    );
    return script;
  }

  const rgb = (hex: string): string => `rgb:${[1, 3, 5].map((i) => hex.slice(i, i + 2).repeat(2)).join('/')}`;

  it('a pane with no client answers with the theme background, and with the new one after a change', async () => {
    // With no server yet there is nothing to style, and that is not an error.
    await tmux.setWindowStyle(tmuxWindowStyle('dark'));
    await tmux.createSession({
      name: 'ask',
      cols: 80,
      rows: 24,
      cwd: dir,
      command: `exec '${process.execPath}' '${askScript()}' '${dir}'`,
      serverOptions: [{ scope: 'global', key: 'window-style', value: tmuxWindowStyle('light') }],
      hooks: [],
    });
    await waitFor(() => fs.existsSync(path.join(dir, 'ready')));
    fs.writeFileSync(path.join(dir, 'first.go'), '');
    await waitFor(() => read(path.join(dir, 'first')).includes('rgb:'));
    expect(read(path.join(dir, 'first'))).toContain(rgb(THEME_COLOURS.light.termBg));

    await tmux.setWindowStyle(tmuxWindowStyle('dark'));
    fs.writeFileSync(path.join(dir, 'second.go'), '');
    await waitFor(() => read(path.join(dir, 'second')).includes('rgb:'));
    expect(read(path.join(dir, 'second'))).toContain(rgb(THEME_COLOURS.dark.termBg));
  }, 40_000);

  it('after a change, a harness in the open terminal that watches mode 2031 is told, and nothing counts as typed', async () => {
    const typed: string[] = [];
    const attach = new AttachManager({
      spawn: (file, args, options) => pty.spawn(file, [...args], options),
      env: () => Object.fromEntries(Object.entries(process.env).filter(([k, v]) => v !== undefined && k !== 'TMUX' && k !== 'TMUX_PANE')) as Record<string, string>,
      cwd: () => dir,
      emit: () => undefined,
      onInput: (_id, data) => void typed.push(data),
    });
    const got = path.join(dir, 'report');
    const script = path.join(dir, 'listen.js');
    fs.writeFileSync(
      script,
      `const fs = require('node:fs');
       process.stdin.setRawMode(true);
       process.stdin.on('data', (d) => fs.appendFileSync(${JSON.stringify(got)}, d));
       process.stdout.write('\\x1b[?2031h');
       fs.writeFileSync(${JSON.stringify(path.join(dir, 'listening'))}, '');`,
    );
    await tmux.createSession({
      name: 'listen',
      cols: 80,
      rows: 24,
      cwd: dir,
      command: `exec '${process.execPath}' '${script}'`,
      serverOptions: [{ scope: 'global', key: 'window-style', value: tmuxWindowStyle('light') }],
      hooks: [],
    });
    await waitFor(() => fs.existsSync(path.join(dir, 'listening')));
    // With no view open the report goes nowhere.
    attach.report(colourSchemeReport('dark'));
    attach.open('listen', { file: 'tmux', args: tmux.attachArgs('listen') }, 80, 24);
    await new Promise((r) => setTimeout(r, 1000));
    expect(read(got)).not.toContain('\x1b[?997;1n');
    // As the app does on a change: tmux gets the new colours first, then the terminal is told.
    await tmux.setWindowStyle(tmuxWindowStyle('dark'));
    attach.report(colourSchemeReport('dark'));
    await waitFor(() => read(got).includes('\x1b[?997;1n'));
    expect(typed).toEqual([]);
    attach.close();
  }, 40_000);

  // The window style is painted by tmux itself: without RGB it would round the colour to the 256-colour palette and the
  // terminal would not match the padding around it.
  it('the open terminal is painted with the exact colour, in a client that does not announce true colour', async () => {
    let out = '';
    const attach = new AttachManager({
      spawn: (file, args, options) => pty.spawn(file, [...args], options),
      env: () => Object.fromEntries(Object.entries(process.env).filter(([k, v]) => v !== undefined && !['TMUX', 'TMUX_PANE', 'COLORTERM'].includes(k))) as Record<string, string>,
      cwd: () => dir,
      emit: (event) => {
        if (event.kind === 'data') out += event.data;
      },
    });
    await tmux.createSession({
      name: 'paint',
      cols: 80,
      rows: 24,
      cwd: dir,
      command: 'sleep 60',
      serverOptions: [{ scope: 'global', key: 'window-style', value: 'bg=#123457,fg=#e4e4e9' }],
      hooks: [],
    });
    await tmux.setWindowStyle('bg=#123457,fg=#e4e4e9');
    attach.open('paint', { file: 'tmux', args: tmux.attachArgs('paint') }, 80, 24);
    await waitFor(() => /48[;:]2[;:]{1,2}18[;:]52[;:]87/.test(out));
    attach.close();
  }, 40_000);
});
