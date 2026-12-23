// The "Tool activity" setting (088, 094): how much sessions started by the app print, one value per harness.
// Shared by main and renderer.

export type ToolActivity = 'detailed' | 'concise' | 'hidden';

// Keys in the `settings` table. The first one is the omp value (it was the only one before 094).
export const TOOL_ACTIVITY_KEY = 'terminal.toolActivity';
export const CLAUDE_TOOL_ACTIVITY_KEY = 'terminal.claudeToolActivity';

// From the most to the least output.
export const TOOL_ACTIVITY_CHOICES: readonly ToolActivity[] = ['detailed', 'concise', 'hidden'];

export const DEFAULT_TOOL_ACTIVITY: ToolActivity = 'concise';

// A missing or unknown stored value is Concise.
export function parseToolActivity(value: unknown): ToolActivity {
  return value === 'detailed' || value === 'hidden' ? value : DEFAULT_TOOL_ACTIVITY;
}

export type ClaudeViewMode = 'default' | 'focus';

// Claude Code's `viewMode` (094). Detailed sets none, so the user's own view settings apply.
export function claudeViewMode(activity: ToolActivity): ClaudeViewMode | undefined {
  if (activity === 'detailed') return undefined;
  return activity === 'hidden' ? 'focus' : 'default';
}
