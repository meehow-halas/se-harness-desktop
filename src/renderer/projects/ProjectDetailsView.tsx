import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ArchiveListGroupDto, ArchiveListSessionDto } from '../../shared/api';
import { StoredOutputViewer } from './StoredOutputViewer';
import { CostSection } from './CostSection';
import { projectMenuItems, type ProjectAction } from './objectMenus';
import { Icon } from '../ui/Icon';
import { Menu, useMenu } from '../ui/Menu';
import { CostValue } from '../cost/CostValue';
import { useCostSummaries, valueFor } from '../cost/useCostSummary';
import { Banner } from '../ui/Banner';

// Project details (014): the top bar, the cost region reserved for 015, and the Archive section with the stored
// output viewer beside it (two columns above 720 px, stacked below).

// The state part of an archive row's status text (exit code, killed, lost). The date is shown separately.
export function archiveStatusText(s: Pick<ArchiveListSessionDto, 'status' | 'exitCode'>): string {
  if (s.status === 'running') return 'Running';
  if (s.status === 'exited') return `exited (${s.exitCode ?? '?'})`;
  if (s.status === 'killed') return 'killed';
  return 'lost';
}

// The date of a row: the deletion for an archived session, the end for an ended one.
export function archiveDateOf(s: Pick<ArchiveListSessionDto, 'archived' | 'deletedAt' | 'endedAt'>): { label: 'deleted' | 'ended'; iso: string | null } {
  if (s.archived) return { label: 'deleted', iso: s.deletedAt };
  return { label: 'ended', iso: s.endedAt };
}

// Short local date and time; the full ISO value is the tooltip.
export function shortDateTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' });
}

// Newest deletion (or end) first.
export function sortNewestFirst(sessions: readonly ArchiveListSessionDto[]): ArchiveListSessionDto[] {
  const key = (s: ArchiveListSessionDto) => archiveDateOf(s).iso ?? '';
  return [...sessions].sort((a, b) => (key(a) < key(b) ? 1 : key(a) > key(b) ? -1 : 0));
}

type Load = { state: 'loading' } | { state: 'ready'; groups: ArchiveListGroupDto[] } | { state: 'error'; reason: string };

export function ProjectDetailsView({
  project,
  initialSessionId,
  onBack,
  onAction,
}: {
  project: { id: string; name: string };
  initialSessionId: string | null;
  onBack(): void;
  // From the project menu; "Project details" is not offered here.
  onAction(action: ProjectAction): void;
}) {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  // The archive row whose stored output is shown (014): null shows the viewer's "Select a session" state.
  const [viewing, setViewing] = useState<ArchiveListSessionDto | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const menu = useMenu();
  // Cost of each archived session for the archive rows (015 D11), whatever the "Include archived" filter says.
  const { costs, error: costError } = useCostSummaries([project.id]);
  // Focus moves to the heading when the view opens (014).
  useEffect(() => heading.current?.focus(), []);

  const refresh = useCallback(() => {
    setLoad({ state: 'loading' });
    window.seh.projects.archiveList(project.id).then(
      (groups) => setLoad({ state: 'ready', groups }),
      (err: unknown) => setLoad({ state: 'error', reason: err instanceof Error ? err.message : String(err) }),
    );
  }, [project.id]);

  useEffect(() => refresh(), [refresh]);

  // A session opened from the 006 D15 button starts selected (014).
  useEffect(() => {
    if (load.state !== 'ready' || initialSessionId === null || viewing !== null) return;
    const found = load.groups.flatMap((g) => g.sessions).find((s) => s.id === initialSessionId);
    if (found) setViewing(found);
  }, [load, initialSessionId, viewing]);

  const groups = useMemo(() => (load.state === 'ready' ? load.groups : []), [load]);

  return (
    <section className="project-details" aria-label={`Project details: ${project.name}`} data-viewing={viewing !== null ? 'true' : 'false'}>
      <header className="project-details__bar">
        <button type="button" className="ghost compact" onClick={onBack}>
          <Icon name="back" />
          Back to canvas
        </button>
        <h1 ref={heading} tabIndex={-1} className="project-details__name" title={project.name}>
          {project.name}
        </h1>
        <span className="project-details__spacer" />
        <button
          type="button"
          className="icon-button compact"
          aria-label="Project actions"
          title="Project actions"
          aria-haspopup="menu"
          aria-expanded={menu.isOpen}
          onClick={(e) => menu.toggleFrom(e.currentTarget)}
        >
          <Icon name="more" />
        </button>
        <Menu menu={menu} label="Project actions" items={projectMenuItems(onAction).filter((item) => item.key !== 'details')} />
      </header>

      <CostSection projectId={project.id} />

      <section aria-labelledby="archive-heading" className="project-details__archive">
        <h2 id="archive-heading">Archive</h2>
        <div className="project-details__body" data-viewing={viewing !== null ? 'true' : 'false'}>
          <div className="project-details__list">
            {load.state === 'loading' ? (
              <ul aria-busy="true" aria-label="Loading the archive">
                {[0, 1, 2].map((i) => (
                  <li key={i} className="archive-skeleton" />
                ))}
              </ul>
            ) : null}
            {load.state === 'error' ? (
              <Banner tone="error" role="alert">
                <p>{`Could not load the archive. ${load.reason}`}</p>
                <button type="button" onClick={refresh}>
                  Retry
                </button>
              </Banner>
            ) : null}
            {load.state === 'ready' && groups.length === 0 ? (
              <div className="empty-state">
                <p>Nothing archived yet. Deleted sessions and workspaces appear here with their output.</p>
              </div>
            ) : null}
            {load.state === 'ready'
              ? groups.map((g) => (
                  <section key={g.workspaceId} aria-label={`Workspace ${g.workspaceName}`}>
                    <h3 className="archive-group">
                      {g.workspaceName}
                      {g.workspaceArchived ? ' (archived workspace)' : ''}
                      {g.workspaceArchived && g.workspaceDeletedAt !== null ? (
                        <span className="archive-date" title={g.workspaceDeletedAt}>
                          {` deleted ${shortDateTime(g.workspaceDeletedAt)}`}
                        </span>
                      ) : null}
                    </h3>
                    <ul>
                      {sortNewestFirst(g.sessions).map((s) => {
                        const selected = viewing?.id === s.id;
                        const date = archiveDateOf(s);
                        return (
                          <li key={s.id} className="archive-item">
                            <button
                              type="button"
                              className="archive-row"
                              aria-current={selected ? 'true' : undefined}
                              title={date.iso ?? undefined}
                              onClick={() => setViewing(s)}
                            >
                              {selected ? <span aria-hidden="true" className="archive-row__marker">▸</span> : null}
                              <span className="archive-name">{s.name}</span>
                              <span className="archive-harness">{s.harnessName}</span>
                              <span className="archive-status">{archiveStatusText(s)}</span>
                              <span className="archive-date">
                                {date.iso !== null ? `${date.label} ${shortDateTime(date.iso)}` : date.label}
                              </span>
                            </button>
                            <CostValue className="archive-cost" agg={valueFor(costs, 'sessions', s.id)} error={costError} />
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))
              : null}
          </div>
          <div className="project-details__viewer">
            <StoredOutputViewer session={viewing} onBack={() => setViewing(null)} />
          </div>
        </div>
      </section>
    </section>
  );
}
