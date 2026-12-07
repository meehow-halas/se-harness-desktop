// The hidden-path list of the Files pane (031 D18): stored in the app settings key-value store.
export const HIDDEN_PATTERNS_KEY = 'files.hiddenPatterns';
export const DEFAULT_HIDDEN_PATTERN_LIST: readonly string[] = ['.git'];

// Settings value → pattern list. Anything that is not an array of non-empty strings falls back to the default.
export function hiddenPatternsFrom(value: unknown): string[] {
  if (!Array.isArray(value)) return [...DEFAULT_HIDDEN_PATTERN_LIST];
  return value.filter((p): p is string => typeof p === 'string' && p.trim() !== '').map((p) => p.trim());
}

// Pattern validation shown next to the field (031 D19): empty and duplicate are the only rules here.
export type PatternProblem = 'empty' | 'duplicate';

export function patternError(input: string, current: readonly string[]): PatternProblem | null {
  const pattern = input.trim();
  if (pattern === '') return 'empty';
  if (current.includes(pattern)) return 'duplicate';
  return null;
}
