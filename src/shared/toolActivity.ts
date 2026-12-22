// The "Tool activity" setting (088): how much omp sessions started by the app print. Shared by main and renderer.

export type ToolActivity = 'detailed' | 'concise' | 'hidden';

// Key in the `settings` table.
export const TOOL_ACTIVITY_KEY = 'terminal.toolActivity';

// From the most to the least output.
export const TOOL_ACTIVITY_CHOICES: readonly ToolActivity[] = ['detailed', 'concise', 'hidden'];

export const DEFAULT_TOOL_ACTIVITY: ToolActivity = 'concise';

// A missing or unknown stored value is Concise.
export function parseToolActivity(value: unknown): ToolActivity {
  return value === 'detailed' || value === 'hidden' ? value : DEFAULT_TOOL_ACTIVITY;
}
