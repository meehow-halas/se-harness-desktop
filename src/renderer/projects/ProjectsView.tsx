import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FrameGeometryDto, HarnessProfileDto, ProjectDto, WorkspaceDto } from '../../shared/api';
import { columnsFor, findFreePosition, frameWidthForColumns, minFrameHeight, frameHeightForRows, NEW_FRAME_COLUMNS, snap } from '../../shared/canvasLayout';
import { Canvas } from './Canvas';
import { centreOn, DEFAULT_VIEW, visibleWorld, type CanvasView } from './canvasView';
import { PositionDialog, ProjectDialog, WorkspaceDialog, type PositionValues } from './dialogs';
import { STRINGS } from './strings';

// Persisted UI state keys (001 ui_state): selection, expansion, tree width, per-project canvas view.
const KEY_SELECTED = 'projects.selected';
const KEY_EXPANDED = 'projects.expanded';
const KEY_TREE_WIDTH = 'projects.treeWidth';
const viewKey = (projectId: string): string => `canvas.view.${projectId}`;

const DEFAULT_TREE_WIDTH = 280;

// A workspace selection carries its project, so the right project is known before its workspaces load.
type Selection = { kind: 'project'; id: string } | { kind: 'workspace'; id: string; projectId: string } | null;

type Dialog =
  | { kind: 'newProject' }
  | { kind: 'editProject'; project: ProjectDto }
  | { kind: 'newWorkspace'; project: ProjectDto }
  | { kind: 'editWorkspace'; project: ProjectDto; workspace: WorkspaceDto }
  | { kind: 'position'; workspace: WorkspaceDto }
  | null;

function isCanvasView(value: unknown): value is CanvasView {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return typeof v.panX === 'number' && typeof v.panY === 'number' && typeof v.zoom === 'number';
}

// Empty status and cost slots keep the node size fixed (004 D: slots reserved for 011 and 015).
function TreeSlots() {
  return (
    <>
      <span className="tree-slot tree-slot-status" aria-hidden="true" />
      <span className="tree-slot tree-slot-cost" aria-hidden="true" />
    </>
  );
}

function DirectoryWarning() {
  return (
    <span className="dir-warning" role="img" aria-label={STRINGS.directoryMissing} title={STRINGS.directoryMissing}>
      ⚠
    </span>
  );
}

function asSelection(value: unknown): Selection {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== 'string') return null;
  if (v.kind === 'project') return { kind: 'project', id: v.id };
  if (v.kind === 'workspace' && typeof v.projectId === 'string') return { kind: 'workspace', id: v.id, projectId: v.projectId };
  return null;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

