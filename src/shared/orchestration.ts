// Settings key and bounds of "Max child sessions per orchestrator" (016 Q1, D8). Shared by the main process and the window.
export const MAX_CHILDREN_KEY = 'orchestration.maxChildren';
export const MAX_CHILDREN_DEFAULT = 10;
export const MAX_CHILDREN_MIN = 1;
export const MAX_CHILDREN_MAX = 10;

// The value the app uses: a whole number from MIN to MAX, anything else the default (016 Q1).
export function clampMaxChildren(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value)) return MAX_CHILDREN_DEFAULT;
  return Math.min(MAX_CHILDREN_MAX, Math.max(MAX_CHILDREN_MIN, value));
}
