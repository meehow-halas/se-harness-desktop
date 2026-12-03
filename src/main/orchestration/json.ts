// A JSON object (not an array, not null). Shared by the orchestration modules for payload checks.
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
