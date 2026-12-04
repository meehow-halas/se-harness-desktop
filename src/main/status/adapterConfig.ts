// Reads resources/adapters/claude-code.json (009). Patterns live in the file, so they change without code changes.
export interface ClaudeAdapterConfig {
  trustDialogPatterns: RegExp[];
  trustCheckAfterMs: number;
}

export function parseClaudeAdapterConfig(text: string): ClaudeAdapterConfig {
  const raw: unknown = JSON.parse(text);
  if (typeof raw !== 'object' || raw === null) throw new Error('claude-code adapter config must be a JSON object');
  const { trustDialogPatterns, trustCheckAfterMs } = raw as Record<string, unknown>;
  if (!Array.isArray(trustDialogPatterns) || !trustDialogPatterns.every((p) => typeof p === 'string')) {
    throw new Error('trustDialogPatterns must be an array of strings');
  }
  if (typeof trustCheckAfterMs !== 'number' || !Number.isFinite(trustCheckAfterMs) || trustCheckAfterMs < 0) {
    throw new Error('trustCheckAfterMs must be a non-negative number');
  }
  return {
    trustDialogPatterns: (trustDialogPatterns as string[]).map((p) => new RegExp(p)),
    trustCheckAfterMs,
  };
}
