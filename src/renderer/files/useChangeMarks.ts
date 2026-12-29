import { useCallback, useEffect, useRef, useState } from 'react';
import type { ShellScopeDto } from '../../shared/api';
import { sameComparison, UNCOMMITTED, type ChangeMarksDto, type ComparisonDto } from '../../shared/changes';
import { readComparison } from '../changes/comparisonStore';
import type { RefreshGate } from '../changes/refreshGate';
import { startRefreshPolling } from '../changes/refreshPolling';
import { treeMarks, type TreeMarks } from './filesModel';

// The change marks of one Files tree (106), refreshed at the pace of Changes. A session's tree follows the comparison
// chosen in Changes, which it only reads; a workspace or project tree shows the uncommitted changes. The panel is one
// instance per view key, so marks of another scope or worktree are never shown.
// `chosen` is the worktree whose comparison is followed, when `worktree` only names the directory shown (124).
export function useChangeMarks(scope: ShellScopeDto, worktree: string | null, session: boolean, enabled = true, chosen = worktree): { marks: TreeMarks | null; refresh(): void } {
  const [marks, setMarks] = useState<TreeMarks | null>(null);
  const gateRef = useRef<RefreshGate | null>(null);
  const { kind, id, project } = scope;

  useEffect(() => {
    // Marks of another project are never shown under this one (113).
    setMarks(null);
    if (!enabled) return;
    const target: ShellScopeDto = { kind, id, ...(project === undefined ? {} : { project }) };
    let stopped = false;
    // The last read as text: an equal one causes no render.
    let shown = 'null';
    let lastComparison: ComparisonDto | null = null;
    const show = (next: ChangeMarksDto | null): void => {
      const text = JSON.stringify(next);
      if (text === shown) return;
      shown = text;
      setMarks(next === null ? null : treeMarks(next));
    };
    const wantedNow = (): Promise<ComparisonDto> => (session ? readComparison(id, chosen, project) : Promise.resolve(UNCOMMITTED));
    const polling = startRefreshPolling(async () => {
      const wanted = await wantedNow();
      if (stopped) return;
      if (lastComparison !== null && !sameComparison(lastComparison, wanted)) show(null);
      lastComparison = wanted;
      let next: ChangeMarksDto | null = null;
      try {
        next = await window.seh.changes.marks(target, worktree, wanted);
      } catch {
        // No marks and no message; an earlier mark does not stay.
      }
      const after = await wantedNow();
      if (!stopped && sameComparison(after, wanted)) show(next);
    });
    gateRef.current = polling.gate;
    return () => {
      stopped = true;
      polling.stop();
      gateRef.current = null;
    };
  }, [kind, id, project, worktree, chosen, session, enabled]);

  const refresh = useCallback(() => gateRef.current?.now(), []);
  return { marks, refresh };
}