export function ProjectsView() {
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [projects, setProjects] = useState<ProjectDto[]>([]);
  const [profiles, setProfiles] = useState<HarnessProfileDto[]>([]);
  const [workspaces, setWorkspaces] = useState<WorkspaceDto[]>([]);
  const [selection, setSelection] = useState<Selection>(null);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [treeWidth, setTreeWidth] = useState(DEFAULT_TREE_WIDTH);
  const [views, setViews] = useState<Record<string, CanvasView>>({});
  const [dialog, setDialog] = useState<Dialog>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  // Short confirmation or error with an optional Retry (004 States: toast on save success or failure).
  const [toast, setToast] = useState<{ text: string; retry: (() => void) | null } | null>(null);
  useEffect(() => {
    if (!toast || toast.retry) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);
  const [focusRequest, setFocusRequest] = useState<{ id: string; nonce: number } | null>(null);
  // Project whose workspace list is loaded; a restored workspace selection waits for it.
  const [workspacesFor, setWorkspacesFor] = useState<string | null>(null);
  const treeWidthRef = useRef(treeWidth);
  treeWidthRef.current = treeWidth;
  const dragCleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => dragCleanup.current?.(), []);
  const [treeFocus, setTreeFocus] = useState<string | null>(null);
  const hostRef = useRef<HTMLDivElement>(null);

  const selectedProject = useMemo(() => {
    if (!selection) return projects[0] ?? null;
    if (selection.kind === 'project') return projects.find((p) => p.id === selection.id) ?? projects[0] ?? null;
    return projects.find((p) => p.id === selection.projectId) ?? projects[0] ?? null;
  }, [projects, selection]);

  const profileName = useCallback(
    (id: string): string => profiles.find((p) => p.id === id)?.name ?? 'Unknown harness',
    [profiles],
  );

  // Restore persisted state, then load projects and profiles. Loading and error states are rendered below.
  const load = useCallback(async () => {
    setLoadState('loading');
    try {
      const [projectList, profileList, savedSelection, savedExpanded, savedWidth] = await Promise.all([
        window.seh.projects.list(),
        window.seh.harness.list(),
        window.seh.uiState.get(KEY_SELECTED),
        window.seh.uiState.get(KEY_EXPANDED),
        window.seh.uiState.get(KEY_TREE_WIDTH),
      ]);
      setProjects(projectList);
      setProfiles(profileList);
      setExpanded(asStringArray(savedExpanded));
      setTreeWidth(typeof savedWidth === 'number' ? savedWidth : DEFAULT_TREE_WIDTH);
      const restored = asSelection(savedSelection);
      setSelection(restored);
      setLoadState('ready');
    } catch {
      setLoadState('error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Workspaces and the saved view of the selected project.
  useEffect(() => {
    setWorkspaces([]);
    setWorkspacesFor(null);
    if (!selectedProject) return;
    let cancelled = false;
    void (async () => {
      const [list, savedView] = await Promise.all([
        window.seh.projects.listWorkspaces(selectedProject.id),
        window.seh.uiState.get(viewKey(selectedProject.id)),
      ]);
      if (cancelled) return;
      setWorkspaces(list);
      setWorkspacesFor(selectedProject.id);
      if (isCanvasView(savedView)) setViews((v) => ({ ...v, [selectedProject.id]: savedView }));
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedProject]);

  // Selection is persisted; a missing saved item falls back to the first project silently.
  useEffect(() => {
    if (loadState !== 'ready') return;
    if (selection === null) {
      if (projects[0]) setSelection({ kind: 'project', id: projects[0].id });
      return;
    }
    if (selection.kind === 'project') {
      if (!projects.some((p) => p.id === selection.id) && projects[0]) setSelection({ kind: 'project', id: projects[0].id });
      return;
    }
    // A workspace selection can only be checked once its project's workspaces are loaded.
    if (workspacesFor === null || workspacesFor !== selectedProject?.id) return;
    if (!workspaces.some((w) => w.id === selection.id) && projects[0]) setSelection({ kind: 'project', id: projects[0].id });
  }, [loadState, projects, selection, workspaces, workspacesFor, selectedProject]);

  useEffect(() => {
    if (loadState !== 'ready') return;
    void window.seh.uiState.set(KEY_SELECTED, selection ? { ...selection } : null).catch(() => undefined);
  }, [selection, loadState]);

  useEffect(() => {
    if (loadState !== 'ready') return;
    void window.seh.uiState.set(KEY_EXPANDED, expanded).catch(() => undefined);
  }, [expanded, loadState]);

  const currentView = selectedProject ? (views[selectedProject.id] ?? DEFAULT_VIEW) : DEFAULT_VIEW;

  function setView(next: CanvasView) {
    if (!selectedProject) return;
    setViews((v) => ({ ...v, [selectedProject.id]: next }));
    void window.seh.uiState.set(viewKey(selectedProject.id), { ...next }).catch(() => undefined);
  }

  function viewportSize(): { width: number; height: number } {
    const el = hostRef.current;
    return el ? { width: el.clientWidth, height: el.clientHeight } : { width: 800, height: 600 };
  }

  async function saveGeometry(id: string, geometry: FrameGeometryDto): Promise<void> {
    const saved = await window.seh.projects.setGeometry(id, geometry);
    setWorkspaces((list) => list.map((w) => (w.id === id ? saved : w)));
  }

  function toggleExpanded(id: string) {
    setExpanded((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  }

  function selectWorkspace(ws: WorkspaceDto) {
    setSelection({ kind: 'workspace', id: ws.id, projectId: ws.projectId });
    setFocusRequest({ id: ws.id, nonce: Date.now() });
  }

  // New workspace: first free spot in the visible area, then the canvas pans to it (004 D-placement).
  async function createWorkspace(project: ProjectDto, input: { name: string; harnessProfileId: string; directory: string | null }) {
    const size = viewportSize();
    const visible = visibleWorld(currentView, size);
    const place = findFreePosition(
      workspaces.map((w) => ({ id: w.id, x: w.x, y: w.y, width: w.width, height: w.height })),
      { width: frameWidthForColumns(NEW_FRAME_COLUMNS), height: frameHeightForRows(1) },
      visible,
    );
    const created = await window.seh.projects.createWorkspace(project.id, input, place);
    setWorkspaces((list) => [...list, created]);
    setSelection({ kind: 'workspace', id: created.id, projectId: created.projectId });
    const rect = { x: created.x, y: created.y, width: created.width, height: created.height };
    setView(centreOn(currentView, rect, size));
    setFocusRequest({ id: created.id, nonce: Date.now() });
    setAnnouncement(`${created.name} created`);
    setToast({ text: 'Workspace saved', retry: null });
    setDialog(null);
  }

  async function saveProject(input: { name: string; harnessProfileId: string; directory: string | null }, editing: ProjectDto | null) {
    const saved = editing
      ? await window.seh.projects.update(editing.id, input)
      : await window.seh.projects.create(input);
    setProjects((list) => (editing ? list.map((p) => (p.id === saved.id ? saved : p)) : [...list, saved]));
    setSelection({ kind: 'project', id: saved.id });
    setAnnouncement('Project saved');
    setToast({ text: 'Project saved', retry: null });
    setDialog(null);
  }

  async function saveWorkspace(workspace: WorkspaceDto | null, project: ProjectDto, input: { name: string; harnessProfileId: string; directory: string | null }) {
    if (workspace) {
      const saved = await window.seh.projects.updateWorkspace(workspace.id, input);
      setWorkspaces((list) => list.map((w) => (w.id === saved.id ? saved : w)));
      setAnnouncement('Workspace saved');
      setToast({ text: 'Workspace saved', retry: null });
      setDialog(null);
      return;
    }
    await createWorkspace(project, input);
  }

  async function savePosition(workspace: WorkspaceDto, values: PositionValues): Promise<string | null> {
    // Typed X, Y and height snap to the 8 px grid before they are stored.
    const x = snap(values.x);
    const y = snap(values.y);
    const height = snap(values.height);
    try {
      const saved = await window.seh.projects.setGeometry(workspace.id, {
        x,
        y,
        width: frameWidthForColumns(values.columns),
        height,
      });
      setWorkspaces((list) => list.map((w) => (w.id === saved.id ? saved : w)));
      setAnnouncement(STRINGS.resized(workspace.name, values.columns, height));
      return null;
    } catch (err) {
      return err instanceof Error ? err.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '') : String(err);
    }
  }

  // Tree: roving focus across visible nodes. Up/Down move, Right/Left expand and collapse, Enter selects.
  const visibleNodes = useMemo(() => {
    const out: Array<{ key: string; kind: 'project' | 'workspace'; id: string; projectId: string }> = [];
    for (const p of projects) {
      out.push({ key: `p:${p.id}`, kind: 'project', id: p.id, projectId: p.id });
      if (expanded.includes(p.id)) {
        for (const w of p.id === selectedProject?.id ? workspaces : []) {
          out.push({ key: `w:${w.id}`, kind: 'workspace', id: w.id, projectId: p.id });
        }
      }
    }
    return out;
  }, [projects, expanded, workspaces, selectedProject]);

  function onTreeKey(e: React.KeyboardEvent<HTMLUListElement>) {
    const index = visibleNodes.findIndex((n) => n.key === treeFocus);
    const node = visibleNodes[index];
    if (!node) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = visibleNodes[Math.min(visibleNodes.length - 1, Math.max(0, index + (e.key === 'ArrowDown' ? 1 : -1)))];
      setTreeFocus(next.key);
      document.getElementById(`tree-${next.key}`)?.focus();
    } else if (e.key === 'ArrowRight' && node.kind === 'project') {
      e.preventDefault();
      if (!expanded.includes(node.id)) toggleExpanded(node.id);
    } else if (e.key === 'ArrowLeft' && node.kind === 'project') {
      e.preventDefault();
      if (expanded.includes(node.id)) toggleExpanded(node.id);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (node.kind === 'project') setSelection({ kind: 'project', id: node.id });
      else {
        const ws = workspaces.find((w) => w.id === node.id);
        if (ws) selectWorkspace(ws);
      }
    }
  }

  function onResizeTree(e: React.PointerEvent<HTMLDivElement>) {
    const startX = e.clientX;
    const startWidth = treeWidth;
    const move = (ev: PointerEvent) => setTreeWidth(Math.min(480, Math.max(200, startWidth + ev.clientX - startX)));
    const up = () => {
      dragCleanup.current?.();
      void window.seh.uiState.set(KEY_TREE_WIDTH, treeWidthRef.current).catch(() => undefined);
    };
    dragCleanup.current = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      dragCleanup.current = null;
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }

  if (loadState === 'loading') {
    return (
      <div className="projects-layout" aria-busy="true">
        <aside className="tree-pane skeleton" aria-label="Loading projects">
          <div className="skeleton-row" />
          <div className="skeleton-row" />
        </aside>
        <section className="viewport-pane skeleton" aria-busy="true">
          <div className="skeleton-frame" />
        </section>
      </div>
    );
  }

  if (loadState === 'error') {
    return (
      <div className="banner" role="alert">
        <span>{STRINGS.loadError}</span>{' '}
        <button type="button" onClick={() => void load()}>
          {STRINGS.retry}
        </button>
      </div>
    );
  }

  const noProjects = projects.length === 0;

  return (
    <div className="projects-layout" style={{ gridTemplateColumns: `${treeWidth}px 6px 1fr` }}>
      <aside className="tree-pane" aria-label="Projects">
        <div className="tree-header">
          <h2>Projects</h2>
          <button type="button" onClick={() => setDialog({ kind: 'newProject' })}>
            New project
          </button>
        </div>
        {noProjects ? (
          <div className="empty-card">
            <p>{STRINGS.noProjects}</p>
            <button type="button" onClick={() => setDialog({ kind: 'newProject' })}>
              {STRINGS.newProject}
            </button>
          </div>
        ) : (
          <ul role="tree" aria-label="Projects" onKeyDown={onTreeKey}>
            {projects.map((project) => {
              const isOpen = expanded.includes(project.id);
              const isSelected = selection?.kind === 'project' && selection.id === project.id;
              const key = `p:${project.id}`;
              return (
                <li key={project.id} role="none">
                  <div className="tree-node">
                    <button
                      id={`tree-${key}`}
                      type="button"
                      role="treeitem"
                      aria-expanded={isOpen}
                      aria-selected={isSelected}
                      tabIndex={(treeFocus ?? visibleNodes[0]?.key) === key ? 0 : -1}
                      className={isSelected ? 'tree-item selected' : 'tree-item'}
                      onFocus={() => setTreeFocus(key)}
                      onClick={() => {
                        setSelection({ kind: 'project', id: project.id });
                        toggleExpanded(project.id);
                      }}
                    >
                      <span aria-hidden="true">{isOpen ? '▾' : '▸'}</span> <span className="tree-name" title={project.directory ?? project.name}>{project.name}</span>
                    </button>
                    {project.directoryMissing ? <DirectoryWarning /> : null}
                    <TreeSlots />
                    <button type="button" className="node-menu" aria-label={`Actions for ${project.name}`} onClick={() => setMenuFor(menuFor === key ? null : key)}>
                      ⋯
                    </button>
                    {menuFor === key ? (
                      <div className="node-menu-list">
                        <button type="button" onClick={() => { setMenuFor(null); setDialog({ kind: 'editProject', project }); }}>Edit</button>
                        <button type="button" onClick={() => { setMenuFor(null); setDialog({ kind: 'newWorkspace', project }); }}>New workspace</button>
                      </div>
                    ) : null}
                  </div>
                  {isOpen && selectedProject?.id === project.id ? (
                    <ul role="group">
                      {workspaces.map((ws) => {
                        const wkey = `w:${ws.id}`;
                        const wSelected = selection?.kind === 'workspace' && selection.id === ws.id;
                        return (
                          <li key={ws.id} role="none" className="tree-node workspace-node">
                            <button
                              id={`tree-${wkey}`}
                              type="button"
                              role="treeitem"
                              aria-selected={wSelected}
                              tabIndex={(treeFocus ?? visibleNodes[0]?.key) === wkey ? 0 : -1}
                              className={wSelected ? 'tree-item selected' : 'tree-item'}
                              onFocus={() => setTreeFocus(wkey)}
                              onClick={() => selectWorkspace(ws)}
                            >
                              <span className="tree-name" title={ws.directory ?? `${ws.name} (${profileName(ws.harnessProfileId)})`}>{ws.name}</span>
                            </button>
                            {ws.directoryMissing ? <DirectoryWarning /> : null}
                            <TreeSlots />
                            <button type="button" className="node-menu" aria-label={`Actions for ${ws.name}`} onClick={() => setMenuFor(menuFor === wkey ? null : wkey)}>
                              ⋯
                            </button>
                            {menuFor === wkey ? (
                              <div className="node-menu-list">
                                <button type="button" onClick={() => { setMenuFor(null); setDialog({ kind: 'editWorkspace', project, workspace: ws }); }}>Edit</button>
                                <button type="button" onClick={() => { setMenuFor(null); setDialog({ kind: 'position', workspace: ws }); }}>Position and size…</button>
                              </div>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </aside>
      <div className="pane-splitter" role="separator" aria-orientation="vertical" aria-label="Resize tree" tabIndex={-1} onPointerDown={onResizeTree} />
      <section className="viewport-pane" aria-label="Viewport">
        {noProjects || !selectedProject ? (
          <div className="empty-card centred-card">
            <p>{STRINGS.noProjects}</p>
            <button type="button" onClick={() => setDialog({ kind: 'newProject' })}>
              {STRINGS.newProject}
            </button>
          </div>
        ) : workspaces.length === 0 ? (
          <div className="empty-card centred-card">
            <p>{STRINGS.noWorkspaces}</p>
            <button type="button" onClick={() => setDialog({ kind: 'newWorkspace', project: selectedProject })}>
              {STRINGS.newWorkspace}
            </button>
          </div>
        ) : null}
        <div className="canvas-host" ref={hostRef}>
          {selectedProject && workspaces.length > 0 ? (
            <Canvas
              workspaces={workspaces}
              view={currentView}
              onViewChange={setView}
              onGeometry={saveGeometry}
              onFrameAction={(id, action) => {
                const ws = workspaces.find((w) => w.id === id);
                if (!ws || !selectedProject) return;
                if (action === 'position') setDialog({ kind: 'position', workspace: ws });
                else setDialog({ kind: 'editWorkspace', project: selectedProject, workspace: ws });
              }}
              onLayoutError={(retry) => setToast({ text: STRINGS.layoutNotSaved, retry })}
              onAnnounce={setAnnouncement}
              profileName={profileName}
              selectedId={selection?.kind === 'workspace' ? selection.id : null}
              onSelect={(id) => {
                const ws = workspaces.find((w) => w.id === id);
                if (ws) setSelection({ kind: 'workspace', id, projectId: ws.projectId });
              }}
              focusRequest={focusRequest}
            />
          ) : null}
        </div>
      </section>
      <div className="visually-hidden" role="status" aria-live="polite">
        {announcement}
      </div>
      {toast ? (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.retry ? (
            <button
              type="button"
              onClick={() => {
                const retry = toast.retry;
                setToast(null);
                retry?.();
              }}
            >
              {STRINGS.retry}
            </button>
          ) : null}
        </div>
      ) : null}

      {dialog?.kind === 'newProject' ? (
        <ProjectDialog project={null} profiles={profiles} onClose={() => setDialog(null)} onSave={(input) => saveProject(input, null)} />
      ) : null}
      {dialog?.kind === 'editProject' ? (
        <ProjectDialog project={dialog.project} profiles={profiles} onClose={() => setDialog(null)} onSave={(input) => saveProject(input, dialog.project)} />
      ) : null}
      {dialog?.kind === 'newWorkspace' ? (
        <WorkspaceDialog
          workspace={null}
          project={dialog.project}
          profiles={profiles}
          onClose={() => setDialog(null)}
          onSave={(input) => saveWorkspace(null, dialog.project, input)}
        />
      ) : null}
      {dialog?.kind === 'editWorkspace' ? (
        <WorkspaceDialog
          workspace={dialog.workspace}
          project={dialog.project}
          profiles={profiles}
          onClose={() => setDialog(null)}
          onSave={(input) => saveWorkspace(dialog.workspace, dialog.project, input)}
        />
      ) : null}
      {dialog?.kind === 'position' ? (
        <PositionDialog
          name={dialog.workspace.name}
          values={{
            x: dialog.workspace.x,
            y: dialog.workspace.y,
            columns: columnsFor(dialog.workspace.width),
            height: Math.max(dialog.workspace.height, minFrameHeight(0, 1)),
          }}
          onClose={() => setDialog(null)}
          onSave={(values) => savePosition(dialog.workspace, values)}
        />
      ) : null}
    </div>
  );
}
