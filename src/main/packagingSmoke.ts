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
