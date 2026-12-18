import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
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
import { Modal } from '../ui/Dialog';
import {
  ARCHIVE_PAGE_SIZE,
  ARCHIVE_STATUS_FILTERS,
  archiveGroupsFor,
  archiveSummaryText,
  pageOf,
  type ArchiveStatusFilter,
} from './archiveFilter';
import { Select, SearchField } from '../ui/Forms';
import { DataTable } from '../ui/Table';
import { TabPanelBox, Tabs } from '../ui/Tabs';
import { sessionStatusView } from '../status/sessionStatus';
import { ARCHIVE_STATUS_LABELS } from './archiveFilter';
import { Button } from '../ui/Button';
import { ExportOwnerButton, ownerKey, useOwnerCounts, useOwnerExport } from '../artifacts/ArchiveExport';
import { EmptyState } from '../ui/EmptyState';
import { DeleteArchivedSessionDialog, DeleteArchivedWorkspaceDialog } from '../sessions/SessionDialogs';
import { STRINGS } from './strings';
import { SessionLimitSection } from './SessionLimitSection';

// Project details (014): the top bar, the cost region reserved for 015, and the Archive section with the stored
// output viewer beside it (two columns above 720 px, stacked below).

// The status text of an archive row (025): the one ended status (Exited (<code>), Killed, Lost). A running row shows its
// live label when one is given; an archived row stored as running has no known end, so it shows Unknown.
export function archiveStatusText(s: Pick<ArchiveListSessionDto, 'status' | 'exitCode' | 'archived'>, liveLabel?: string): string {
  if (s.status === 'running') return s.archived || liveLabel === undefined ? 'Unknown' : liveLabel;
  return sessionStatusView(s).label;
}

