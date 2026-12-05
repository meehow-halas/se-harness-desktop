import { useCallback, useEffect, useRef, useState } from 'react';
import type { ArchivedProjectDto, RestoreResultDto } from '../../shared/api';
import { DeleteProjectDialog } from '../sessions/SessionDialogs';
import { Banner } from '../ui/Banner';
import { Icon } from '../ui/Icon';
import { SkeletonRows } from '../ui/Skeleton';
import { shortDateTime } from './ProjectDetailsView';
import { countOf, reasonOf } from './reasonOf';

// Archived projects (019): a right-viewport page listing every archived project, newest archive first. Each row has
// "Restore" (no confirmation: reversible) and "Delete permanently…" (the 014 hard delete dialog, unchanged).

export function archivedCountsText(p: Pick<ArchivedProjectDto, 'workspaces' | 'sessions'>): string {
  return `${countOf(p.workspaces, 'workspace', 'workspaces')}, ${countOf(p.sessions, 'session', 'sessions')}`;
}

type Load = { state: 'loading' } | { state: 'ready'; projects: ArchivedProjectDto[] } | { state: 'error'; reason: string };
type RowState = { busy: boolean; error: string | null };


export function ArchivedProjectsView({
  refreshKey,
  onBack,
  onRestored,
  onToast,
}: {
  // Changes when an archive or restore happens elsewhere, so an open page reloads.
  refreshKey: number;
  onBack(): void;
  // A restore finished with a result: the parent shows the toast and reloads the tree.
  onRestored(project: { id: string; name: string }, result: Exclude<RestoreResultDto, { status: 'not-archived' }>): void;
  onToast(text: string): void;
}) {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [rows, setRows] = useState<Record<string, RowState>>({});
  const [deleting, setDeleting] = useState<ArchivedProjectDto | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  const refresh = useCallback(() => {
    setLoad({ state: 'loading' });
    window.seh.projects.archivedList().then(
      (projects) => setLoad({ state: 'ready', projects }),
      (err: unknown) => setLoad({ state: 'error', reason: reasonOf(err) }),
    );
  }, []);
  useEffect(() => refresh(), [refresh, refreshKey]);

  const setRow = (id: string, state: RowState) => setRows((prev) => ({ ...prev, [id]: state }));

  async function restore(p: ArchivedProjectDto) {
    if (rows[p.id]?.busy) return;
    setRow(p.id, { busy: true, error: null });
    try {
      const result = await window.seh.projects.restoreProject(p.id);
      if (result.status === 'not-archived') {
        onToast(`"${p.name}" is not archived any more.`);
        refresh();
        return;
      }
      // The restored row is gone: focus stays on this page's heading until the parent moves it to the tree node.
      heading.current?.focus();
      setLoad((prev) => (prev.state === 'ready' ? { state: 'ready', projects: prev.projects.filter((x) => x.id !== p.id) } : prev));
      onRestored({ id: p.id, name: p.name }, result);
    } catch (err) {
      setRow(p.id, { busy: false, error: `Could not restore "${p.name}". ${reasonOf(err)}. Nothing was changed.` });
    }
  }

  return (
    <section className="project-details archived-projects" aria-label="Archived projects">
      <header className="project-details__bar">
        <button type="button" className="ghost compact" onClick={onBack}>
          <Icon name="back" />
          Back to canvas
        </button>
        <h1 ref={heading} tabIndex={-1} className="project-details__name">
          Archived projects
        </h1>
      </header>
      <div className="archived-projects__body">
        {load.state === 'loading' ? <SkeletonRows count={3} label="Loading archived projects" /> : null}
        {load.state === 'error' ? (
          <Banner tone="error" role="alert">
            <p>{`Could not load archived projects. ${load.reason}`}</p>
            <button type="button" onClick={refresh}>
              Retry
            </button>
          </Banner>
        ) : null}
        {load.state === 'ready' && load.projects.length === 0 ? (
          <div className="empty-state">
            <p>No archived projects. Projects you archive appear here.</p>
          </div>
        ) : null}
        {load.state === 'ready' && load.projects.length > 0 ? (
          <ul className="archived-projects__list">
            {load.projects.map((p) => {
              const row = rows[p.id] ?? { busy: false, error: null };
              return (
                <li key={p.id} className="archived-projects__row">
                  <div className="archived-projects__text">
                    <span className="archive-name">{p.name}</span>
                    <span className="archive-date" title={p.archivedAt}>{`archived ${shortDateTime(p.archivedAt)}`}</span>
                    <span className="archive-harness">{archivedCountsText(p)}</span>
                  </div>
                  <button
                    type="button"
                    className="archive-restore"
                    aria-label={`Restore ${p.name}`}
                    onClick={() => void restore(p)}
                    disabled={row.busy}
                    aria-busy={row.busy}
                  >
                    {row.busy ? 'Restoring…' : 'Restore'}
                  </button>
                  <button
                    type="button"
                    className="destructive archive-restore"
                    aria-label={`Delete permanently ${p.name}`}
                    onClick={() => setDeleting(p)}
                    disabled={row.busy}
                  >
                    Delete permanently…
                  </button>
                  {row.error !== null ? (
                    <Banner tone="error" role="alert">
                      <p>{row.error}</p>
                      <button type="button" onClick={() => void restore(p)}>
                        Try again
                      </button>
                    </Banner>
                  ) : null}
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
      {deleting !== null ? (
        <DeleteProjectDialog
          project={deleting}
          onDeleted={() => {
            setDeleting(null);
            refresh();
          }}
          onClose={() => setDeleting(null)}
        />
      ) : null}
    </section>
  );
}
