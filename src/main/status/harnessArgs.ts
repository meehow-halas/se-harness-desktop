import path from 'node:path';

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

export const OMP_HOOK_EVENTS = ['agent_start', 'agent_end', 'tool_approval_requested', 'session_shutdown'] as const;

// `"$SEHD_HOOK" claude <event>`: the hook's JSON arrives on stdin; the helper always exits 0 (008).
export function claudeSettingsJson(): string {
  const hooks = Object.fromEntries(
    CLAUDE_HOOK_EVENTS.map((event) => [event, [{ hooks: [{ type: 'command', command: `"$SEHD_HOOK" claude ${event}` }] }]]),
  );
  return JSON.stringify({ hooks });
}

// Extra harness arguments for a session of this built-in kind. Empty for kinds without a status adapter.
export function harnessHookArgs(builtIn: string | null, ompHookModule: string): string[] {
  if (builtIn === 'claude-code') return ['--settings', claudeSettingsJson()];
  if (builtIn === 'omp') return ['--hook', ompHookModule];
  // Cursor (010): interactive sessions (never -p) with --trust; the app's entries skip the trust prompt (D2, D7).
  if (builtIn === 'cursor-agent') return ['--trust'];
  return [];
}

// The omp hook module on disk. A packed app has it outside app.asar (the 002 asarUnpack list), like sehd-hook.
export function ompHookModulePath(isPackaged: boolean, appPath: string, resourcesPath: string): string {
  if (isPackaged) return path.join(resourcesPath, 'app.asar.unpacked', 'resources', 'status', 'omp-hook.ts');
  return path.join(appPath, 'resources', 'status', 'omp-hook.ts');
}
