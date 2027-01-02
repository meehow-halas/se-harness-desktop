import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type KeyboardEvent, type MouseEvent } from 'react';
import {
  ARTIFACT_DRAG_TYPE,
  ARTIFACT_STALE_REASON,
  flattenArtifacts,
  nameOfRef,
  parentOfRef,
  referenceText,
  type ArtifactContextState,
  type ArtifactNodeDto,
  type ArtifactReadDto,
  type ArtifactRow,
  type ArtifactTreeDto,
} from '../../shared/artifacts';
import { Button } from '../ui/Button';
import { Switch } from '../ui/Forms';
import { Tooltip } from '../ui/Tooltip';
import { Icon } from '../ui/Icon';
import { Banner } from '../ui/Banner';
import { Menu, useMenu, type MenuItem } from '../ui/Menu';
import { useToasts } from '../ui/Toasts';
import { FilesSplit } from '../files/FilesSplit';
import { type NoteRef } from '../../shared/reviewNotes';
import { ReviewNotesBar } from '../notes/ReviewNotesBar';
import type { ReviewNotesApi } from '../notes/useReviewNotes';
import { ArtifactPreview } from './ArtifactPreview';
import { useArtifactNotes } from './useArtifactNotes';
import { artifactsViewState, listSearchText, setArtifactsFolders, setArtifactsPreview, setListSearchText } from '../worktrees/viewState';
import { ListSearch } from '../find/ListSearchRow';
import { normalizeQuery, searchArtifacts } from '../find/listSearch';
import { STRINGS } from '../projects/strings';
import { runExport, useExportRunning } from './exportState';
import { heldTrees } from '../heldContents';
import { useKeptFocus } from '../ui/useKeptFocus';

const SCOPE_ICON = { project: 'package', workspace: 'layers', session: 'terminal' } as const;
type ArtifactScope = { kind: 'session' | 'workspace' | 'project'; id: string };

function reasonOf(err: unknown): string {
  return err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (?:\w*Error: )?/, '') : String(err);
}

type Preview =
  | { state: 'none' }
  | { state: 'loading' }
  | { state: 'removed' }
  | { state: 'error'; reason: string }
  | { state: 'ready'; ref: string; data: ArtifactReadDto };

const BANNER_ID_PREFIX = 'artifacts-unsupported-';

// The Artifacts pane (075): the project's artifact tree (074) as seen from this scope, a read-only markdown preview, drag
// and "Copy reference" for `artifact:` references, and the `context` switch. Nothing here creates, edits, renames, moves,
// rescopes or deletes an artifact. `mode` 'session' makes the rows draggable onto the harness (the owner handles the drop).
type ArtifactsPanelProps = Parameters<typeof ArtifactsPanelBody>[0];

// One instance per scope: a new scope is a new mount, so the expansion and preview of another scope never show here.
export function ArtifactsPanel(props: ArtifactsPanelProps) {
  return <ArtifactsPanelBody key={`${props.scope.kind}:${props.scope.id}`} {...props} />;
}

