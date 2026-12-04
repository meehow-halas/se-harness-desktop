import { describe, expect, it } from 'vitest';
import { runPtySmoke, SMOKE_MARKER, type PtyLike, type PtySpawn } from '../../src/main/packagingSmoke';

// Fake PTY: emits the given output chunks, then exits with the given code.
function fakePty(chunks: string[], exitCode: number): { spawn: PtySpawn; calls: Array<[string, string[]]> } {
  const calls: Array<[string, string[]]> = [];
  const spawn: PtySpawn = (file, args) => {
    calls.push([file, args]);
    const proc: PtyLike = {
      onData(listener) {
        setTimeout(() => chunks.forEach((c) => listener(c)), 0);
      },
      onExit(listener) {
        setTimeout(() => listener({ exitCode }), 5);
      },
    };
    return proc;
  };
  return { spawn, calls };
}

describe('runPtySmoke', () => {
  it('passes when the PTY prints the marker and exits 0', async () => {
    const { spawn, calls } = fakePty([`${SMOKE_MARKER}\r\n`], 0);
    const result = await runPtySmoke(spawn, '/bin/sh', ['-c', `echo ${SMOKE_MARKER}`], { PATH: '/usr/bin' });
    expect(result.ok).toBe(true);
    expect(result.exitCode).toBe(0);
    expect(calls).toEqual([['/bin/sh', ['-c', `echo ${SMOKE_MARKER}`]]]);
  });

  it('fails on a non-zero exit even when the marker was printed', async () => {
    const { spawn } = fakePty([SMOKE_MARKER], 3);
    const result = await runPtySmoke(spawn, '/bin/sh', [], {});
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('exit code 3');
  });

  it('fails on exit 0 when the marker is missing from the output', async () => {
    const { spawn } = fakePty(['something else'], 0);
    const result = await runPtySmoke(spawn, '/bin/sh', [], {});
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('marker missing from PTY output');
  });

  it('fails when spawning throws (for example node-pty cannot load its helper)', async () => {
    const spawn: PtySpawn = () => {
      throw new Error('posix_spawnp failed');
    };
    const result = await runPtySmoke(spawn, '/bin/sh', [], {});
    expect(result).toMatchObject({ ok: false, exitCode: null, reason: 'posix_spawnp failed' });
  });

  it('fails after the timeout when the PTY never exits', async () => {
    const spawn: PtySpawn = () => ({ onData: () => undefined, onExit: () => undefined });
    const result = await runPtySmoke(spawn, '/bin/sh', [], {}, 20);
    expect(result).toMatchObject({ ok: false, exitCode: null, reason: 'no exit within 20 ms' });
  });
});
