import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { ArchiveListGroupDto, ArchiveListSessionDto } from '../../shared/api';
import { StoredOutputViewer } from './StoredOutputViewer';
import { CostSection } from './CostSection';
import { projectMenuItems, type ProjectAction } from './objectMenus';
import { Icon } from '../ui/Icon';
import { Menu, useMenu } from '../ui/Menu';
import { CostValue } from '../cost/CostValue';
import { formatCost } from '../cost/costFormat';
import { useCostSummaries, valueFor } from '../cost/useCostSummary';
import { Banner } from '../ui/Banner';
import { reasonOf } from './reasonOf';
import { Modal } from './dialogs';
import {
  ARCHIVE_PAGE_SIZE,
  ARCHIVE_STATUS_FILTERS,
  archiveGroupsFor,
  archiveSummaryText,
  pageOf,
  type ArchiveStatusFilter,
} from './archiveFilter';
import { Select } from '../ui/Select';
import { sessionStatusView } from '../status/sessionStatus';
import { ARCHIVE_STATUS_LABELS } from './archiveFilter';

// Project details (014): the top bar, the cost region reserved for 015, and the Archive section with the stored
// output viewer beside it (two columns above 720 px, stacked below).

// The status text of an archive row (025): the one ended status (Exited (<code>), Killed, Lost). A running row shows its
// live label when one is given; an archived row stored as running has no known end, so it shows Unknown.
export function archiveStatusText(s: Pick<ArchiveListSessionDto, 'status' | 'exitCode' | 'archived'>, liveLabel?: string): string {
  if (s.status === 'running') return s.archived || liveLabel === undefined ? 'Unknown' : liveLabel;
  return sessionStatusView(s).label;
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

// The sections of project details: Overview, Costs and the Archive (list with the stored output viewer beside it).
export type DetailsTab = 'overview' | 'costs' | 'archive';
const DETAILS_TABS: ReadonlyArray<{ id: DetailsTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'costs', label: 'Costs' },
  { id: 'archive', label: 'Archive' },
];

type Load = { state: 'loading' } | { state: 'ready'; groups: ArchiveListGroupDto[] } | { state: 'error'; reason: string };

