// Harness hook events → session status (009). Pure functions: no I/O, no clock. The monitor applies them.

export const SESSION_STATUSES = ['starting', 'working', 'needs_input', 'idle', 'error', 'exited', 'unknown'] as const;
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
    case 'agent_end':
      return field(payload, 'willContinue') === true ? null : 'idle';
    case 'session_shutdown':
      return 'exited';
    default:
      return null;
  }
}

// `harness` is the name sehd-hook was called with: `claude` or `omp` (009).
export function harnessStatus(harness: string, event: string, payload: unknown): StatusForEvent {
  if (harness === 'claude') return claudeStatus(event, payload);
  if (harness === 'omp') return ompStatus(event, payload);
  return null;
}

function field(payload: unknown, key: string): unknown {
  return typeof payload === 'object' && payload !== null && !Array.isArray(payload)
    ? (payload as Record<string, unknown>)[key]
    : undefined;
}
