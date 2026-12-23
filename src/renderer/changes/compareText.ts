import { baseInUse, branchName, type ChangesSnapshotDto, type ComparisonDto, type ComparisonGoneDto } from '../../shared/changes';
import { STRINGS } from '../projects/strings';

const TEXT = STRINGS.changes.compare;

// The comparison in words: the trigger's text.
export function comparisonText(comparison: ComparisonDto, defaultBase: string | null): string {
  if (comparison.view === 'uncommitted') return TEXT.uncommitted;
  if (comparison.view === 'commit' && comparison.commit !== null) return TEXT.commit(comparison.commit.short, comparison.commit.subject);
  const base = baseInUse(comparison, defaultBase);
  return base === null ? TEXT.all : TEXT.vs(branchName(base));
}

// Why the comparison has no list, or what an empty list means.
export function emptyText(snap: ChangesSnapshotDto, comparison: ComparisonDto): string {
  const base = baseInUse(comparison, snap.defaultBase);
  const name = base === null ? '' : branchName(base);
  if (snap.issue === 'no-commits') return TEXT.noCommitsYet;
  if (snap.issue === 'no-base') return TEXT.noBase;
  if (snap.issue === 'no-history') return TEXT.noHistory(name);
  if (comparison.view === 'commit') return TEXT.emptyCommit;
  if (comparison.view === 'all') return TEXT.emptyAll(name);
  return TEXT.emptyUncommitted;
}

// `wanted`: the comparison that was shown when its branch or commit went away.
export function goneText(gone: ComparisonGoneDto, wanted: ComparisonDto, defaultBase: string | null): string {
  const name = gone.kind === 'commit' ? TEXT.commitName(gone.name) : branchName(gone.name);
  if (wanted.view !== 'uncommitted') return TEXT.goneShown(name);
  return defaultBase === null ? TEXT.goneBaseNone(name) : TEXT.goneBase(name, branchName(defaultBase));
}
