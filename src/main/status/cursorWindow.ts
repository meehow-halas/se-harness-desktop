// Cursor needs_input detection (010). Pure: the caller supplies the pane text and the clock.
// Patterns, the tested-version list and the timings come from resources/adapters/cursor.json.

export interface CursorAdapterConfig {
  approvalPatterns: RegExp[];
  trustDialogPatterns: RegExp[];
  trustCheckAfterMs: number;
  possibleWaitingAfterMs: number;
  paneTailLines: number;
  paneReadIntervalMs: number;
  // Exact strings as cursor-agent prints them. Never ranges or prefixes.
  testedVersions: string[];
}

export function parseCursorAdapterConfig(text: string): CursorAdapterConfig {
  const raw: unknown = JSON.parse(text);
  if (typeof raw !== 'object' || raw === null) throw new Error('cursor adapter config must be a JSON object');
  const o = raw as Record<string, unknown>;
  const strings = (key: string): string[] => {
    const value = o[key];
    if (!Array.isArray(value) || !value.every((v) => typeof v === 'string')) {
      throw new Error(`${key} must be an array of strings`);
    }
    return value as string[];
  };
  const nonNegative = (key: string): number => {
    const value = o[key];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      throw new Error(`${key} must be a non-negative number`);
    }
    return value;
  };
  return {
    approvalPatterns: strings('approvalPatterns').map((p) => new RegExp(p)),
    trustDialogPatterns: strings('trustDialogPatterns').map((p) => new RegExp(p)),
    trustCheckAfterMs: nonNegative('trustCheckAfterMs'),
    possibleWaitingAfterMs: nonNegative('possibleWaitingAfterMs'),
    paneTailLines: nonNegative('paneTailLines'),
    paneReadIntervalMs: nonNegative('paneReadIntervalMs'),
    testedVersions: strings('testedVersions'),
  };
}

// Exact match only (010): `2026.11.22-e9042b2` is tested; `2026.11.22-0000000` and `2026.11.23-e9042b2` are not.
export function isTestedCursorVersion(version: string, testedVersions: readonly string[]): boolean {
  return testedVersions.includes(version);
}

// The last `lines` lines of the pane text.
export function paneTail(text: string, lines: number): string {
  const all = text.split('\n');
  return all.slice(Math.max(0, all.length - lines)).join('\n');
}

export type CursorPaneVerdict = 'needs_input' | 'possible_waiting' | null;

// Candidate window (010): opened by beforeShellExecution / preToolUse, closed by afterShellExecution / stop /
// sessionEnd. Pane matches count only while it is open. Open longer than possibleWaitingAfterMs without a match →
// possible_waiting (the weaker variant). Outside a window, pane text changes nothing.
export class CursorCandidateWindow {
  private openedAt: number | null = null;

  constructor(
    private readonly config: Pick<CursorAdapterConfig, 'approvalPatterns' | 'possibleWaitingAfterMs' | 'paneTailLines'>,
  ) {}

  isOpen(): boolean {
    return this.openedAt !== null;
  }

  // Hook event handling. Returns true when this event opened or closed the window.
  onEvent(event: string, now: number): boolean {
    if (event === 'beforeShellExecution' || event === 'preToolUse') {
      if (this.openedAt === null) this.openedAt = now;
      return true;
    }
    if (event === 'afterShellExecution' || event === 'stop' || event === 'sessionEnd') {
      const was = this.openedAt !== null;
      this.openedAt = null;
      return was;
    }
    return false;
  }

  // Checks one pane read taken at `now`.
  check(paneText: string, now: number): CursorPaneVerdict {
    if (this.openedAt === null) return null;
    const tail = paneTail(paneText, this.config.paneTailLines);
    if (this.config.approvalPatterns.some((p) => p.test(tail))) return 'needs_input';
    if (now - this.openedAt > this.config.possibleWaitingAfterMs) return 'possible_waiting';
    return null;
  }
}
