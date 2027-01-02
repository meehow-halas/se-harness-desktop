import type { JsonValue } from '../../shared/api';
import { comparisonsKey, parseComparison, UNCOMMITTED, type ComparisonDto } from '../../shared/changes';

// The comparison of each Changes view (104): one ui_state record per session, keyed inside by worktree path ('' is the
// session's own folder). A record is read once and then kept here, so a choice is there at once for the next mount.
const records = new Map<string, Record<string, ComparisonDto>>();

async function recordOf(sessionId: string): Promise<Record<string, ComparisonDto>> {
  const held = records.get(sessionId);
  if (held !== undefined) return held;
  const stored = await window.seh.uiState.get(comparisonsKey(sessionId));
  // Another read may have finished first.
  const other = records.get(sessionId);
  if (other !== undefined) return other;
  const record: Record<string, ComparisonDto> = {};
  if (typeof stored === 'object' && stored !== null && !Array.isArray(stored)) {
    for (const [worktree, value] of Object.entries(stored)) {
      const comparison = parseComparison(value);
      if (comparison !== null) record[worktree] = comparison;
    }
  }
  records.set(sessionId, record);
  return record;
}

// Inside the record: the worktree path, preceded by the seh project's name in a seh view (113).
const inRecord = (worktree: string | null, project: string | undefined): string => (project === undefined ? (worktree ?? '') : `${project}\0${worktree ?? ''}`);

// The choice of a view when its record is read already, for the first render (137); null when it is not.
export function cachedComparison(sessionId: string, worktree: string | null, project?: string): ComparisonDto | null {
  const record = records.get(sessionId);
  return record === undefined ? null : (record[inRecord(worktree, project)] ?? UNCOMMITTED);
}

export async function readComparison(sessionId: string, worktree: string | null, project?: string): Promise<ComparisonDto> {
  try {
    return (await recordOf(sessionId))[inRecord(worktree, project)] ?? UNCOMMITTED;
  } catch {
    return UNCOMMITTED;
  }
}

// A refused save keeps the choice while the app runs.
export async function saveComparison(sessionId: string, worktree: string | null, comparison: ComparisonDto, project?: string): Promise<void> {
  try {
    const record = await recordOf(sessionId);
    record[inRecord(worktree, project)] = comparison;
    const value: JsonValue = Object.fromEntries(
      Object.entries(record).map(([key, { view, base, commit }]) => [key, { view, base, commit: commit === null ? null : { ...commit } }]),
    );
    await window.seh.uiState.set(comparisonsKey(sessionId), value);
  } catch {
    // Nothing to tell the user: the view shows the choice.
  }
}

// The "no longer available" notice per view key: it stays until the next choice there, also while the pane is hidden,
// but not after a restart.
const notices = new Map<string, string>();

export function goneNotice(key: string): string | null {
  return notices.get(key) ?? null;
}

export function setGoneNotice(key: string, text: string | null): void {
  if (text === null) notices.delete(key);
  else notices.set(key, text);
}
