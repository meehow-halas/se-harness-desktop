import { describe, expect, it } from 'vitest';
import { AttachManager, type AttachEvent, type PtyLike, type PtySpawnOptions } from '../../src/main/sessions/attach';

// Only the PTY is stubbed. Each fake records what the manager did to it.
interface FakePty extends PtyLike {
  readonly file: string;
  readonly args: readonly string[];
  readonly options: PtySpawnOptions;
  readonly written: string[];
  readonly resizes: [number, number][];
  killed: boolean;
  emitData(data: string): void;
  emitExit(exitCode: number): void;
}

function fakeSpawn(): { spawn: (file: string, args: readonly string[], options: PtySpawnOptions) => FakePty; ptys: FakePty[] } {
  const ptys: FakePty[] = [];
  const spawn = (file: string, args: readonly string[], options: PtySpawnOptions): FakePty => {
    const dataListeners: ((d: string) => void)[] = [];
    const exitListeners: ((e: { exitCode: number }) => void)[] = [];
    const pty: FakePty = {
      file,
      args,
      options,
      written: [],
      resizes: [],
      killed: false,
      onData: (l) => {
        dataListeners.push(l);
        return { dispose: () => undefined };
      },
      onExit: (l) => {
        exitListeners.push(l);
        return { dispose: () => undefined };
      },
      write: (d) => pty.written.push(d),
      resize: (c, r) => pty.resizes.push([c, r]),
      kill: () => {
        pty.killed = true;
      },
      emitData: (d) => dataListeners.forEach((l) => l(d)),
      emitExit: (c) => exitListeners.forEach((l) => l({ exitCode: c })),
    };
    ptys.push(pty);
    return pty;
  };
  return { spawn, ptys };
}

function setup(): { manager: AttachManager; ptys: FakePty[]; events: AttachEvent[] } {
  const { spawn, ptys } = fakeSpawn();
  const events: AttachEvent[] = [];
  const manager = new AttachManager({
    spawn,
    env: () => ({ PATH: '/usr/bin' }),
    cwd: () => '/work',
    emit: (e) => events.push(e),
  });
  return { manager, ptys, events };
}

const target = (name: string) => ({ file: 'tmux', args: ['-L', 'seh', '-u', 'attach-session', '-t', `=${name}`] });

describe('AttachManager', () => {
  it('spawns the attach command at the viewport size it was given', () => {
    const { manager, ptys } = setup();
    manager.open('s1', target('seh-s1'), 132, 41);
    expect(ptys).toHaveLength(1);
    expect(ptys[0].file).toBe('tmux');
    expect(ptys[0].args).toEqual(['-L', 'seh', '-u', 'attach-session', '-t', '=seh-s1']);
    expect(ptys[0].options).toEqual(expect.objectContaining({ cols: 132, rows: 41, cwd: '/work' }));
    expect(ptys[0].options.env).toEqual(expect.objectContaining({ PATH: '/usr/bin', TERM: 'xterm-256color' }));
  });

  it('detaches the previous session when another one is opened', () => {
    const { manager, ptys } = setup();
    manager.open('a', target('seh-a'), 80, 24);
    manager.open('b', target('seh-b'), 80, 24);
    expect(ptys[0].killed).toBe(true);
    expect(ptys[1].killed).toBe(false);
    expect(manager.openSessionId).toBe('b');
  });

  it('forwards output and input only for the open session', () => {
    const { manager, ptys, events } = setup();
    manager.open('a', target('seh-a'), 80, 24);
    manager.open('b', target('seh-b'), 80, 24);
    ptys[0].emitData('stale-from-a');
    ptys[1].emitData('hello');
    manager.input('a', 'ignored');
    manager.input('b', 'typed');
    expect(events).toEqual([{ kind: 'data', sessionId: 'b', data: 'hello' }]);
    expect(ptys[0].written).toEqual([]);
    expect(ptys[1].written).toEqual(['typed']);
  });

  it('applies resize only to the open session', () => {
    const { manager, ptys } = setup();
    manager.open('a', target('seh-a'), 80, 24);
    manager.resize('a', 100, 30);
    manager.open('b', target('seh-b'), 80, 24);
    manager.resize('a', 90, 20);
    manager.resize('b', 120, 40);
    expect(ptys[0].resizes).toEqual([[100, 30]]);
    expect(ptys[1].resizes).toEqual([[120, 40]]);
  });

  it('reports the exit of the open view once', () => {
    const { manager, ptys, events } = setup();
    manager.open('a', target('seh-a'), 80, 24);
    ptys[0].emitExit(7);
    expect(events).toEqual([{ kind: 'exit', sessionId: 'a', exitCode: 7 }]);
    expect(manager.openSessionId).toBeNull();
  });

  it('does not report the exit of a view that was detached on purpose', () => {
    const { manager, ptys, events } = setup();
    manager.open('a', target('seh-a'), 80, 24);
    manager.close();
    ptys[0].emitExit(0);
    expect(events).toEqual([]);
  });
});
