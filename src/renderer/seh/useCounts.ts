import { useCallback, useEffect, useState } from 'react';
import type { ShellScopeDto } from '../../shared/api';

// The numbers of the project select in Changes (113). The last ones stay while a new count runs.
const cache = new Map<string, Record<string, number | null>>();

export function useProjectCounts(scope: ShellScopeDto, enabled: boolean): { counts: Record<string, number | null>; reload(): void } {
  const { kind, id } = scope;
  const view = `${kind}:${id}`;
  const [, setRead] = useState(0);
  const reload = useCallback(() => {
    if (!enabled || typeof window.seh.changes.counts !== 'function') return;
    window.seh.changes.counts({ kind, id }).then(
      (next) => {
        cache.set(view, next);
        setRead((n) => n + 1);
      },
      () => undefined,
    );
  }, [kind, id, view, enabled]);
  useEffect(() => {
    reload();
    window.addEventListener('focus', reload);
    return () => window.removeEventListener('focus', reload);
  }, [reload]);
  return { counts: enabled ? (cache.get(view) ?? {}) : {}, reload };
}
