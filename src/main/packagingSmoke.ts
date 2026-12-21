// Packed-app smoke test: spawns a PTY through node-pty and checks its output and exit code.
// Run only when SEH_PACKAGING_SMOKE=1 (see main.ts). Used by CI on the packed app.

export interface PtyLike {
  onData(listener: (data: string) => void): unknown;
  onExit(listener: (event: { exitCode: number }) => void): unknown;
}

export interface PtySpawnOptions {
  cols: number;
  rows: number;
  env: NodeJS.ProcessEnv;
}

export type PtySpawn = (file: string, args: string[], options: PtySpawnOptions) => PtyLike;

export interface SmokeResult {
  ok: boolean;
  exitCode: number | null;
  output: string;
  reason?: string;
}

export const SMOKE_MARKER = 'SEH_PTY_OK';

export function runPtySmoke(
  spawn: PtySpawn,
  file: string,
  args: string[],
  env: NodeJS.ProcessEnv,
  timeoutMs = 10_000,
): Promise<SmokeResult> {
  return new Promise((resolve) => {
    let output = '';
    let settled = false;
    const finish = (result: SmokeResult): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => {
      finish({ ok: false, exitCode: null, output, reason: `no exit within ${timeoutMs} ms` });
    }, timeoutMs);

    let proc: PtyLike;
    try {
      proc = spawn(file, args, { cols: 80, rows: 24, env });
    } catch (err) {
      finish({ ok: false, exitCode: null, output, reason: err instanceof Error ? err.message : String(err) });
      return;
    }
    proc.onData((data) => {
      output += data;
    });
    proc.onExit(({ exitCode }) => {
      const hasMarker = output.includes(SMOKE_MARKER);
      finish({
        ok: exitCode === 0 && hasMarker,
        exitCode,
        output,
        reason: exitCode !== 0 ? `exit code ${exitCode}` : hasMarker ? undefined : 'marker missing from PTY output',
      });
    });
  });
}

// The slice of better-sqlite3's Database that the smoke uses. Kept structural so tests can pass a fake.
export interface SqliteLike {
  prepare(source: string): { get(): unknown };
  close(): void;
}

export interface SqliteSmokeResult {
  ok: boolean;
  value?: unknown;
  reason?: string;
}

export const SQLITE_SMOKE_QUERY = 'select 1';

// Opens an in-memory database (the open function), runs `select 1` and expects the number 1 in the single column.
// Proves that the packed app's better-sqlite3 loads and executes for the package's architecture.
export function runSqliteSmoke(open: () => SqliteLike): SqliteSmokeResult {
  let db: SqliteLike | undefined;
  try {
    db = open();
    const row = db.prepare(SQLITE_SMOKE_QUERY).get();
    const value = typeof row === 'object' && row !== null ? Object.values(row)[0] : undefined;
    if (value === 1) return { ok: true, value };
    return { ok: false, value, reason: `select 1 returned ${JSON.stringify(row)}` };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  } finally {
    // A failing close does not change the verdict: the smoke asks whether the module loads and answers `select 1`.
    try {
      db?.close();
    } catch {
      // ignored on purpose, see above
    }
  }
}

export interface PackagingSmokeResult {
  ok: boolean;
  pty: SmokeResult;
  sqlite: SqliteSmokeResult;
}

// The packaging smoke passes only when both the PTY run and the better-sqlite3 check pass.
export function combineSmoke(pty: SmokeResult, sqlite: SqliteSmokeResult): PackagingSmokeResult {
  return { ok: pty.ok && sqlite.ok, pty, sqlite };
}
