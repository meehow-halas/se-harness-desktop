import { useEffect, useRef, useState } from 'react';
import type { CostAggregateDto, CostSummaryDto } from '../../shared/api';
import { NO_USAGE } from './costFormat';

// Cost values of every listed project, merged by id (015). Refetched when the main process pushes a change (at most
// once a second there). Values change in place: no loading state after the first load, so no layout shift.
export interface CostMaps {
  projects: Record<string, CostAggregateDto>;
  workspaces: Record<string, CostAggregateDto>;
  sessions: Record<string, CostAggregateDto>;
}

export type CostKind = keyof CostMaps;

// The value for one node: undefined while the first summary is loading, else its aggregate (NO_USAGE when absent).
export function valueFor(costs: CostMaps | null, kind: CostKind, id: string): CostAggregateDto | undefined {
  if (costs === null) return undefined;
  return costs[kind][id] ?? NO_USAGE;
}

export function mergeSummaries(ids: readonly string[], summaries: readonly CostSummaryDto[]): CostMaps {
  const maps: CostMaps = { projects: {}, workspaces: {}, sessions: {} };
  ids.forEach((id, i) => {
    const s = summaries[i];
    if (s === undefined) return;
    maps.projects[id] = s.project;
    Object.assign(maps.workspaces, s.workspaces);
    Object.assign(maps.sessions, s.sessions);
  });
  return maps;
}

export function useCostSummaries(projectIds: readonly string[]): { costs: CostMaps | null; error: boolean } {
  const [state, setState] = useState<{ costs: CostMaps | null; error: boolean }>({ costs: null, error: false });
  // The ids are read through a ref, so the effect re-runs only when the set of ids changes (keyed below).
  const idsRef = useRef<readonly string[]>(projectIds);
  useEffect(() => {
    idsRef.current = projectIds;
  });
  const key = JSON.stringify(projectIds);
  useEffect(() => {
    let active = true;
    // Overlapping refreshes can resolve out of order; only the newest request may write.
    let latest = 0;
    const refresh = () => {
      const seq = ++latest;
      const ids = [...idsRef.current];
      Promise.all(ids.map((id) => window.seh.costs.summary(id))).then(
        (summaries) => {
          if (active && seq === latest) setState({ costs: mergeSummaries(ids, summaries), error: false });
        },
        () => {
          if (active && seq === latest) setState((prev) => ({ ...prev, error: true }));
        },
      );
    };
    refresh();
    const off = window.seh.costs.onChanged(refresh);
    return () => {
      active = false;
      off();
    };
  }, [key]);
  return state;
}
