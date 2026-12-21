import { describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import {
  combineSmoke,
  runPtySmoke,
  runSqliteSmoke,
  SMOKE_MARKER,
  type PtyLike,
  type PtySpawn,
  type SmokeResult,
  type SqliteLike,
  type SqliteSmokeResult,
} from '../../src/main/packagingSmoke';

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

const PTY_OK: SmokeResult = { ok: true, exitCode: 0, output: SMOKE_MARKER };
const PTY_FAILED: SmokeResult = { ok: false, exitCode: 1, output: '', reason: 'exit code 1' };
const SQLITE_OK: SqliteSmokeResult = { ok: true, value: 1 };
const SQLITE_FAILED: SqliteSmokeResult = { ok: false, reason: 'Could not locate the bindings file' };

// Fake database: prepare(...).get() returns the given row, and close() is recorded.
function fakeDb(row: unknown, closed: boolean[]): SqliteLike {
  return {
    prepare: () => ({ get: () => row }),
    close: () => {
      closed.push(true);
    },
  };
}

describe('runSqliteSmoke', () => {
  it('passes for the real better-sqlite3 with an in-memory database', () => {
    const result = runSqliteSmoke(() => new Database(':memory:'));
    expect(result).toEqual({ ok: true, value: 1 });
  });

  it('fails when the result of select 1 is not the number 1', () => {
    const closed: boolean[] = [];
    const result = runSqliteSmoke(() => fakeDb({ 1: 2 }, closed));
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('select 1 returned {"1":2}');
    expect(closed).toHaveLength(1);
  });

  it('fails with the load error when the database cannot be opened', () => {
    const result = runSqliteSmoke(() => {
      throw new Error('better_sqlite3.node: wrong ELF class');
    });
    expect(result).toEqual({ ok: false, reason: 'better_sqlite3.node: wrong ELF class' });
  });

  it('closes the database after a successful run', () => {
    const closed: boolean[] = [];
    const result = runSqliteSmoke(() => fakeDb({ 1: 1 }, closed));
    expect(result.ok).toBe(true);
    expect(closed).toHaveLength(1);
  });
});

describe('combineSmoke (the packaging smoke result)', () => {
  it('passes only when the PTY and better-sqlite3 both pass', () => {
    expect(combineSmoke(PTY_OK, SQLITE_OK)).toEqual({ ok: true, pty: PTY_OK, sqlite: SQLITE_OK });
  });

  it('fails when the PTY fails, even with better-sqlite3 ok', () => {
    expect(combineSmoke(PTY_FAILED, SQLITE_OK).ok).toBe(false);
  });

  it('fails when better-sqlite3 fails, even with the PTY ok', () => {
    expect(combineSmoke(PTY_OK, SQLITE_FAILED).ok).toBe(false);
  });
});
