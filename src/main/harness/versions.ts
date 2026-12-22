// Version parsing, comparison and status rules for harnesses and tmux. Minimums are data, not scattered in code.

export type HarnessKind = 'omp' | 'claude-code' | 'cursor-agent' | 'tmux';

// Tested minimums (requirements.md §9, decision 2026-11-30). Cursor Agent has no minimum; its tested list
// lives in resources/adapters/cursor.json.
export const MINIMUM_VERSIONS: Partial<Record<HarnessKind, string>> = {
  tmux: '3.4',
  'claude-code': '2.1.326',
  omp: '19.4.2',
};

// The first omp that accepts `--session-id` (089). Its own value: a later raise of the minimum must not move it.
export const OMP_SESSION_ID_VERSION = '19.4.2';

// Parses the output of `<tool> --version`. Returns the version string, or null when it cannot be read.
// Real outputs: "tmux 3.8", "2.1.326 (Claude Code)", "omp/19.4.0", "2026.12.01-2cce722".
export function parseVersionOutput(kind: HarnessKind, output: string): string | null {
  const text = output.trim();
  switch (kind) {
    case 'tmux': {
      const m = /^tmux\s+(\d+\.\d+)/.exec(text);
      return m ? m[1] : null;
    }
    case 'claude-code':
    case 'omp': {
      const m = /(\d+\.\d+\.\d+)/.exec(text);
      return m ? m[1] : null;
    }
    case 'cursor-agent':
      return /^\d{4}\.\d{2}\.\d{2}-[0-9a-f]+$/.test(text) ? text : null;
  }
}

// Compares dotted numeric versions. Negative when a < b, 0 when equal, positive when a > b.
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number.parseInt(n, 10));
  const pb = b.split('.').map((n) => Number.parseInt(n, 10));
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

export type VersionStatus =
  | { level: 'ready' }
  | { level: 'warning'; reason: string }
  | { level: 'unavailable'; reason: string };

export function harnessStatus(
  kind: HarnessKind,
  detected: string | null,
  testedCursorVersions: readonly string[] = [],
): VersionStatus {
  if (detected === null) {
    return { level: 'unavailable', reason: 'Version could not be read from --version' };
  }
  if (kind === 'cursor-agent') {
    return testedCursorVersions.includes(detected)
      ? { level: 'ready' }
      : { level: 'warning', reason: `Cursor Agent ${detected} has not been tested for status detection. Status may be less accurate.` };
  }
  const min = MINIMUM_VERSIONS[kind];
  if (min !== undefined && compareVersions(detected, min) < 0) {
    return { level: 'warning', reason: `Version ${detected} is below the minimum ${min}` };
  }
  return { level: 'ready' };
}
