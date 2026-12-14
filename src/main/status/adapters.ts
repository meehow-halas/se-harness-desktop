// Harness hook events → session status (009). Pure functions: no I/O, no clock. The monitor applies them.

// `off`: Cursor status tracking declined for the session's folder (010 D5); no hook events, ranks as unknown (011 D12).
export const SESSION_STATUSES = ['starting', 'working', 'needs_input', 'idle', 'error', 'exited', 'unknown', 'off'] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

// `null` means "no status change for this event" (the optional or unknown cases).
export type StatusForEvent = SessionStatus | null;

// Claude Code: required events are PermissionRequest (needs_input), Stop (idle) and SessionEnd (exited).
// Notification (permission_prompt / elicitation_dialog) and StopFailure (error) are optional inputs only.
export function claudeStatus(event: string, payload: unknown): StatusForEvent {
  switch (event) {
    case 'UserPromptSubmit':
    case 'PreToolUse':
      return 'working';
    case 'PermissionRequest':
      return 'needs_input';
    case 'Stop':
      return 'idle';
    case 'SessionEnd':
      return 'exited';
    case 'Notification': {
      const kind = field(payload, 'notification_type');
      return kind === 'permission_prompt' || kind === 'elicitation_dialog' ? 'needs_input' : null;
    }
    case 'StopFailure':
      return 'error';
    default:
      return null;
  }
}

// omp: agent_end keeps `working` while the agent will continue (willContinue: true). session_stop is not an idle marker.
export function ompStatus(event: string, payload: unknown): StatusForEvent {
  switch (event) {
    case 'agent_start':
      return 'working';
    case 'tool_approval_requested':
      return 'needs_input';
    // 060: the answer to an approval: the agent goes on (or ends with agent_end), so the status is working again.
    case 'tool_approval_resolved':
      return 'working';
    case 'agent_end':
      return field(payload, 'willContinue') === true ? null : 'idle';
    case 'session_shutdown':
      return 'exited';
    default:
      return null;
  }
}

// Cursor (010): sessionStart → starting, beforeSubmitPrompt → working, stop → idle, sessionEnd → exited.
// beforeShellExecution / preToolUse / afterShellExecution open and close the candidate window (cursorWindow.ts); they
// change no status here. No "waiting" event exists in Cursor.
export function cursorStatus(event: string, _payload: unknown): StatusForEvent {
  switch (event) {
    case 'sessionStart':
      return 'starting';
    case 'beforeSubmitPrompt':
      return 'working';
    case 'stop':
      return 'idle';
    case 'sessionEnd':
      return 'exited';
    default:
      return null;
  }
}

// Provider for usage (010 Q11): the `model` of the stop payload through the model-to-provider mapping (013 price table).
// A model not in the mapping, or no model at all, gives `unknown`.
export function cursorProvider(payload: unknown, mapping: Readonly<Record<string, string>>): string {
  const model = field(payload, 'model');
  if (typeof model !== 'string') return 'unknown';
  return Object.prototype.hasOwnProperty.call(mapping, model) ? mapping[model] : 'unknown';
}

// `harness` is the name sehd-hook was called with: `claude`, `omp` (009) or `cursor` (010).
export function harnessStatus(harness: string, event: string, payload: unknown): StatusForEvent {
  if (harness === 'claude') return claudeStatus(event, payload);
  if (harness === 'omp') return ompStatus(event, payload);
  if (harness === 'cursor') return cursorStatus(event, payload);
  return null;
}

function field(payload: unknown, key: string): unknown {
  return typeof payload === 'object' && payload !== null && !Array.isArray(payload)
    ? (payload as Record<string, unknown>)[key]
    : undefined;
}

// The hook harness name for a built-in kind (003 `builtIn`) or an already-hook name. The status endpoint and the monitor
// use `claude`, `omp` and `cursor`; profiles use `claude-code`, `omp` and `cursor-agent`.
export function hookHarnessName(name: string): string {
  if (name === 'claude-code') return 'claude';
  if (name === 'cursor-agent') return 'cursor';
  return name;
}
