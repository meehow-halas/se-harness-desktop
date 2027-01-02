import type { ArtifactTreeDto } from '../shared/artifacts';
import type { ChangeDiffDto, ChangeMarksDto, ChangesSnapshotDto, ComparisonDto } from '../shared/changes';
import type { FileEntryDto, FileSearchDto, ShellScopeDto } from '../shared/api';
import type { WorktreesSnapshotDto } from '../shared/worktrees';

// The last contents of each Files, Worktrees, Changes and Artifacts view (137), in memory while the app runs: a view
// seen before shows them in its first render and reads again behind them. One per view. A read error is never held.
// Nothing is concluded from what is held: that a thing is gone is said only by a read of the present visit.

export interface HeldChanges {
  // The comparison the list was read for.
  of: ComparisonDto;
  snap: ChangesSnapshotDto;
  diffs: Record<string, { status: 'ready'; diff: ChangeDiffDto }>;
}

export interface HeldFiles {
  dirs: Record<string, { kind: 'loaded'; entries: readonly FileEntryDto[] }>;
  found: { query: string; result: FileSearchDto } | null;
}

export const heldWorktrees = new Map<string, WorktreesSnapshotDto>();
export const heldChanges = new Map<string, HeldChanges>();
export const heldMarks = new Map<string, { of: ComparisonDto; marks: ChangeMarksDto | null }>();
export const heldFiles = new Map<string, HeldFiles>();
export const heldTrees = new Map<string, ArtifactTreeDto>();

// The list of worktrees is one per scope and seh project, for the Worktrees tab and the selects.
export function worktreesKey(scope: ShellScopeDto): string {
  return `${scope.kind}:${scope.id}\0${scope.project ?? ''}`;
}

// Forgets everything held, between tests.
export function forgetHeldContents(): void {
  heldWorktrees.clear();
  heldChanges.clear();
  heldMarks.clear();
  heldFiles.clear();
  heldTrees.clear();
}
