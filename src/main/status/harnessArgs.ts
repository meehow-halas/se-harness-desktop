import path from 'node:path';
import type { ResolvedTheme } from '../../shared/theme';
import { claudeViewMode, type ToolActivity } from '../../shared/toolActivity';

// Per-session hook injection (009). Nothing is written to ~/.claude or ~/.omp: Claude Code gets its hooks as the
// --settings JSON argument, omp loads a TypeScript module with --hook. Both call the sehd-hook helper through the
// SEHD_HOOK variable the session already has (008).

export const CLAUDE_HOOK_EVENTS = [
  'UserPromptSubmit',
  'PreToolUse',
  'PermissionRequest',
  'Stop',
  'SessionEnd',
  'Notification',
  'StopFailure',
] as const;

// before_agent_start carries the user's prompt text (021 auto name), input a typed slash command before omp expands it (100);
// the adapter maps both to no status.
export const OMP_HOOK_EVENTS = [
  'agent_start',
  'agent_end',
  'tool_approval_requested',
  'tool_approval_resolved',
  'session_shutdown',
  'before_agent_start',
  'input',
] as const;

// `"$SEHD_HOOK" claude <event>`: the hook's JSON arrives on stdin; the helper always exits 0 (008).
// With `statusLine`, the statusline command is the claude-statusline helper with the user's own command as its argument
// (013): the app records usage from the JSON, and the user's statusline still runs.
// `theme` (017) is the app's resolved light / dark: a per-session setting, so no user file is written.
// `activity` (094) is the Claude Code Tool activity value, applied as `viewMode`.
export function claudeSettingsJson(
  statusLine?: { helperPath: string; userCommand: string },
  theme?: ResolvedTheme,
  activity?: ToolActivity,
): string {
  const hooks = Object.fromEntries(
    CLAUDE_HOOK_EVENTS.map((event) => [event, [{ hooks: [{ type: 'command', command: `"$SEHD_HOOK" claude ${event}` }] }]]),
  );
  const viewMode = activity === undefined ? undefined : claudeViewMode(activity);
  const view = { ...(theme === undefined ? {} : { theme }), ...(viewMode === undefined ? {} : { viewMode }) };
  if (statusLine === undefined) return JSON.stringify({ hooks, ...view });
  const command = `sh ${shellQuote(statusLine.helperPath)} ${shellQuote(statusLine.userCommand)}`;
  // 037: without the user's own command the helper shows the branch line; Claude Code has no event for a branch change,
  // so the line is redrawn every second. A user's own statusline gets no refreshInterval and runs as before.
  const refresh = statusLine.userCommand === '' ? { refreshInterval: 1 } : {};
  return JSON.stringify({ hooks, statusLine: { type: 'command', command, ...refresh }, ...view });
}

// POSIX single-quote quoting: a value with a quote is written as '\'' so the shell reads it back unchanged.
export function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

// Extra harness arguments for a session of this built-in kind. Empty for kinds without a status adapter.
export function harnessHookArgs(
  builtIn: string | null,
  ompHookModule: string,
  claudeStatusLine?: { helperPath: string; userCommand: string },
  theme?: ResolvedTheme,
  claudeActivity?: ToolActivity,
): string[] {
  if (builtIn === 'claude-code') return ['--settings', claudeSettingsJson(claudeStatusLine, theme, claudeActivity)];
  if (builtIn === 'omp') return ['--hook', ompHookModule];
  // Cursor (010): interactive sessions (never -p) with --trust; the app's entries skip the trust prompt (D2, D7).
  if (builtIn === 'cursor-agent') return ['--trust'];
  return [];
}

// Extra environment for a session of this built-in kind. 094: Claude Code always renders fullscreen; the variable
// overrides the user's saved `tui` value.
export function harnessEnv(builtIn: string | null): Record<string, string> {
  return builtIn === 'claude-code' ? { CLAUDE_CODE_NO_FLICKER: '1' } : {};
}

// The omp hook module on disk. A packed app has it outside app.asar (the 002 asarUnpack list), like sehd-hook.
export function ompHookModulePath(isPackaged: boolean, appPath: string, resourcesPath: string): string {
  if (isPackaged) return path.join(resourcesPath, 'app.asar.unpacked', 'resources', 'status', 'omp-hook.ts');
  return path.join(appPath, 'resources', 'status', 'omp-hook.ts');
}
