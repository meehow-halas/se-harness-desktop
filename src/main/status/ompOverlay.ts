import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { ToolActivity } from '../../shared/toolActivity';

// 037 (Q6, Q9): omp's own git footer segment is read only at startup and on agent events, so it goes stale after a
// checkout in another shell. In sessions the app starts it is hidden with a per-run `--config` overlay that turns off
// every part of the git segment (`statusLine.segmentOptions.git`). omp 19.4.8 merges segmentOptions over the preset's,
// so the user's preset and segment order stay; the segment lists would only apply with `preset: custom` (Q9).
// Nothing is written to ~/.omp or a project's .omp: the overlay lives in the app's data directory.
// 088: the same overlay carries the "Tool activity" keys; the two parts are decided on their own.

export const OMP_HOOK_STATUS_KEY = 'statusLine.showHookStatus';
export const OMP_CONFIG_READ_TIMEOUT_MS = 2000;

// config.yml text (a JSON flow map is valid YAML, so no YAML library is needed).
export const OMP_GIT_HIDDEN_OVERLAY =
  'statusLine:\n  segmentOptions:\n    git: {"showBranch":false,"showStaged":false,"showUnstaged":false,"showUntracked":false}\n';

export interface OmpLaunch {
  // The session's omp binary (the profile's resolved path).
  command: string;
  // The profile's own arguments: only `--profile <name>` is taken from them for the read.
  args: readonly string[];
  // The environment the session runs with (OMP_PROFILE included).
  env: Readonly<Record<string, string | undefined>>;
  // The session's working directory: the project layer (<cwd>/.omp) counts.
  cwd: string;
}

// The value of `omp config get <key> --json` output ({ key, value, ... }); undefined when it is not that shape.
export function configValue(stdout: string): unknown {
  try {
    const parsed: unknown = JSON.parse(stdout);
    if (typeof parsed !== 'object' || parsed === null || !('value' in parsed)) return undefined;
    return (parsed as { value: unknown }).value;
  } catch {
    return undefined;
  }
}

// `--profile <name>` / `--profile=<name>` of the profile args, so the read sees the same profile as the session.
function profileArgs(args: readonly string[]): string[] {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--profile' && args[i + 1] !== undefined) return ['--profile', args[i + 1]];
    if (arg.startsWith('--profile=')) return [arg];
  }
  return [];
}

// The effective `statusLine.showHookStatus` (all layers, OMP_PROFILE), read with the session's omp, env and cwd. Null
// when the read fails, times out, or returns something that is not a boolean.
export function readOmpShowHookStatus(launch: OmpLaunch, timeoutMs = OMP_CONFIG_READ_TIMEOUT_MS): Promise<boolean | null> {
  return new Promise((resolve) => {
    execFile(
      launch.command,
      [...profileArgs(launch.args), 'config', 'get', OMP_HOOK_STATUS_KEY, '--json'],
      { cwd: launch.cwd, env: launch.env, timeout: timeoutMs, killSignal: 'SIGKILL', encoding: 'utf8' },
      (err, stdout) => {
        const value = err ? undefined : configValue(stdout);
        resolve(typeof value === 'boolean' ? value : null);
      },
    );
  });
}

// The setting's keys. Detailed sets none, so the user's own omp settings apply.
export function ompToolActivityOverlay(activity: ToolActivity): string {
  return activity === 'detailed' ? '' : `display:\n  toolActivity: ${activity}\nhideThinkingBlock: true\n`;
}

// `--config=<overlay>` for an omp session, or no argument when there is nothing to set. The git part is left out when
// the app's line would not show (showHookStatus false: the user would see no branch) or the read did not work; the tool
// activity part does not depend on that read. The file is named by its content and kept, so a rerun of the session's
// command (resume, 036) finds it.
export async function ompConfigOverlayArgs(
  launch: OmpLaunch,
  dataDir: string,
  activity: ToolActivity,
  timeoutMs = OMP_CONFIG_READ_TIMEOUT_MS,
): Promise<string[]> {
  try {
    const git = (await readOmpShowHookStatus(launch, timeoutMs)) === true ? OMP_GIT_HIDDEN_OVERLAY : '';
    const content = git + ompToolActivityOverlay(activity);
    if (content === '') return [];
    const name = `statusline-${createHash('sha256').update(content).digest('hex').slice(0, 16)}.yml`;
    const dir = path.join(dataDir, 'omp-overlay');
    await mkdir(dir, { recursive: true });
    const file = path.join(dir, name);
    // Written beside and renamed: an omp of another session may be reading the same file right now.
    const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
    await writeFile(temp, content, 'utf8');
    await rename(temp, file);
    return [`--config=${file}`];
  } catch {
    return [];
  }
}