function ArtifactsPanelBody({
  scope,
  mode,
  notes,
  inputStatus,
  onInsertText,
  jumpRequest = null,
  onJumpRequestHandled,
  onJumpElsewhere,
}: {
  scope: ArtifactScope;
  mode: 'session' | 'scope';
  // Review notes (077), session only: the list owned above the side pane, the session's live status and the paste into
  // its harness.
  notes?: ReviewNotesApi;
  inputStatus?: string;
  onInsertText?(text: string): void;
  // A jump from the notes list of another pane: the artifact opens at the note's place.
  jumpRequest?: { ref: NoteRef; token: number } | null;
  // The request was taken: the owner forgets it, so a later visit to the pane does not jump again.
  onJumpRequestHandled?(): void;
  // A note of this list that is not about an artifact: the owner opens it in its own pane.
  onJumpElsewhere?(ref: NoteRef): void;
}) {
  const viewKey = `${scope.kind}:${scope.id}`;
  // The last tree of this view is shown at once (137); `visited` says a read of this visit has succeeded.
  const [tree, setTree] = useState<ArtifactTreeDto | null>(() => heldTrees.get(viewKey) ?? null);
  const [visited, setVisited] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(artifactsViewState(viewKey).folders));
  const [selected, setSelected] = useState<string[]>([]);
  const [focusRef, setFocusRef] = useState<string | null>(null);
  const [anchor, setAnchor] = useState<string | null>(null);
  const [previewRef, setPreviewRefState] = useState<string | null>(() => artifactsViewState(viewKey).preview);
  function setPreviewRef(ref: string | null): void {
    setPreviewRefState(ref);
    setArtifactsPreview(viewKey, ref);
  }
  useEffect(() => {
    setArtifactsFolders(viewKey, [...expanded]);
  }, [viewKey, expanded]);
  useEffect(() => {
    if (visited && tree !== null) heldTrees.set(viewKey, tree);
  }, [viewKey, tree, visited]);
  const [preview, setPreview] = useState<Preview>({ state: 'none' });
  const [busyRef, setBusyRef] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // 078: the menu opened on empty space offers only "Export all visible…".
  const [spaceMenu, setSpaceMenu] = useState(false);
  // 076: how the session's agent context compares with its start; null until the first comparison.
  const [agentContext, setAgentContext] = useState<ArtifactContextState | null>(null);
  const treeRef = useRef<HTMLDivElement | null>(null);
  const loadingRef = useRef(false);
  const reloadAgain = useRef(false);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  const menu = useMenu();
  const toasts = useToasts();
  const exportKey = `panel:${scope.kind}:${scope.id}`;
  const exportRunning = useExportRunning();
  const exportBusy = exportRunning !== null && exportRunning.startsWith('panel:') ? exportRunning === exportKey : false;
  const session = mode === 'session';
  const supported = tree?.supported ?? true;
  const bannerId = `${BANNER_ID_PREFIX}${scope.kind}-${scope.id}`;

  // Reads the tree. Only one read runs at a time; a change that arrives meanwhile triggers one more read afterwards.
  const load = useCallback(async (): Promise<void> => {
    if (loadingRef.current) {
      reloadAgain.current = true;
      return;
    }
    loadingRef.current = true;
    try {
      const next = await window.seh.artifacts.tree(scopeRef.current);
      setTree(next);
      setVisited(true);
      setError(null);
    } catch (err) {
      setError(reasonOf(err));
    } finally {
      loadingRef.current = false;
      if (reloadAgain.current) {
        reloadAgain.current = false;
        void load();
      }
    }
  }, []);

  // Compares the agent context with the start snapshot (076): on open, on a change event and on focus. The tree is
  // usable meanwhile; nothing is shown until the first answer.
  const refreshContext = useCallback((): void => {
    if (scopeRef.current.kind !== 'session') return;
    const sessionId = scopeRef.current.id;
    window.seh.artifacts.contextState(sessionId).then(
      (state) => {
        if (scopeRef.current.id === sessionId) setAgentContext(state);
      },
      () => {
        if (scopeRef.current.id === sessionId) setAgentContext('error');
      },
    );
  }, []);

  useEffect(() => {
    void load();
    refreshContext();
    const off = window.seh.artifacts.onChanged(() => {
      void load();
      refreshContext();
    });
    window.addEventListener('focus', refreshContext);
    // A session that ended shows no notice (076): the list change that records the end recomputes.
    const offSessions = window.seh.sessions.onChanged(refreshContext);
    return () => {
      off();
      offSessions();
      window.removeEventListener('focus', refreshContext);
    };
  }, [load, refreshContext]);

  const nodes = tree?.nodes ?? [];
  // The search above the tree (120): its own open folders, so clearing it brings back the folders open before.
  const searchKey = `artifacts:${viewKey}`;
  const [query, setQueryState] = useState(() => listSearchText(searchKey));
  const [toggled, setToggled] = useState<Record<string, boolean>>({});
  const searching = normalizeQuery(query) !== '';
  function setQuery(text: string): void {
    setListSearchText(searchKey, text);
    setQueryState(text);
    setToggled({});
  }
  const found = useMemo(() => (searching ? searchArtifacts(nodes, query, toggled) : null), [tree, query, toggled]); // eslint-disable-line react-hooks/exhaustive-deps
  const treeRows = useMemo(() => flattenArtifacts(nodes, expanded), [tree, expanded]); // eslint-disable-line react-hooks/exhaustive-deps
  const rows = found?.rows ?? treeRows;
  const nodeByRef = useMemo(() => new Map(nodes.map((n) => [n.ref, n])), [tree]); // eslint-disable-line react-hooks/exhaustive-deps
  const previewNode = previewRef === null ? undefined : nodeByRef.get(previewRef);
  const previewVersion = previewNode?.version;
  const rootRef = useRef<HTMLDivElement | null>(null);
  useKeptFocus(rootRef);

  // Opens an artifact from a note: its folders unfold, the row is selected and the preview shows it.
  function openArtifact(target: string): void {
    // A target the search hides is made visible (120).
    if (searching && !rows.some((r) => r.node.ref === target)) setQuery('');
    setExpanded((set) => {
      const next = new Set(set);
      for (let parent = parentOfRef(target); parent !== null; parent = parentOfRef(parent)) next.add(parent);
      return next;
    });
    setPreviewRef(target);
    selectOnly(target);
  }

  const {
    notesOn,
    canInsert,
    barWarning,
    setBarWarning,
    focusReq,
    jump,
    setJump,
    hoverRefs,
    setHoverIds,
    focusNotes,
    focusFirstNoteOfShown,
    returnToMarker,
    onJumpNote,
    insertNotes,
    checkShown,
  } = useArtifactNotes({
    scope,
    notes,
    session,
    supported,
    inputStatus,
    onInsertText,
    nodes: nodeByRef,
    treeLoaded: visited,
    previewRef,
    openArtifact,
    rootRef,
    jumpRequest,
    onJumpRequestHandled,
    onJumpElsewhere,
  });

  // The shown file: read when chosen and again when its version changes; a file that is gone shows "removed".
  useEffect(() => {
    if (previewRef === null) {
      setPreview({ state: 'none' });
      return;
    }
    if (tree === null) return;
    if (previewVersion === undefined) {
      // A held tree does not say that an artifact is gone.
      setPreview(visited ? { state: 'removed' } : { state: 'loading' });
      return;
    }
    let cancelled = false;
    setPreview((p) => (p.state === 'ready' && p.ref === previewRef ? p : { state: 'loading' }));
    window.seh.artifacts
      .read(scopeRef.current, previewRef)
      .then((data) => {
        if (!cancelled) setPreview({ state: 'ready', ref: previewRef, data });
      })
      .catch((err) => {
        if (!cancelled) setPreview({ state: 'error', reason: reasonOf(err) });
      });
    return () => {
      cancelled = true;
    };
  }, [previewRef, previewVersion, tree === null, visited]); // eslint-disable-line react-hooks/exhaustive-deps

  // The name of the nearest folder above the node whose `context` is on: the node is included through it (076).
  function parentWithContext(ref: string): string | undefined {
    for (let parent = parentOfRef(ref); parent !== null; parent = parentOfRef(parent)) {
      const folder = nodeByRef.get(parent);
      if (folder?.context) return nameOfRef(parent);
    }
    return undefined;
  }

  const rowRefs = rows.map((r) => r.node.ref);
  // The focused row may be gone (collapsed folder, removed file): fall back to the first row so Tab can still enter the tree.
  const focusTarget = focusRef !== null && rowRefs.includes(focusRef) ? focusRef : (rowRefs[0] ?? null);
  const focusable = (ref: string): boolean => ref === focusTarget;

  function previewIfFile(node: ArtifactNodeDto): void {
    if (node.kind === 'file') setPreviewRef(node.ref);
  }

  function selectOnly(ref: string): void {
    setSelected([ref]);
    setAnchor(ref);
    setFocusRef(ref);
  }

  function onRowClick(e: MouseEvent, row: ArtifactRow): void {
    // A click on the context switch toggles it only; it does not select the row or change the preview.
    if ((e.target as HTMLElement).closest('[role="switch"], label') !== null) return;
    const ref = row.node.ref;
    setFocusRef(ref);
    previewIfFile(row.node);
    if (e.shiftKey && anchor !== null) {
      const from = rowRefs.indexOf(anchor);
      const to = rowRefs.indexOf(ref);
      if (from !== -1 && to !== -1) {
        const [a, b] = from < to ? [from, to] : [to, from];
        setSelected(rowRefs.slice(a, b + 1));
      }
      return;
    }
    if (e.metaKey || e.ctrlKey) {
      setSelected((list) => (list.includes(ref) ? list.filter((r) => r !== ref) : [...list, ref]));
      setAnchor(ref);
      return;
    }
    selectOnly(ref);
  }

  function toggleRow(row: ArtifactRow): void {
    if (row.node.kind !== 'folder') return;
    if (searching) {
      setToggled((t) => ({ ...t, [row.node.ref]: !row.expanded }));
      return;
    }
    setExpanded((set) => {
      const next = new Set(set);
      if (next.has(row.node.ref)) next.delete(row.node.ref);
      else next.add(row.node.ref);
      return next;
    });
  }

  // The references a drag or "Copy reference" acts on: the selection when the focused node is in it, else the node alone.
  function targetRefs(): string[] {
    const refs = focusRef !== null && selected.includes(focusRef) ? selected : focusRef !== null ? [focusRef] : [];
    return rowRefs.filter((r) => refs.includes(r));
  }

  function moveFocus(delta: number | 'first' | 'last'): void {
    if (rows.length === 0) return;
    const index = rowRefs.indexOf(focusRef ?? '');
    const next = delta === 'first' ? 0 : delta === 'last' ? rows.length - 1 : Math.min(rows.length - 1, Math.max(0, (index === -1 ? 0 : index) + delta));
    const landed = rows[next].node;
    setFocusRef(landed.ref);
    previewIfFile(landed);
    treeRef.current?.querySelector<HTMLElement>(`[data-ref="${CSS.escape(landed.ref)}"]`)?.focus();
  }

  function onTreeKey(e: KeyboardEvent<HTMLDivElement>): void {
    // Keys inside the switch belong to it.
    if ((e.target as HTMLElement).closest('[role="switch"], label') !== null) return;
    const current = rows.find((r) => r.node.ref === focusRef) ?? null;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      moveFocus(1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      moveFocus(-1);
    } else if (e.key === 'Home') {
      e.preventDefault();
      moveFocus('first');
    } else if (e.key === 'End') {
      e.preventDefault();
      moveFocus('last');
    } else if (e.key === 'ArrowRight' && current !== null) {
      e.preventDefault();
      if (current.node.kind !== 'folder') return;
      if (!current.expanded) toggleRow(current);
      else {
        const child = rows.find((r) => r.parent === current.node.ref);
        if (child) {
          setFocusRef(child.node.ref);
          treeRef.current?.querySelector<HTMLElement>(`[data-ref="${CSS.escape(child.node.ref)}"]`)?.focus();
        }
      }
    } else if (e.key === 'ArrowLeft' && current !== null) {
      e.preventDefault();
      if (current.expanded) toggleRow(current);
      else if (current.parent !== null) {
        setFocusRef(current.parent);
        treeRef.current?.querySelector<HTMLElement>(`[data-ref="${CSS.escape(current.parent)}"]`)?.focus();
      }
    } else if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
      if (current === null) return;
      e.preventDefault();
      const el = treeRef.current?.querySelector<HTMLElement>(`[data-ref="${CSS.escape(current.node.ref)}"]`);
      setSpaceMenu(false);
      if (el) menu.openAtElement(el);
    }
  }

  function onDragStart(e: DragEvent<HTMLDivElement>, row: ArtifactRow): void {
    const refs = selected.includes(row.node.ref) ? rowRefs.filter((r) => selected.includes(r)) : [row.node.ref];
    e.dataTransfer.setData(ARTIFACT_DRAG_TYPE, JSON.stringify(refs));
    e.dataTransfer.effectAllowed = 'copy';
    const ghost = document.createElement('div');
    ghost.className = 'files-drag-image';
    ghost.textContent = refs.length === 1 ? row.name : STRINGS.artifacts.selectedCount(refs.length);
    document.body.appendChild(ghost);
    e.dataTransfer.setDragImage(ghost, 8, 8);
    requestAnimationFrame(() => ghost.remove());
  }

  async function copyReference(): Promise<void> {
    const refs = targetRefs();
    if (refs.length === 0) return;
    try {
      await window.seh.clipboard.writeText(referenceText(refs));
      toasts.show({ text: STRINGS.artifacts.copied, retry: null });
    } catch {
      toasts.show({ text: STRINGS.artifacts.copyFailed, retry: null });
    }
  }

  // The `context` switch (074 operation with the node's version). A stale version reloads the tree and says so; the switch
  // then shows the reloaded value, is enabled again and keeps focus.
  async function setContext(node: ArtifactNodeDto, on: boolean): Promise<void> {
    setNotice(null);
    setBusyRef(node.ref);
    try {
      await window.seh.artifacts.setContext(scopeRef.current, node.ref, on, node.version);
      await load();
    } catch (err) {
      const reason = reasonOf(err);
      setNotice(reason.includes(ARTIFACT_STALE_REASON) ? STRINGS.artifacts.contextChanged : reason);
      await load();
    } finally {
      setBusyRef(null);
      requestAnimationFrame(() => treeRef.current?.querySelector<HTMLElement>(`[data-ref="${CSS.escape(node.ref)}"] input[role="switch"]`)?.focus());
    }
  }

  // 078, user only: saves the artifacts of `refs` (null: everything the view shows) through the native save dialog. Focus
  // returns to the element that started the export when the dialog closes; a failure keeps its toast with "Try again".
  async function exportRefs(refs: string[] | null, origin: HTMLElement | null): Promise<void> {
    const outcome = await runExport(exportKey, () => window.seh.artifacts.exportNodes(scopeRef.current, refs));
    if (outcome.status === 'saved') toasts.show({ text: STRINGS.artifacts.exported(outcome.name), retry: null }, { timeoutMs: 5000 });
    else if (outcome.status === 'failed' || outcome.status === 'busy') {
      const reason = outcome.status === 'failed' ? outcome.reason : STRINGS.artifacts.exportBusy;
      toasts.show({ text: STRINGS.artifacts.exportFailed(reason), retry: () => void exportRefs(refs, origin), retryLabel: STRINGS.artifacts.tryAgain });
    }
    requestAnimationFrame(() => {
      if (origin?.isConnected) origin.focus();
    });
  }

  // The element focus came from when an export starts: the focused row or button, else the row of the node.
  function exportOrigin(): HTMLElement | null {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body) return active;
    return focusRef === null ? null : (treeRef.current?.querySelector<HTMLElement>(`[data-ref="${CSS.escape(focusRef)}"]`) ?? null);
  }

  const hasFile = (refs: readonly string[] | null): boolean =>
    nodes.some((n) => n.kind === 'file' && (refs === null || refs.some((r) => r === n.ref || (r.endsWith('/') && n.ref.startsWith(r)))));
  const exportReasonId = `artifact-export-reason-${scope.kind}-${scope.id}`;
  const menuRefs = targetRefs();
  const emptyReason = { disabled: true, softDisabled: true, describedBy: `${exportReasonId}-menu` } as const;
  const menuItems: MenuItem[] = spaceMenu
    ? [{ key: 'export-all', label: STRINGS.artifacts.exportAll, onSelect: () => void exportRefs(null, exportOrigin()), ...(hasFile(null) ? {} : emptyReason) }]
    : [
        {
          key: 'copy',
          menuKey: 'C' as const,
          label: STRINGS.artifacts.copyReference,
          onSelect: () => void copyReference(),
          // Without artifact support the item stays focusable and points at the banner that gives the reason.
          ...(supported ? {} : { disabled: true, softDisabled: true, describedBy: bannerId }),
        },
        ...(menuRefs.length === 0
          ? []
          : [
              {
                key: 'export',
                menuKey: 'E' as const,
                label: menuRefs.length > 1 ? STRINGS.artifacts.exportItems(menuRefs.length) : menuRefs[0]?.endsWith('/') ? STRINGS.artifacts.exportFolder : STRINGS.artifacts.exportFile,
                onSelect: () => void exportRefs(menuRefs, exportOrigin()),
                ...(hasFile(menuRefs) ? {} : emptyReason),
              },
            ]),
      ];
  // Nothing to export: the button stays focusable (aria-disabled) and the visible helper text is its description.
  const exportEmpty = tree !== null && !hasFile(null);
  const menuNeedsReason = menuItems.some((i) => i.describedBy === `${exportReasonId}-menu`);

  const loadingFirst = tree === null && error === null;

  function focusFirstMatch(): void {
    const first = searching ? rows.find((r) => found?.matched.has(r.node.ref)) : rows[0];
    if (first === undefined) return;
    setFocusRef(first.node.ref);
    previewIfFile(first.node);
    treeRef.current?.querySelector<HTMLElement>(`[data-ref="${CSS.escape(first.node.ref)}"]`)?.focus();
  }

  const treeBody = (
    <div className="files-panel__column">
      <ListSearch id={`artifacts-search-${viewKey}`} label={STRINGS.artifacts.search} value={query} onChange={setQuery} onArrowDown={focusFirstMatch}>
        <Button type="button" iconOnly aria-label={STRINGS.artifacts.refresh} title={STRINGS.artifacts.refresh} className="icon-button compact" onPress={() => { void load(); refreshContext(); }}>
          <Icon name="refresh" />
        </Button>
      </ListSearch>
      <div className="list-actions">
        <Button
          type="button"
          className="compact"
          aria-busy={exportBusy}
          // Nothing to export or another export running: the button stays focusable and says why.
          {...(exportEmpty ? { 'aria-disabled': true, 'aria-describedby': exportReasonId } : {})}
          isDisabled={exportRunning !== null && !exportBusy}
          onPress={() => {
            if (hasFile(null) && exportRunning === null) void exportRefs(null, exportOrigin());
          }}
        >
          {exportBusy ? STRINGS.artifacts.exporting : STRINGS.artifacts.exportAll}
        </Button>
        {exportEmpty ? (
          <span id={exportReasonId} className="files-panel__head-hint">
            {STRINGS.artifacts.nothingToExport}
          </span>
        ) : null}
      </div>
      <p className="list-note" role="status">{searching && tree !== null && rows.length === 0 ? STRINGS.artifacts.noMatch : null}</p>
    <div
      className="files-panel__tree"
      onContextMenu={(e) => {
        // A right-click on empty space (not on a row) opens the menu with "Export all visible…" only.
        if ((e.target as HTMLElement).closest('[role="treeitem"]') !== null) return;
        e.preventDefault();
        setSpaceMenu(true);
        menu.openAtPoint(e.clientX, e.clientY, e.currentTarget);
      }}
    >
      {error !== null ? (
        <Banner tone="error" role="alert">
          <span>{STRINGS.artifacts.cantRead(error)}</span>{' '}
          <Button type="button" className="compact" onPress={() => void load()}>
            {STRINGS.artifacts.retry}
          </Button>
        </Banner>
      ) : null}
      {session && agentContext === 'error' ? (
        <Banner tone="error" role="alert">
          {STRINGS.artifacts.agentContextError}
        </Banner>
      ) : null}
      {session && agentContext === 'changed' ? (
        <Banner role="status">
          <strong>{STRINGS.artifacts.agentContextChangedTitle}</strong>
          <br />
          {STRINGS.artifacts.agentContextChangedBody.split('{command}')[0]}
          <code>sehd artifact context</code>
          {STRINGS.artifacts.agentContextChangedBody.split('{command}')[1]}
        </Banner>
      ) : null}
      {notice !== null ? (
        <p role="alert" className="files-panel__notice">
          {notice}
        </p>
      ) : null}
      {tree === null && error === null ? (
        <div className="files-panel__skeleton" role="status" aria-label={STRINGS.artifacts.loading} aria-busy="true">
          <span /> <span /> <span />
        </div>
      ) : tree !== null && rows.length === 0 && !searching ? (
        <p className="files-row--status files-panel__empty">{STRINGS.artifacts.empty}</p>
      ) : tree !== null ? (
        <>
        <div
          ref={treeRef}
          role="tree"
          aria-label={STRINGS.artifacts.treeLabel}
          aria-multiselectable="true"
          aria-busy={loadingFirst}
          className="files-tree"
          onKeyDown={onTreeKey}
        >
          {rows.map((row) => {
            const { node } = row;
            const isFolder = node.kind === 'folder';
            const isSelected = selected.includes(node.ref);
            const scopeText = STRINGS.artifacts.scopeBadge[node.scope];
            const scopeIconText = STRINGS.artifacts.scopeIconTitle(STRINGS.artifacts.scopeVisibleTo[node.scope], node.owner);
            const isFocusable = focusable(node.ref);
            const viaParent = parentWithContext(node.ref);
            const reasonId = `artifact-ctx-reason-${scope.id}-${rows.indexOf(row)}`;
            return (
              <div
                key={node.ref}
                role="treeitem"
                data-ref={node.ref}
                aria-level={row.level}
                aria-expanded={isFolder ? row.expanded : undefined}
                aria-selected={isSelected}
                aria-label={`${row.name}, ${scopeText}`}
                tabIndex={isFocusable ? 0 : -1}
                title={STRINGS.artifacts.ownerTitle(scopeText, node.owner)}
                draggable={session && supported}
                onDragStart={(e) => onDragStart(e, row)}
                onClick={(e) => onRowClick(e, row)}
                onDoubleClick={() => toggleRow(row)}
                onFocus={(e) => {
                  if (e.target === e.currentTarget) setFocusRef(node.ref);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setSpaceMenu(false);
                  setFocusRef(node.ref);
                  if (!selected.includes(node.ref)) selectOnly(node.ref);
                  menu.openAtPoint(e.clientX, e.clientY, e.currentTarget);
                }}
                className={['files-row', isSelected ? 'is-selected' : null].filter(Boolean).join(' ')}
                style={{ paddingInlineStart: `${row.level * 16}px` }}
              >
                {isFolder ? (
                  <span
                    className="files-row__chevron"
                    aria-hidden="true"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleRow(row);
                    }}
                  >
                    <Icon name={row.expanded ? 'chevron-down' : 'chevron-right'} />
                  </span>
                ) : null}
                <Icon name={isFolder ? 'folder' : 'file'} />
                <span className="files-row__name">{row.name}</span>
                <span
                  role="img"
                  className={`artifact-scope artifact-scope--${node.scope}`}
                  aria-label={scopeIconText}
                  title={scopeIconText}
                >
                  <Icon name={SCOPE_ICON[node.scope]} />
                </span>
                <Tooltip text={STRINGS.artifacts.contextHelp}>
                <Switch
                  softDisabled={viaParent !== undefined}
                  describedBy={viaParent !== undefined ? reasonId : undefined}
                  isSelected={node.context}
                  isDisabled={busyRef === node.ref}
                  busy={busyRef === node.ref}
                  excludeFromTabOrder={!isFocusable}
                  aria-label={STRINGS.artifacts.contextSwitch(row.name)}
                  onChange={(on) => void setContext(node, on)}
                />
                </Tooltip>
                {viaParent !== undefined ? (
                  <span id={reasonId} className="visually-hidden">
                    {STRINGS.artifacts.viaParent(viaParent)}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
        </>
      ) : null}
    </div>
    </div>
  );

  const previewBody =
    previewRef === null || preview.state === 'none' ? (
      <p className="files-preview__placeholder">{STRINGS.artifacts.noSelection}</p>
    ) : preview.state === 'removed' ? (
      <p role="status" className="files-preview__placeholder">
        {STRINGS.artifacts.removed}
      </p>
    ) : preview.state === 'loading' ? (
      <p role="status" className="files-preview__placeholder">
        {STRINGS.artifacts.loading}
      </p>
    ) : preview.state === 'error' ? (
      <p role="alert" className="files-preview__placeholder">
        {STRINGS.artifacts.previewError(preview.reason)}
      </p>
    ) : (
      <ArtifactPreview
        key={preview.ref}
        artifactRef={preview.ref}
        content={preview.data.content}
        notes={notesOn ? notes : undefined}
        canInsert={canInsert}
        onInsertWith={(note) => void insertNotes(null, note)}
        onNotesCount={notesOn ? focusFirstNoteOfShown : undefined}
        jump={notesOn ? jump : null}
        onShown={checkShown}
        onJumpSettled={() => setJump(null)}
        hover={hoverRefs}
        onMarkerHover={(ids) => setHoverIds(ids ?? [])}
        onMarkerPress={notesOn ? focusNotes : undefined}
        onMarkerEdit={notesOn ? (ids) => focusNotes(ids, true) : undefined}
        onMarkerDelete={
          notesOn
            ? (ids) => {
                setBarWarning(null);
                notes?.remove(ids);
              }
            : undefined
        }
      />
    );

  return (
    <div className="files-panel artifacts-panel" ref={rootRef}>
      {!supported ? (
        <Banner role="status">
          <span id={bannerId}>{STRINGS.artifacts.unsupported}</span>
        </Banner>
      ) : null}
      <FilesSplit preview={previewBody} tree={treeBody} documentKey={previewRef} />
      <Menu
        menu={menu}
        label={STRINGS.artifacts.menuLabel}
        items={menuItems}
        header={
          menuNeedsReason ? (
            <p id={`${exportReasonId}-menu`} className="menu__hint">
              {STRINGS.artifacts.nothingToExport}
            </p>
          ) : undefined
        }
      />
      {notesOn && notes !== undefined ? (
        <ReviewNotesBar
          notes={notes.state.notes}
          removed={notes.state.removed === null ? null : { kind: notes.state.removed.kind, count: notes.state.removed.entries.length }}
          warning={barWarning}
          focusRequest={focusReq}
          onInsert={(ids) => void insertNotes(ids)}
          onEdit={notes.edit}
          onDelete={(ids) => {
            setBarWarning(null);
            notes.remove(ids);
          }}
          onClear={() => {
            setBarWarning(null);
            notes.clear();
          }}
          onRestore={notes.restore}
          onEditorOpen={() => notes.setComposer(null)}
          onJump={onJumpNote}
          onEscape={returnToMarker}
          onHoverNote={(id) => setHoverIds(id === null ? [] : [id])}
          insertDisabledReason={canInsert ? undefined : STRINGS.review.insertNeedsReferences}
        />
      ) : null}
    </div>
  );
}

