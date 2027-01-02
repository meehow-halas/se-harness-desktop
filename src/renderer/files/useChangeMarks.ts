import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ShellScopeDto } from '../../shared/api';
import { sameComparison, UNCOMMITTED, type ChangeMarksDto, type ComparisonDto } from '../../shared/changes';
import { cachedComparison, readComparison } from '../changes/comparisonStore';
import type { RefreshGate } from '../changes/refreshGate';
import { startRefreshPolling } from '../changes/refreshPolling';
import { heldMarks } from '../heldContents';
import { viewScopeKey } from '../worktrees/viewKey';
import { treeMarks, type TreeMarks } from './filesModel';

// The change marks of one Files tree (106), refreshed at the pace of Changes. A session's tree follows the comparison
// chosen in Changes, which it only reads; a workspace or project tree shows the uncommitted changes. The panel is one
// instance per view key, so marks of another scope or worktree are never shown.
// `chosen` is the worktree whose comparison is followed, when `worktree` only names the directory shown (124).
export function useChangeMarks(scope: ShellScopeDto, worktree: string | null, session: boolean, enabled = true, chosen = worktree): { marks: TreeMarks | null; refresh(): void } {
  const [read, setRead] = useState<{ key: string; marks: TreeMarks | null } | null>(null);
  const gateRef = useRef<RefreshGate | null>(null);
  const { kind, id, project } = scope;
  // One view: scope, project, directory and whose comparison is followed.
  const key = `${viewScopeKey(scope, worktree)}\0${chosen ?? ''}\0${session}`;
  // The last marks of the view (137), unless they are for another comparison than the chosen one.
  const cached = (): { of: ComparisonDto; marks: ChangeMarksDto | null } | null => {
    const last = heldMarks.get(key);
    const wanted = session ? cachedComparison(id, chosen, project) : UNCOMMITTED;
    return last !== undefined && wanted !== null && sameComparison(last.of, wanted) ? last : null;
  };
  const held = cached()?.marks ?? null;
  const heldTree = useMemo(() => (held === null ? null : treeMarks(held)), [held]);

  useEffect(() => {
    // Marks of another project are never shown under this one (113).
    setRead(null);
    if (!enabled) return;
    const target: ShellScopeDto = { kind, id, ...(project === undefined ? {} : { project }) };
    let stopped = false;
    const first = cached();
    // The last read as text: an equal one causes no render.
    let shown = JSON.stringify(first?.marks ?? null);
    let lastComparison: ComparisonDto | null = first?.of ?? null;
    const show = (next: ChangeMarksDto | null): void => {
      const text = JSON.stringify(next);
      if (text === shown) return;
      shown = text;
      setRead({ key, marks: next === null ? null : treeMarks(next) });
    };
    const wantedNow = (): Promise<ComparisonDto> => (session ? readComparison(id, chosen, project) : Promise.resolve(UNCOMMITTED));
    const polling = startRefreshPolling(async () => {
      const wanted = await wantedNow();
      if (stopped) return;
      if (lastComparison !== null && !sameComparison(lastComparison, wanted)) show(null);
      lastComparison = wanted;
      let next: ChangeMarksDto | null = null;
      let failed = false;
      try {
        next = await window.seh.changes.marks(target, worktree, wanted);
      } catch {
        // No marks and no message; an earlier mark does not stay.
        failed = true;
      }
      const after = await wantedNow();
      if (stopped || !sameComparison(after, wanted)) return;
      if (!failed) heldMarks.set(key, { of: wanted, marks: next });
      show(next);
    });
    gateRef.current = polling.gate;
    return () => {
      stopped = true;
      polling.stop();
      gateRef.current = null;
    };
  }, [kind, id, project, worktree, chosen, session, enabled]);

  const refresh = useCallback(() => gateRef.current?.now(), []);
  return { marks: !enabled ? null : read !== null && read.key === key ? read.marks : heldTree, refresh };
}
