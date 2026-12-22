import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ompConfigOverlayArgs, type OmpLaunch } from '../../src/main/status/ompOverlay';
import { parseToolActivity } from '../../src/shared/toolActivity';

// The omp binary is the external boundary: a fake `omp` answers `config get <key> --json` with FAKE_HOOK as the raw JSON
// value and records its argv, cwd and OMP_PROFILE.
const FAKE_OMP = `#!/bin/sh
printf '%s|%s|%s\\n' "$*" "$(pwd -P)" "$OMP_PROFILE" >> "$FAKE_LOG"
[ -n "$FAKE_SLEEP" ] && sleep "$FAKE_SLEEP"
[ -n "$FAKE_FAIL" ] && { echo "Unknown setting" >&2; exit 1; }
[ -n "$FAKE_RAW" ] && { printf '%s\\n' "$FAKE_RAW"; exit 0; }
printf '{"key":"statusLine.showHookStatus","value":%s,"type":"boolean"}\\n' "$FAKE_HOOK"
`;

const GIT_OFF = { showBranch: false, showStaged: false, showUnstaged: false, showUntracked: false };

function hasOmp(): boolean {
  try {
    execFileSync('omp', ['--version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

describe('omp --config overlay that hides the git segment (037 Q6, Q9)', () => {
  let dir: string;
  let dataDir: string;
  let cwd: string;
  let log: string;
  let omp: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'seh-omp-overlay-'));
    dataDir = join(dir, 'userData');
    cwd = mkdtempSync(join(tmpdir(), 'seh-omp-overlay-cwd-'));
    log = join(dir, 'calls.log');
    omp = join(dir, 'omp');
    writeFileSync(omp, FAKE_OMP);
    chmodSync(omp, 0o755);
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
    rmSync(cwd, { recursive: true, force: true });
  });

  const launch = (fake: Record<string, string> = {}, args: string[] = []): OmpLaunch => ({
    command: omp,
    args,
    cwd,
    env: { PATH: process.env.PATH ?? '/usr/bin:/bin', FAKE_LOG: log, FAKE_HOOK: 'true', ...fake },
  });
  const overlayFile = (args: string[]): string => {
    expect(args).toHaveLength(1);
    const [arg] = args;
    expect(arg.startsWith(`--config=${join(dataDir, 'omp-overlay')}`)).toBe(true);
    return arg.slice('--config='.length);
  };

  it('showHookStatus true: --config points at an overlay that turns off every part of the git segment, and nothing else', async () => {
    const text = readFileSync(overlayFile(await ompConfigOverlayArgs(launch(), dataDir, 'detailed')), 'utf8');
    expect(text).toBe(`statusLine:\n  segmentOptions:\n    git: ${JSON.stringify(GIT_OFF)}\n`);
  });

  it.runIf(hasOmp())('the real omp reads the overlay as segmentOptions.git off, and leaves the segment lists as they were', async () => {
    const file = overlayFile(await ompConfigOverlayArgs(launch(), dataDir, 'detailed'));
    const get = (key: string, extra: string[]): unknown =>
      (JSON.parse(execFileSync('omp', ['config', 'get', key, '--json', ...extra], { cwd, encoding: 'utf8' })) as { value: unknown }).value;
    expect((get('statusLine.segmentOptions', [`--config=${file}`]) as { git: unknown }).git).toEqual(GIT_OFF);
    expect(get('statusLine.leftSegments', [`--config=${file}`])).toEqual(get('statusLine.leftSegments', []));
    expect(get('statusLine.preset', [`--config=${file}`])).toEqual(get('statusLine.preset', []));
  });

  it('the file is named by its content and reused by a later run (resume)', async () => {
    const a = await ompConfigOverlayArgs(launch(), dataDir, 'detailed');
    const b = await ompConfigOverlayArgs(launch(), dataDir, 'detailed');
    expect(a).toEqual(b);
    expect(readdirSync(join(dataDir, 'omp-overlay'))).toHaveLength(1);
  });

  it('reads with the session cwd, env (OMP_PROFILE) and the profile --profile argument, nothing else of the profile args', async () => {
    await ompConfigOverlayArgs(launch({ OMP_PROFILE: 'work-x' }, ['--model', 'm1', '--profile', 'p-7']), dataDir, 'detailed');
    await ompConfigOverlayArgs(launch({}, ['--profile=p-8']), dataDir, 'detailed');
    const calls = readFileSync(log, 'utf8').trim().split('\n');
    expect(calls).toEqual([
      `--profile p-7 config get statusLine.showHookStatus --json|${realpathSync(cwd)}|work-x`,
      `--profile=p-8 config get statusLine.showHookStatus --json|${realpathSync(cwd)}|`,
    ]);
  });

  it('showHookStatus false: no --config and no file (omp keeps its git segment, the app line would not show)', async () => {
    expect(await ompConfigOverlayArgs(launch({ FAKE_HOOK: 'false' }), dataDir, 'detailed')).toEqual([]);
    expect(() => readdirSync(join(dataDir, 'omp-overlay'))).toThrow();
  });

  it('a failing read gives no --config', async () => {
    expect(await ompConfigOverlayArgs(launch({ FAKE_FAIL: '1' }), dataDir, 'detailed')).toEqual([]);
  });

  it('a missing omp binary gives no --config', async () => {
    expect(await ompConfigOverlayArgs({ ...launch(), command: join(dir, 'nope') }, dataDir, 'detailed')).toEqual([]);
  });

  it('a read that times out gives no --config, within the timeout', async () => {
    const started = Date.now();
    expect(await ompConfigOverlayArgs(launch({ FAKE_SLEEP: '3' }), dataDir, 'detailed', 300)).toEqual([]);
    expect(Date.now() - started).toBeLessThan(1500);
  });

  it('malformed answers (not a boolean, no value, not JSON) give no --config', async () => {
    expect(await ompConfigOverlayArgs(launch({ FAKE_HOOK: '"true"' }), dataDir, 'detailed')).toEqual([]);
    expect(await ompConfigOverlayArgs(launch({ FAKE_RAW: '{"key":"statusLine.showHookStatus"}' }), dataDir, 'detailed')).toEqual([]);
    expect(await ompConfigOverlayArgs(launch({ FAKE_RAW: 'true' }), dataDir, 'detailed')).toEqual([]);
    expect(await ompConfigOverlayArgs(launch({ FAKE_RAW: '{oops' }), dataDir, 'detailed')).toEqual([]);
  });

  describe('tool activity (088)', () => {
    const keys = (mode: string): string => `display:\n  toolActivity: ${mode}\nhideThinkingBlock: true\n`;
    const gitPart = `statusLine:\n  segmentOptions:\n    git: ${JSON.stringify(GIT_OFF)}\n`;

    it.each(['concise', 'hidden'] as const)('%s with the git segment hidden: one file with both parts', async (mode) => {
      const text = readFileSync(overlayFile(await ompConfigOverlayArgs(launch(), dataDir, mode)), 'utf8');
      expect(text).toBe(gitPart + keys(mode));
    });

    it.each([
      ['false', { FAKE_HOOK: 'false' }],
      ['failing', { FAKE_FAIL: '1' }],
      ['timing out', { FAKE_SLEEP: '3' }],
    ])('showHookStatus %s: the tool activity keys and no statusLine key', async (_name, fake) => {
      const text = readFileSync(overlayFile(await ompConfigOverlayArgs(launch(fake), dataDir, 'concise', 300)), 'utf8');
      expect(text).toBe(keys('concise'));
    });

    it('a changed value gives a new file and leaves the earlier one unchanged (resume)', async () => {
      const first = overlayFile(await ompConfigOverlayArgs(launch(), dataDir, 'concise'));
      const second = overlayFile(await ompConfigOverlayArgs(launch(), dataDir, 'hidden'));
      expect(second).not.toBe(first);
      expect(readFileSync(first, 'utf8')).toBe(gitPart + keys('concise'));
    });

    it('an overlay that cannot be written gives no --config', async () => {
      writeFileSync(dataDir, 'a file where the data directory should be');
      expect(await ompConfigOverlayArgs(launch(), dataDir, 'concise')).toEqual([]);
    });

    it.runIf(hasOmp()).each(['concise', 'hidden'] as const)('the real omp reads the %s overlay', async (mode) => {
      const file = overlayFile(await ompConfigOverlayArgs(launch(), dataDir, mode));
      const get = (key: string): unknown =>
        (JSON.parse(execFileSync('omp', ['config', 'get', key, '--json', `--config=${file}`], { cwd, encoding: 'utf8' })) as { value: unknown }).value;
      expect(get('display.toolActivity')).toBe(mode);
      expect(get('hideThinkingBlock')).toBe(true);
    });

    it('a missing or unknown stored value is Concise', () => {
      expect([undefined, null, 'x', 1, 'detailed', 'hidden', 'concise'].map(parseToolActivity)).toEqual([
        'concise', 'concise', 'concise', 'concise', 'detailed', 'hidden', 'concise',
      ]);
    });
  });
});