export function ProjectDetailsView({
  project,
  initialSessionId,
  onBack,
  onAction,
  onWorkspaceRestored,
  onToast,
}: {
  project: { id: string; name: string };
  initialSessionId: string | null;
  onBack(): void;
  // From the project menu; "Project details" is not offered here.
  onAction(action: ProjectAction): void;
  // A workspace came back from the archive (019): the parent reloads the tree and shows the toast.
  onWorkspaceRestored(restored: { id: string; name: string; sessions: number; moved: boolean }): void;
  onToast(text: string): void;
}) {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [restoring, setRestoring] = useState<Record<string, { busy: boolean; error: string | null }>>({});
  // The archive row whose stored output is shown (014): null shows the viewer's "Select a session" state.
  const [viewing, setViewing] = useState<ArchiveListSessionDto | null>(null);
  const [tab, setTab] = useState<DetailsTab>('overview');
  const heading = useRef<HTMLHeadingElement>(null);
  const menu = useMenu();
  // Filter and paging of the archive list (019 revision). Expanded workspaces are kept per project in uiState.
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<ArchiveStatusFilter>('all');
  const [shownBy, setShownBy] = useState<Record<string, number>>({});
  const [expanded, setExpanded] = useState<string[] | null>(null);
  const searchId = useId();
  const statusId = useId();
  const expandedKey = `archive.expanded.${project.id}`;
  // Cost of each archived session for the archive rows (015 D11), whatever the "Include archived" filter says.
  const { costs, error: costError } = useCostSummaries([project.id]);
  const projectCost = formatCost(valueFor(costs, 'projects', project.id), { error: costError });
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

  // Expanded workspaces: loaded once per project, saved on every change after that.
  useEffect(() => {
    let cancelled = false;
    void window.seh.uiState.get(expandedKey, []).then((value) => {
      if (!cancelled) setExpanded(Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : []);
    }, () => {
      if (!cancelled) setExpanded([]);
    });
    return () => {
      cancelled = true;
    };
  }, [expandedKey]);
  useEffect(() => {
    if (expanded !== null) void window.seh.uiState.set(expandedKey, expanded);
  }, [expanded, expandedKey]);

  // A session opened from the 006 D15 button starts selected (014), and its workspace opens.
  useEffect(() => {
    if (load.state !== 'ready' || initialSessionId === null || viewing !== null) return;
    const owner = load.groups.find((g) => g.sessions.some((s) => s.id === initialSessionId));
    const found = owner?.sessions.find((s) => s.id === initialSessionId);
    if (!owner || !found) return;
    setViewing(found);
    setTab('archive');
    setExpanded((prev) => (prev === null || prev.includes(owner.workspaceId) ? prev : [...prev, owner.workspaceId]));
  }, [load, initialSessionId, viewing]);

  const groups = useMemo(() => (load.state === 'ready' ? load.groups : []), [load]);
  const views = useMemo(() => archiveGroupsFor(groups, query, status), [groups, query, status]);

  // Arrow keys, Home and End move between the tabs (roving focus, WAI tabs pattern).
  function onTabKey(e: KeyboardEvent<HTMLDivElement>) {
    const index = DETAILS_TABS.findIndex((t) => t.id === tab);
    const last = DETAILS_TABS.length - 1;
    const next =
      e.key === 'ArrowRight' ? (index + 1) % DETAILS_TABS.length
      : e.key === 'ArrowLeft' ? (index - 1 + DETAILS_TABS.length) % DETAILS_TABS.length
      : e.key === 'Home' ? 0
      : e.key === 'End' ? last
      : -1;
    if (next < 0) return;
    e.preventDefault();
    const id = DETAILS_TABS[next].id;
    setTab(id);
    requestAnimationFrame(() => document.getElementById(`details-tab-${id}`)?.focus());
  }

  // Overview counts come from the archive list; the cost is the project total, as in the tree.
  const archivedWorkspaces = groups.filter((g) => g.workspaceArchived).length;
  const archivedSessions = groups.reduce((n, g) => n + g.sessions.filter((s) => s.archived).length, 0);

  function toggleGroup(workspaceId: string) {
    setExpanded((prev) => {
      const list = prev ?? [];
      return list.includes(workspaceId) ? list.filter((x) => x !== workspaceId) : [...list, workspaceId];
    });
  }

  // Restore an archived workspace (019): no confirmation; the group leaves the list on success.
  async function restoreGroup(g: ArchiveListGroupDto) {
    if (restoring[g.workspaceId]?.busy) return;
    setRestoring((prev) => ({ ...prev, [g.workspaceId]: { busy: true, error: null } }));
    try {
      const result = await window.seh.projects.restoreWorkspace(g.workspaceId);
      setRestoring((prev) => ({ ...prev, [g.workspaceId]: { busy: false, error: null } }));
      if (result.status === 'not-archived') onToast(`"${g.workspaceName}" is not archived any more.`);
      else {
        // The restored group is gone: focus goes to this page's heading until the parent moves it to the tree node.
        heading.current?.focus();
        onWorkspaceRestored({ id: g.workspaceId, name: g.workspaceName, sessions: result.sessions, moved: result.moved.length > 0 });
      }
      refresh();
    } catch (err) {
      const reason = reasonOf(err);
      setRestoring((prev) => ({
        ...prev,
        [g.workspaceId]: { busy: false, error: `Could not restore "${g.workspaceName}". ${reason}. Nothing was changed.` },
      }));
    }
  }

  return (
    <section className="project-details" aria-label={`Project details: ${project.name}`}>
      <header className="project-details__bar">
        <div className="project-details__nav">
          <button type="button" className="ghost compact" onClick={onBack}>
            <Icon name="back" />
            Back to canvas
          </button>
        </div>
        <div className="project-details__title-row">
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
        </div>
      </header>

      <div role="tablist" aria-label="Project sections" className="project-details__tabs" onKeyDown={onTabKey}>
        {DETAILS_TABS.map((t) => (
          <button
            key={t.id}
            id={`details-tab-${t.id}`}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls={`details-panel-${t.id}`}
            tabIndex={tab === t.id ? 0 : -1}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' ? (
        <div role="tabpanel" id="details-panel-overview" aria-labelledby="details-tab-overview" className="project-overview">
          <dl className="project-overview__facts">
            <div>
              <dt>Archived workspaces</dt>
              <dd>{load.state === 'ready' ? archivedWorkspaces : '…'}</dd>
            </div>
            <div>
              <dt>Archived sessions</dt>
              <dd>{load.state === 'ready' ? archivedSessions : '…'}</dd>
            </div>
            <div>
              <dt>Project cost</dt>
              <dd>
                <CostValue className="project-overview__cost" agg={valueFor(costs, 'projects', project.id)} error={costError} />
                {/* The full cost sentence (marks, tokens, records without a price) for sighted readers. Screen readers get it
                    once, from the cost value's description above. */}
                {projectCost.description !== '' ? (
                  <p className="project-overview__cost-note" aria-hidden="true">
                    {projectCost.description}
                  </p>
                ) : null}
              </dd>
            </div>
          </dl>
        </div>
      ) : null}

      {tab === 'costs' ? (
        <div role="tabpanel" id="details-panel-costs" aria-labelledby="details-tab-costs" className="project-details__panel">
          <CostSection projectId={project.id} />
        </div>
      ) : null}

      {tab === 'archive' ? (
      <div role="tabpanel" id="details-panel-archive" aria-labelledby="details-tab-archive" className="project-details__panel">
      <section aria-labelledby="archive-heading" className="project-details__archive">
        <div className="archive-toolbar" role="search">
          <h2 id="archive-heading">Archive</h2>
          <label className="archive-toolbar__field" htmlFor={searchId}>
            <span>Filter sessions</span>
            <input id={searchId} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name or harness" />
          </label>
          <label className="archive-toolbar__field" htmlFor={statusId}>
            <span>Status</span>
            <Select id={statusId} value={status} onChange={(e) => setStatus(e.target.value as ArchiveStatusFilter)}>
              {ARCHIVE_STATUS_FILTERS.map((f) => (
                <option key={f} value={f}>
                  {ARCHIVE_STATUS_LABELS[f]}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <div className="project-details__body">
          <div className="project-details__list">
            <div className="project-details__list-scroll">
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
                <div className="empty-state empty-state--start">
                  <p>Nothing archived yet. Deleted sessions and workspaces appear here with their output.</p>
                </div>
              ) : null}
              {load.state === 'ready' && groups.length > 0 && views.length === 0 ? (
                <div className="empty-state empty-state--start">
                  <p>No sessions match the filter.</p>
                  <button type="button" onClick={() => { setQuery(''); setStatus('all'); }}>
                    Clear filter
                  </button>
                </div>
              ) : null}
              {views.map(({ group: g, matching }) => {
                const open = (expanded ?? []).includes(g.workspaceId);
                const panelId = `archive-panel-${g.workspaceId}`;
                const restoreState = restoring[g.workspaceId];
                const shown = shownBy[g.workspaceId] ?? ARCHIVE_PAGE_SIZE;
                const page = pageOf(matching, shown);
                return (
                  <section key={g.workspaceId} aria-label={`Workspace ${g.workspaceName}`} className="archive-section">
                    <div className="archive-group-row">
                      <h3 className="archive-group">
                        <button
                          type="button"
                          className="archive-group__toggle"
                          aria-expanded={open}
                          aria-controls={panelId}
                          onClick={() => toggleGroup(g.workspaceId)}
                        >
                          <Icon name={open ? 'chevron-down' : 'chevron-right'} />
                          {` ${g.workspaceName}`}
                          {g.workspaceArchived ? ' (archived workspace)' : ''}
                          {g.workspaceArchived && g.workspaceDeletedAt !== null ? (
                            <span className="archive-date" title={g.workspaceDeletedAt}>
                              {` deleted ${shortDateTime(g.workspaceDeletedAt)}`}
                            </span>
                          ) : null}
                          <span className="archive-group__summary">{archiveSummaryText(g.sessions)}</span>
                        </button>
                      </h3>
                      {g.workspaceArchived ? (
                        <button
                          type="button"
                          className="archive-restore"
                          aria-label={`Restore workspace ${g.workspaceName}`}
                          onClick={() => void restoreGroup(g)}
                          disabled={restoreState?.busy === true}
                          aria-busy={restoreState?.busy === true}
                        >
                          {restoreState?.busy ? 'Restoring…' : 'Restore'}
                        </button>
                      ) : null}
                    </div>
                    {restoreState?.error ? (
                      <Banner tone="error" role="alert">
                        <p>{restoreState.error}</p>
                        <button type="button" onClick={() => void restoreGroup(g)}>
                          Try again
                        </button>
                      </Banner>
                    ) : null}
                    {open ? (
                      <div id={panelId} className="archive-panel">
                        {matching.length === 0 ? (
                          <p className="archive-panel__empty">No sessions in this workspace.</p>
                        ) : (
                          <table className="archive-table" aria-label={`Sessions of ${g.workspaceName}`}>
                            <thead>
                              <tr>
                                <th scope="col">Session</th>
                                <th scope="col">Harness</th>
                                <th scope="col">Status</th>
                                <th scope="col">Date</th>
                                <th scope="col">Cost</th>
                              </tr>
                            </thead>
                            <tbody>
                              {page.visible.map((s) => {
                                const selected = viewing?.id === s.id;
                                const date = archiveDateOf(s);
                                return (
                                  <tr key={s.id} className="archive-table__row">
                                    <td>
                                      <button
                                        type="button"
                                        className="archive-row"
                                        aria-current={selected ? 'true' : undefined}
                                        title={date.iso ?? undefined}
                                        onClick={() => setViewing(s)}
                                      >
                                        {selected ? <span aria-hidden="true" className="archive-row__marker">▸</span> : null}
                                        <span className="archive-name">{s.name}</span>
                                      </button>
                                    </td>
                                    <td>{s.harnessName}</td>
                                    <td>{archiveStatusText(s)}</td>
                                    <td className="archive-date">
                                      {/* 024 D7: a session deleted with its workspace shows "deleted" only; the date stays as hidden text. */}
                                      {date.iso !== null && date.label === 'deleted' && g.workspaceArchived && g.workspaceDeletedAt !== null && shortDateTime(date.iso) === shortDateTime(g.workspaceDeletedAt) ? (
                                        <>
                                          {date.label}
                                          <span className="visually-hidden"> {shortDateTime(date.iso)}</span>
                                        </>
                                      ) : date.iso !== null ? `${date.label} ${shortDateTime(date.iso)}` : date.label}
                                    </td>
                                    <td>
                                      <CostValue className="archive-cost" agg={valueFor(costs, 'sessions', s.id)} error={costError} />
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        )}
                        {page.remaining > 0 ? (
                          <button type="button" className="archive-more" onClick={() => setShownBy((prev) => ({ ...prev, [g.workspaceId]: shown + page.next }))}>
                            {`Show ${page.next} more (${page.remaining} left)`}
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </section>
                );
              })}
            </div>
          </div>
        </div>
      </section>
      </div>
      ) : null}

      {viewing !== null ? (
        <Modal title={`Output of "${viewing.name}"`} output onClose={() => setViewing(null)}>
          <StoredOutputViewer session={viewing} />
        </Modal>
      ) : null}
    </section>
  );
}