// The date of a row: the deletion for an archived session, the end for an ended one.
export function archiveDateOf(s: Pick<ArchiveListSessionDto, 'archived' | 'deletedAt' | 'endedAt'>): { label: 'archived' | 'ended'; iso: string | null } {
  if (s.archived) return { label: 'archived', iso: s.deletedAt };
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
  openTab,
  onOpenTabApplied,
  onBack,
  onAction,
  onWorkspaceRestored,
  onToast,
}: {
  project: { id: string; name: string };
  initialSessionId: string | null;
  // Shows this tab when set (045 toast "Show archive"); a new object each request.
  openTab?: { tab: DetailsTab; nonce: number } | null;
  onOpenTabApplied?(): void;
  onBack(): void;
  // From the project menu; "Project details" is not offered here.
  onAction(action: ProjectAction): void;
  // A workspace came back from the archive (019): the parent reloads the tree and shows the toast.
  onWorkspaceRestored(restored: { id: string; name: string; sessions: number; moved: boolean }): void;
  onToast(text: string, options?: { timeoutMs?: number }): void;
}) {
  const [load, setLoad] = useState<Load>({ state: 'loading' });
  const [restoring, setRestoring] = useState<Record<string, { busy: boolean; error: string | null }>>({});
  // Permanent delete of an archived workspace (028): the group whose dialog is open, and the status text after success.
  const [deleteTarget, setDeleteTarget] = useState<ArchiveListGroupDto | null>(null);
  const [deletedNotice, setDeletedNotice] = useState('');
  // Restore and permanent delete of one archived session (048), per row: busy and error, and the open delete dialog.
  const [sessionRestoring, setSessionRestoring] = useState<Record<string, { busy: boolean; error: string | null }>>({});
  const [sessionDeleteTarget, setSessionDeleteTarget] = useState<ArchiveListSessionDto | null>(null);
  // The archive row whose stored output is shown (014): null shows the viewer's "Select a session" state.
  const [viewing, setViewing] = useState<ArchiveListSessionDto | null>(null);
  const [tab, setTab] = useState<DetailsTab>('overview');
  const heading = useRef<HTMLHeadingElement>(null);
  const menu = useMenu();
  const exporter = useOwnerExport((name) => onToast(STRINGS.artifacts.exported(name), { timeoutMs: 5000 }));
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
  // Sessions archived or changed while the view is open (045 "Show archive" refreshes an open tab).
  useEffect(() => window.seh.sessions.onChanged(refresh), [refresh]);
  // A request from outside to show a tab (045 "Show archive"): applied once, then the parent clears it, so a later
  // remount does not reopen it.
  useEffect(() => {
    if (!openTab) return;
    setTab(openTab.tab);
    onOpenTabApplied?.();
  }, [openTab, onOpenTabApplied]);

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

  // A session opened from the 006 D15 button starts selected (014), and its workspace opens. Once only: closing the
  // dialog must not reopen it.
  const initialOpened = useRef(false);
  useEffect(() => {
    if (initialOpened.current || load.state !== 'ready' || initialSessionId === null) return;
    const owner = load.groups.find((g) => g.sessions.some((s) => s.id === initialSessionId));
    const found = owner?.sessions.find((s) => s.id === initialSessionId);
    if (!owner || !found) return;
    initialOpened.current = true;
    setViewing(found);
    setTab('archive');
    setExpanded((prev) => (prev === null || prev.includes(owner.workspaceId) ? prev : [...prev, owner.workspaceId]));
  }, [load, initialSessionId]);

  const groups = useMemo(() => (load.state === 'ready' ? load.groups : []), [load]);
  const views = useMemo(() => archiveGroupsFor(groups, query, status), [groups, query, status]);
  // Owners an Archive export button exists for: archived workspaces and archived sessions (078).
  const exportOwners = useMemo(
    () => groups.flatMap((g) => [...(g.workspaceArchived ? [{ kind: 'workspace' as const, id: g.workspaceId }] : []), ...g.sessions.filter((s) => s.archived).map((s) => ({ kind: 'session' as const, id: s.id }))]),
    [groups],
  );
  const exportCounts = useOwnerCounts(exportOwners);

  // Arrow keys, Home and End move between the tabs (roving focus, WAI tabs pattern).
  const archivedWorkspaces = groups.filter((g) => g.workspaceArchived).length;
  const archivedSessions = groups.reduce((n, g) => n + g.sessions.filter((s) => s.archived).length, 0);

  function toggleGroup(workspaceId: string) {
    setExpanded((prev) => {
      const list = prev ?? [];
      return list.includes(workspaceId) ? list.filter((x) => x !== workspaceId) : [...list, workspaceId];
    });
  }

  // Restore an archived session (048): no confirmation. The row leaves the list on success; a status line names it.
  async function restoreSession(s: ArchiveListSessionDto, g: ArchiveListGroupDto) {
    if (sessionRestoring[s.id]?.busy) return;
    setSessionRestoring((prev) => ({ ...prev, [s.id]: { busy: true, error: null } }));
    try {
      const result = await window.seh.projects.restoreSession(s.id);
      setSessionRestoring((prev) => {
        const next = { ...prev };
        delete next[s.id];
        return next;
      });
      if (result.status === 'restored') {
        setDeletedNotice(`Session "${s.name}" restored to ${g.workspaceName}.`);
        heading.current?.focus();
      }
      refresh();
    } catch (err) {
      setSessionRestoring((prev) => ({
        ...prev,
        [s.id]: { busy: false, error: `Could not restore "${s.name}". ${reasonOf(err)}. Nothing was changed.` },
      }));
    }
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
      <p role="status" className="visually-hidden">
        {deletedNotice}
      </p>
      <header className="project-details__bar">
        <div className="project-details__nav">
          <Button type="button" className="ghost compact" onPress={onBack}>
            <Icon name="back" />
            Back to canvas
          </Button>
        </div>
        <div className="project-details__title-row">
          <h1 ref={heading} tabIndex={-1} className="project-details__name" title={project.name}>
            {project.name}
          </h1>
          <span className="project-details__spacer" />
          <Button
            type="button"
            className="icon-button compact"
            aria-label="Project actions"
            title="Project actions"
            aria-haspopup="menu"
            aria-expanded={menu.isOpen}
            onPress={(e) => menu.toggleFrom((e.target as HTMLElement))}
          >
            <Icon name="more" />
          </Button>
          <Menu menu={menu} label="Project actions" items={projectMenuItems(onAction).filter((item) => item.key !== 'details' && item.key !== 'shell' && item.key !== 'files' && item.key !== 'artifacts')} />
        </div>
      </header>

      <Tabs label="Project sections" rootClassName="project-details__strip" className="project-details__tabs" items={DETAILS_TABS} selectedId={tab} onSelectionChange={(id) => setTab(id as DetailsTab)}>

      {tab === 'overview' ? (
        <TabPanelBox id="overview" className="project-overview">
          <div className="details-panel__head">
            <h2 id="overview-heading">Overview</h2>
          </div>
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
          <SessionLimitSection projectId={project.id} />
        </TabPanelBox>
      ) : null}

      {tab === 'costs' ? (
        <TabPanelBox id="costs" className="project-details__panel">
          <CostSection projectId={project.id} />
        </TabPanelBox>
      ) : null}

      {tab === 'archive' ? (
      <TabPanelBox id="archive" className="project-details__panel">
      <section aria-labelledby="archive-heading" className="project-details__archive">
        <div className="details-panel__head">
          <h2 id="archive-heading">Archive</h2>
          {/* Filters share the heading line, at the right end (056 tab screens, filter row moved up). */}
          <div className="archive-toolbar" role="search">
            <SearchField id={searchId} label="Filter sessions" value={query} onChange={setQuery} placeholder="Name or harness" className="archive-toolbar__field" />
            <Select
              id={statusId}
              label="Status"
              className="archive-toolbar__field"
              selectedKey={status}
              onSelectionChange={(key) => setStatus(key as ArchiveStatusFilter)}
              options={ARCHIVE_STATUS_FILTERS.map((f) => ({ id: f, label: ARCHIVE_STATUS_LABELS[f] }))}
            />
          </div>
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
                  <Button type="button" onPress={refresh}>
                    Retry
                  </Button>
                </Banner>
              ) : null}
              {load.state === 'ready' && groups.length === 0 ? (
                <EmptyState icon="archive" text="Nothing archived yet. Archived sessions and workspaces appear here with their output." />
              ) : null}
              {load.state === 'ready' && groups.length > 0 && views.length === 0 ? (
                <EmptyState
                  icon="search"
                  text="No sessions match the filter."
                  action={
                    <Button type="button" onPress={() => { setQuery(''); setStatus('all'); }}>
                      Clear filter
                    </Button>
                  }
                />
              ) : null}
              {sessionDeleteTarget !== null ? (
                <DeleteArchivedSessionDialog
                  session={{ id: sessionDeleteTarget.id, name: sessionDeleteTarget.name }}
                  onDeleted={() => {
                    const name = sessionDeleteTarget.name;
                    setSessionDeleteTarget(null);
                    setSessionRestoring((prev) => {
                      const next = { ...prev };
                      delete next[sessionDeleteTarget.id];
                      return next;
                    });
                    setDeletedNotice(`Session "${name}" deleted permanently.`);
                    // The row is gone: focus goes to this page's heading, then the list reloads.
                    heading.current?.focus();
                    refresh();
                  }}
                  onClose={() => setSessionDeleteTarget(null)}
                />
              ) : null}
              {deleteTarget !== null ? (
                <DeleteArchivedWorkspaceDialog
                  workspace={{ id: deleteTarget.workspaceId, name: deleteTarget.workspaceName }}
                  onDeleted={() => {
                    setDeletedNotice(STRINGS.deleteWorkspace.deleted(deleteTarget.workspaceName));
                    setDeleteTarget(null);
                    // The deleted group is gone: focus goes to this page's heading, then the list reloads.
                    heading.current?.focus();
                    refresh();
                  }}
                  onClose={() => setDeleteTarget(null)}
                />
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
                        <Button
                          type="button"
                          className="archive-group__toggle"
                          aria-expanded={open}
                          aria-controls={panelId}
                          onPress={() => toggleGroup(g.workspaceId)}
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
                        </Button>
                      </h3>
                      {g.workspaceArchived ? (
                        <>
                          <Button
                            iconOnly
                            compact
                            type="button"
                            className="archive-restore"
                            aria-label={`Restore workspace ${g.workspaceName}`}
                            title={restoreState?.busy ? 'Restoring…' : 'Restore workspace'}
                            onPress={() => void restoreGroup(g)}
                            isDisabled={restoreState?.busy === true}
                            aria-busy={restoreState?.busy === true}
                          >
                            <Icon name="restore" />
                          </Button>
                          <ExportOwnerButton
                            owner={{ kind: 'workspace', id: g.workspaceId }}
                            label={STRINGS.artifacts.exportArtifactsOfWorkspace(g.workspaceName)}
                            count={exportCounts[ownerKey({ kind: 'workspace', id: g.workspaceId })]}
                            running={exporter.running}
                            onStart={(origin) => void exporter.start({ kind: 'workspace', id: g.workspaceId }, origin)}
                          />
                          <Button
                            iconOnly
                            compact
                            type="button"
                            className="archive-restore destructive"
                            aria-label={STRINGS.deleteWorkspace.triggerLabel(g.workspaceName)}
                            title={STRINGS.deleteWorkspace.trigger}
                            onPress={() => setDeleteTarget(g)}
                            isDisabled={restoreState?.busy === true}
                          >
                            <Icon name="trash" />
                          </Button>
                        </>
                      ) : null}
                    </div>
                    {exporter.errors[ownerKey({ kind: 'workspace', id: g.workspaceId })] !== undefined ? (
                      <Banner tone="error" role="alert">
                        <p>{STRINGS.artifacts.exportFailedRow(g.workspaceName, exporter.errors[ownerKey({ kind: 'workspace', id: g.workspaceId })] ?? '')}</p>
                        <Button type="button" onPress={() => void exporter.start({ kind: 'workspace', id: g.workspaceId })}>
                          {STRINGS.artifacts.tryAgain}
                        </Button>
                      </Banner>
                    ) : null}
                    {restoreState?.error ? (
                      <Banner tone="error" role="alert">
                        <p>{restoreState.error}</p>
                        <Button type="button" onPress={() => void restoreGroup(g)}>
                          Try again
                        </Button>
                      </Banner>
                    ) : null}
                    {open ? (
                      <div id={panelId} className="archive-panel">
                        {matching.length === 0 ? (
                          <EmptyState icon="info" text="No sessions in this workspace." />
                        ) : (
                          <DataTable<ArchiveListSessionDto & { restore?: { busy: boolean; error: string | null } }>
                            label={`Sessions of ${g.workspaceName}`}
                            className="archive-table"
                            rowClassName="archive-table__row"
                            columns={[
                              { id: 'session', label: 'Session', isRowHeader: true },
                              { id: 'harness', label: 'Harness', className: 'archive-table__harness' },
                              { id: 'status', label: 'Status', className: 'archive-table__status' },
                              { id: 'date', label: 'Date', className: 'archive-table__date' },
                              { id: 'cost', label: 'Cost', className: 'archive-table__cost' },
                              { id: 'actions', label: 'Actions', className: 'archive-table__actions' },
                            ]}
                            // The restore state travels in the row: the table's cell renderer does not re-run on its own.
                            rows={page.visible.map((s) => ({ ...s, restore: sessionRestoring[s.id] }))}
                            emptyState={null}
                            renderCell={(s, column) => {
                              if (column === 'session') {
                                const selected = viewing?.id === s.id;
                                const date = archiveDateOf(s);
                                return (
                                  <Button
                                    className="archive-row"
                                    aria-current={selected ? 'true' : undefined}
                                    title={date.iso ?? undefined}
                                    onPress={() => setViewing(s)}
                                  >
                                    {selected ? <span aria-hidden="true" className="archive-row__marker">▸</span> : null}
                                    <span className="archive-name">{s.name}</span>
                                  </Button>
                                );
                              }
                              if (column === 'harness') return s.harnessName;
                              if (column === 'status') return archiveStatusText(s);
                              if (column === 'date') {
                                const date = archiveDateOf(s);
                                // 024 D7: a session archived with its workspace shows "archived" only; the date stays as hidden text.
                                return date.iso !== null && date.label === 'archived' && g.workspaceArchived && g.workspaceDeletedAt !== null && shortDateTime(date.iso) === shortDateTime(g.workspaceDeletedAt) ? (
                                  <span className="archive-date">
                                    {date.label}
                                    <span className="visually-hidden"> {shortDateTime(date.iso)}</span>
                                  </span>
                                ) : (
                                  <span className="archive-date">{date.iso !== null ? `${date.label} ${shortDateTime(date.iso)}` : date.label}</span>
                                );
                              }
                              if (column === 'actions') {
                                // 048 D1-D3: archived sessions only. No Restore while the workspace is archived.
                                if (!s.archived) return null;
                                const busy = s.restore?.busy === true;
                                return (
                                  <span className="archive-actions">
                                    {!g.workspaceArchived ? (
                                      <Button
                                        iconOnly
                                        compact
                                        type="button"
                                        className="archive-restore"
                                        aria-label={`Restore session ${s.name}`}
                                        title={busy ? 'Restoring…' : 'Restore session'}
                                        onPress={() => void restoreSession(s, g)}
                                        isDisabled={busy || sessionDeleteTarget !== null}
                                        aria-busy={busy}
                                      >
                                        <Icon name="restore" />
                                      </Button>
                                    ) : null}
                                    <ExportOwnerButton
                                      owner={{ kind: 'session', id: s.id }}
                                      label={STRINGS.artifacts.exportArtifactsOfSession(s.name)}
                                      count={exportCounts[ownerKey({ kind: 'session', id: s.id })]}
                                      running={exporter.running}
                                      onStart={(origin) => void exporter.start({ kind: 'session', id: s.id }, origin)}
                                    />
                                    <Button
                                      iconOnly
                                      compact
                                      type="button"
                                      className="archive-delete destructive"
                                      aria-label={`Delete session ${s.name} permanently`}
                                      title="Delete permanently"
                                      onPress={() => setSessionDeleteTarget(s)}
                                      isDisabled={busy}
                                    >
                                      <Icon name="trash" />
                                    </Button>
                                    {exporter.errors[ownerKey({ kind: 'session', id: s.id })] !== undefined ? (
                                      <span role="alert" className="archive-actions__error">
                                        {STRINGS.artifacts.exportFailedRow(s.name, exporter.errors[ownerKey({ kind: 'session', id: s.id })] ?? '')}{' '}
                                        <Button type="button" compact onPress={() => void exporter.start({ kind: 'session', id: s.id })}>
                                          {STRINGS.artifacts.tryAgain}
                                        </Button>
                                      </span>
                                    ) : null}
                                    {s.restore?.error ? (
                                      <span role="alert" className="archive-actions__error">
                                        {s.restore.error}
                                      </span>
                                    ) : null}
                                  </span>
                                );
                              }
                              return <CostValue className="archive-cost" agg={valueFor(costs, 'sessions', s.id)} error={costError} />;
                            }}
                          />
                        )}
                        {page.remaining > 0 ? (
                          <Button type="button" className="archive-more" onPress={() => setShownBy((prev) => ({ ...prev, [g.workspaceId]: shown + page.next }))}>
                            {`Show ${page.next} more (${page.remaining} left)`}
                          </Button>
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
      </TabPanelBox>
      ) : null}
      </Tabs>

      {viewing !== null ? (
        <Modal title={`Output of "${viewing.name}"`} output onClose={() => setViewing(null)}>
          <StoredOutputViewer session={viewing} />
        </Modal>
      ) : null}
    </section>
  );
}
