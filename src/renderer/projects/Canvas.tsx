import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { FrameGeometryDto, SessionDto, StatusAggregateDto, WorkspaceDto } from '../../shared/api';
import { CostValue, costDescId } from '../cost/CostValue';
import { valueFor, type CostMaps } from '../cost/useCostSummary';
import { SessionTile, type SessionTileAction } from '../sessions/SessionTile';
import { StatusBadge, UnreadDot } from '../status/StatusBadge';
import {
  claimedHeight,
  clampZoom,
  columnsFor,
  dropPosition,
  resizeFrom,
  type ResizeEdges,
  fitZoom,
  frameWidthForColumns,
  minFrameHeight,
  minFrameWidth,
  overlaps,
  pushDown,
  SNAP,
  snap,
  workspaceFrame,
  ZOOM_STEP,
  type Frame,
  type Rect,
} from '../../shared/canvasLayout';
import { centreOn, scaleOf, tileStale, zoomAround, type CanvasView, wheelZoom } from './canvasView';
import { STRINGS } from './strings';
import { workspaceMenuItems, type WorkspaceAction } from './objectMenus';
import { ZoomControl } from './ZoomControl';
import { Icon } from '../ui/Icon';
import { LoadError } from './loadStates';
import { trackPointerFocus } from '../ui/pointerFocus';
import { Menu, useMenu } from '../ui/Menu';
import { isMenuKey } from '../ui/menuKeys';
import { isMacPlatform } from '../terminal/chords';
import { FIT_ALL_EVENT, jumpChordFor, platformOf, primaryChord } from '../../shared/shortcuts';

const ROW_STEP = 168;

type ResizeEdge = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';
const EDGE_ALL: ResizeEdge[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

function edgesOf(edge: ResizeEdge): ResizeEdges {
  return { n: edge.includes('n'), s: edge.includes('s'), e: edge.includes('e'), w: edge.includes('w') };
}
type Gesture =
  | { kind: 'pan'; startX: number; startY: number; origin: CanvasView }
  | { kind: 'move'; id: string; startX: number; startY: number; origin: Rect }
  | { kind: 'resize'; id: string; edge: ResizeEdge; startX: number; startY: number; origin: Rect };

export interface CanvasProps {
  workspaces: WorkspaceDto[];
  // The current workspace (018): its "+" tooltip shows the New session chord; the hold overlay numbers its tiles.
  currentWorkspaceId: string | null;
  view: CanvasView;
  onViewChange(view: CanvasView): void;
  onGeometry(id: string, geometry: FrameGeometryDto): Promise<void>;
  onFrameAction(id: string, action: WorkspaceAction): void;
  onLayoutError(retry: () => void): void;
  onAnnounce(text: string): void;
  profileName(id: string): string;
  selectedId: string | null;
  onSelect(id: string): void;
  focusRequest: { id: string; nonce: number } | null;
  // Sessions per workspace id, and the last thumbnail per session id (006 tiles).
  sessions: Record<string, SessionDto[]>;
  sessionsLoad: 'loading' | 'ready' | 'error';
  // The reason of a failed session read.
  sessionsError?: string;
  onRetrySessions(): void;
  thumbnails: Record<string, string | null>;
  // The last hook status per session id (011), and the unread session ids.
  liveStatus: Record<string, string>;
  // Sessions whose idle status is "may be out of date" (011 D4).
  staleIds: Record<string, boolean>;
  // Status updates have stopped (011): every tile keeps its last status and shows "May be out of date".
  statusStale?: boolean;
  unreadIds: readonly string[];
  // Aggregates per workspace id for the frame header status slot (011).
  workspaceStatus: Record<string, StatusAggregateDto>;
  // Cost values (015): the frame header shows its workspace, each tile its session. null while loading.
  costs: CostMaps | null;
  costError: boolean;
  onTileAction(session: SessionDto, action: SessionTileAction): void;
  // "+" and the empty frame's "New session": starts at once (017).
  onNewSession(workspaceId: string): void;
  // Workspaces whose quick start is in flight: their buttons are disabled with a spinner.
  startingIds: readonly string[];
}

// Frames of one project: position and size on the 8 px grid, drawn with auto-grown height. Session tiles sit in the
// frame body (006).
export function Canvas(props: CanvasProps) {
  const { workspaces, currentWorkspaceId, view, onViewChange, onGeometry, onFrameAction, onLayoutError, onAnnounce, profileName, selectedId, onSelect, focusRequest, sessions, sessionsLoad, sessionsError = '', onRetrySessions, thumbnails, liveStatus, staleIds, statusStale = false, unreadIds, workspaceStatus, costs, costError, onTileAction, onNewSession, startingIds } = props;
  // The one frame menu (017): which workspace it is for.
  const frameMenu = useMenu();
  const [menuFrame, setMenuFrame] = useState<string | null>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  // The unrounded zoom of wheel and pinch gestures.
  const exactZoom = useRef(0);
  useEffect(() => trackPointerFocus(window, document.documentElement), []);
  const frameRefs = useRef(new Map<string, HTMLDivElement>());
  const gestureRef = useRef<Gesture | null>(null);
  const [live, setLive] = useState<CanvasView | null>(null);
  const [preview, setPreview] = useState<{ id: string; rect: Rect; collidesWith: string | null; pushes?: boolean } | null>(null);
  const shown = live ?? view;
  const latestView = useRef(shown);
  latestView.current = shown;
  const persistTimer = useRef<number | null>(null);
  const viewChangeRef = useRef(onViewChange);
  viewChangeRef.current = onViewChange;
  // A parent view change (project switch, or a persisted write) replaces any local gesture preview.
  useEffect(() => {
    setLive(null);
  }, [view]);
  useEffect(
    () => () => {
      if (persistTimer.current === null) return;
      window.clearTimeout(persistTimer.current);
      persistTimer.current = null;
      if (pendingView.current) viewChangeRef.current(pendingView.current);
      pendingView.current = null;
    },
    [],
  );

  const frames: Frame[] = useMemo(
    () => workspaces.map((w) => workspaceFrame(w, sessions[w.id]?.length ?? 0)),
    [workspaces, sessions],
  );
  const byId = useMemo(() => new Map(workspaces.map((w) => [w.id, w])), [workspaces]);
  // Tab and screen-reader order: row by row, left to right (004 D26).
  const ordered = useMemo(() => [...workspaces].sort((a, b) => a.y - b.y || a.x - b.x), [workspaces]);

  const tileCount = (id: string): number => sessions[id]?.length ?? 0;
  const rectOf = (w: WorkspaceDto): Rect => workspaceFrame(w, tileCount(w.id));
  const minHeightOf = (id: string, width: number): number => minFrameHeight(tileCount(id), columnsFor(width));

  const nameOf = (id: string): string => byId.get(id)?.name ?? '';

  // Pending pan/zoom: written after 300 ms, or at once on unmount so a switch does not drop it.
  const pendingView = useRef<CanvasView | null>(null);
  function schedulePersist(next: CanvasView) {
    if (persistTimer.current !== null) window.clearTimeout(persistTimer.current);
    pendingView.current = next;
    persistTimer.current = window.setTimeout(() => {
      persistTimer.current = null;
      pendingView.current = null;
      viewChangeRef.current(next);
    }, 300);
  }

  // Wheel: plain pans both axes (trackpad), Shift pans horizontally, Cmd/Ctrl zooms around the pointer.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const anchor = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      const current = latestView.current;
      let next: CanvasView;
      if (e.ctrlKey || e.metaKey) {
        exactZoom.current = wheelZoom(exactZoom.current, current.zoom, e.deltaY, e.ctrlKey);
        next = zoomAround(current, clampZoom(exactZoom.current), anchor);
      } else if (e.shiftKey) {
        next = { ...current, panX: current.panX - (e.deltaY || e.deltaX) };
      } else {
        next = { ...current, panX: current.panX - e.deltaX, panY: current.panY - e.deltaY };
      }
      setLive(next);
      schedulePersist(next);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
    // schedulePersist reads viewChangeRef, so the listener never holds a stale callback.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Canvas zoom keys (018, replaces 004 D25): Cmd/Ctrl +, -, 0 change the canvas zoom, not the page zoom. Cmd/Ctrl+1
  // no longer runs Fit all; Fit all stays in the zoom menu and the palette.
  const shortcutRef = useRef<(e: KeyboardEvent) => void>(() => undefined);
  shortcutRef.current = (e: KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    if (e.key === '=' || e.key === '+') zoomBy(ZOOM_STEP);
    else if (e.key === '-') zoomBy(-ZOOM_STEP);
    else if (e.key === '0') setZoom(100);
    else return;
    e.preventDefault();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => shortcutRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Holding Cmd (macOS) or Ctrl+Shift (Linux) for 400 ms numbers the first nine tiles of the current workspace (018).
  // The numbers stay on their tiles while the canvas pans or zooms; another key, the release or a window blur hides them.
  const [chips, setChips] = useState<{ n: number; left: number; top: number }[] | null>(null);
  const chipsShown = useRef(false);
  const currentRef = useRef(currentWorkspaceId);
  currentRef.current = currentWorkspaceId;
  const measureChipsRef = useRef<() => { n: number; left: number; top: number }[] | null>(() => null);
  measureChipsRef.current = () => {
    const id = currentRef.current;
    if (id === null) return null;
    const frame = document.querySelector<HTMLElement>(`[data-frame][data-workspace-id="${CSS.escape(id)}"]`);
    const tiles = Array.from(frame?.querySelectorAll<HTMLElement>('[data-session-id]') ?? []).slice(0, 9);
    if (tiles.length === 0) return null;
    return tiles.map((tile, i) => {
      const r = tile.getBoundingClientRect();
      return { n: i + 1, left: r.left + 6, top: r.top + 6 };
    });
  };
  // While the numbers show, a pan or zoom re-measures them after the DOM has moved.
  useLayoutEffect(() => {
    if (!chipsShown.current) return;
    const next = measureChipsRef.current();
    chipsShown.current = next !== null;
    setChips(next);
  }, [view, workspaces]);
  useEffect(() => {
    const isMac = platformOf(isMacPlatform()) === 'mac';
    const held = (e: KeyboardEvent): boolean => (isMac ? e.metaKey : e.ctrlKey && e.shiftKey);
    let timer: ReturnType<typeof setTimeout> | null = null;
    const hide = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      chipsShown.current = false;
      setChips(null);
    };
    const show = () => {
      timer = null;
      const next = measureChipsRef.current();
      if (next === null) return;
      chipsShown.current = true;
      setChips(next);
    };
    const onDown = (e: KeyboardEvent) => {
      if (!['Meta', 'Control', 'Shift'].includes(e.key)) {
        hide();
        return;
      }
      if (held(e) && !chipsShown.current && timer === null) timer = setTimeout(show, 400);
    };
    const onUp = (e: KeyboardEvent) => {
      if (!held(e)) hide();
    };
    // Fit all is asked for by the palette (018); the zoom menu calls it directly.
    const onFit = () => fitAllRef.current();
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', hide);
    window.addEventListener(FIT_ALL_EVENT, onFit);
    return () => {
      hide();
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', hide);
      window.removeEventListener(FIT_ALL_EVENT, onFit);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const fitAllRef = useRef<() => void>(() => undefined);
  fitAllRef.current = () => fitAll();

  function commitView(next: CanvasView) {
    setLive(null);
    onViewChange(next);
  }

  function viewportSize(): { width: number; height: number } {
    const el = viewportRef.current;
    return el ? { width: el.clientWidth, height: el.clientHeight } : { width: 800, height: 600 };
  }

  function zoomBy(delta: number) {
    const size = viewportSize();
    commitView(zoomAround(latestView.current, clampZoom(latestView.current.zoom + delta), { x: size.width / 2, y: size.height / 2 }));
  }

  function setZoom(percent: number) {
    const size = viewportSize();
    commitView(zoomAround(latestView.current, clampZoom(percent), { x: size.width / 2, y: size.height / 2 }));
  }

  function fitAll() {
    if (frames.length === 0) return;
    const size = viewportSize();
    const minX = Math.min(...frames.map((f) => f.x));
    const minY = Math.min(...frames.map((f) => f.y));
    const maxX = Math.max(...frames.map((f) => f.x + f.width));
    const maxY = Math.max(...frames.map((f) => f.y + f.height));
    const bounds = { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    const zoom = fitZoom(bounds, size);
    commitView(centreOn({ ...latestView.current, zoom }, bounds, size));
  }

  // Focusing a frame (selection or keyboard) scrolls it into view.
  useLayoutEffect(() => {
    if (!focusRequest) return;
    const w = byId.get(focusRequest.id);
    if (!w) return;
    const size = viewportSize();
    const next = centreOn(latestView.current, rectOf(w), size);
    commitView(next);
    frameRefs.current.get(w.id)?.focus({ preventScroll: true });
  }, [focusRequest?.nonce]);

  function onBackgroundDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('[data-frame]')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    gestureRef.current = { kind: 'pan', startX: e.clientX, startY: e.clientY, origin: latestView.current };
    onSelect('');
  }

  function startFrameGesture(e: React.PointerEvent<HTMLElement>, id: string, mode: 'move' | ResizeEdge) {
    if (e.button !== 0) return;
    // Buttons in the header (New session, Workspace actions) are not drag handles.
    if (mode === 'move' && (e.target as HTMLElement).closest('button')) return;
    e.stopPropagation();
    const w = byId.get(id);
    if (!w) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    onSelect(id);
    const origin = rectOf(w);
    gestureRef.current =
      mode === 'move'
        ? { kind: 'move', id, startX: e.clientX, startY: e.clientY, origin }
        : { kind: 'resize', id, edge: mode, startX: e.clientX, startY: e.clientY, origin };
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const g = gestureRef.current;
    if (!g) return;
    const s = scaleOf(latestView.current);
    if (g.kind === 'pan') {
      setLive({ ...g.origin, panX: g.origin.panX + (e.clientX - g.startX), panY: g.origin.panY + (e.clientY - g.startY) });
      return;
    }
    const dx = (e.clientX - g.startX) / s;
    const dy = (e.clientY - g.startY) / s;
    if (g.kind === 'move') {
      const cand = { x: g.origin.x + dx, y: g.origin.y + dy, width: g.origin.width, height: g.origin.height };
      const rect = { ...cand, x: snap(cand.x), y: snap(cand.y) };
      const clash = frames.find((f) => f.id !== g.id && overlaps(f, rect));
      setPreview({ id: g.id, rect, collidesWith: clash ? clash.id : null });
      return;
    }
    const ed = edgesOf(g.edge);
    const min = { width: minFrameWidth(), height: (width: number) => minHeightOf(g.id, width) };
    const fitted = resizeFrom(frames, g.id, g.origin, ed, { dx, dy }, min);
    // The requested rect (before stopping at a neighbour) decides whether to show the collision warning.
    const sdx = ed.e || ed.w ? snap(dx) : 0;
    const sdy = ed.s || ed.n ? snap(dy) : 0;
    const requested: Rect = {
      x: ed.w ? g.origin.x + sdx : g.origin.x,
      y: ed.n ? g.origin.y + sdy : g.origin.y,
      width: g.origin.width + (ed.e ? sdx : 0) - (ed.w ? sdx : 0),
      height: g.origin.height + (ed.s ? sdy : 0) - (ed.n ? sdy : 0),
    };
    const clash = frames.find((f) => f.id !== g.id && overlaps(f, requested));
    setPreview({ id: g.id, rect: fitted, collidesWith: clash ? clash.id : null, pushes: true });
  }

  async function onPointerUp() {
    const g = gestureRef.current;
    gestureRef.current = null;
    if (!g) return;
    if (g.kind === 'pan') {
      const moved = latestView.current;
      commitView({ ...moved });
      return;
    }
    const p = preview;
    setPreview(null);
    if (!p || p.id !== g.id) return;
    const w = byId.get(g.id);
    if (!w) return;
    if (g.kind === 'move') {
      const valid = dropPosition(frames, g.id, p.rect);
      if (!valid) {
        onAnnounce(STRINGS.refusedMove(w.name, nameOf(p.collidesWith ?? '')));
        return;
      }
      if (valid.x === w.x && valid.y === w.y) return;
      await save(w, { x: valid.x, y: valid.y, width: w.width, height: w.height }, `${w.name} moved to X ${valid.x}, Y ${valid.y}`);
      return;
    }
    if (p.collidesWith) {
      onAnnounce(STRINGS.refusedResize(w.name));
      return;
    }
    if (p.rect.width === w.width && p.rect.height === w.height) return;
    await save(w, { x: p.rect.x, y: p.rect.y, width: p.rect.width, height: p.rect.height }, STRINGS.resized(w.name, columnsFor(p.rect.width), p.rect.height));
  }

  // Keyboard move and resize on a focused frame (004 D26). Same rules as the pointer.
  function onFrameKey(e: React.KeyboardEvent<HTMLDivElement>, w: WorkspaceDto) {
    if (e.target !== e.currentTarget) return;
    if (isMenuKey(e)) {
      e.preventDefault();
      setMenuFrame(w.id);
      frameMenu.openAtElement(e.currentTarget);
      return;
    }
    const step = e.shiftKey ? 64 : SNAP;
    const arrow = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, [number, number]>)[e.key];
    if (!arrow || !e.altKey) return;
    e.preventDefault();
    const current = rectOf(w);
    if (e.altKey && e.ctrlKey) {
      // One tile column is 256 px, one tile row is 168 px (see canvasLayout).
      const width = frameWidthForColumns(Math.max(1, columnsFor(w.width) + arrow[0]));
      const min = minHeightOf(w.id, width);
      if (arrow[1] < 0 && current.height <= min) {
        onAnnounce(STRINGS.refusedSmaller(w.name));
        return;
      }
      const height = Math.max(min, current.height + arrow[1] * ROW_STEP);
      // A narrower frame that grows for its tiles pushes the frames below; a taller one stops at them.
      const candidate = { x: w.x, y: w.y, width, height: claimedHeight(height, min, current.height) };
      if (!frames.every((f) => f.id === w.id || !overlaps(f, candidate))) {
        const clash = frames.find((f) => f.id !== w.id && overlaps(f, candidate));
        onAnnounce(STRINGS.refusedResize(w.name, nameOf(clash?.id ?? '')));
        return;
      }
      void save(w, { x: w.x, y: w.y, width, height }, STRINGS.resized(w.name, columnsFor(width), height));
      return;
    }
    if (!e.altKey) return;
    const candidate = { x: w.x + arrow[0] * step, y: w.y + arrow[1] * step, width: w.width, height: current.height };
    const valid = dropPosition(frames, w.id, candidate);
    if (!valid) {
      const clash = frames.find((f) => f.id !== w.id && overlaps(f, candidate));
      onAnnounce(STRINGS.refusedMove(w.name, nameOf(clash?.id ?? '')));
      return;
    }
    void save(w, { x: valid.x, y: valid.y, width: w.width, height: current.height }, `${w.name} moved to X ${valid.x}, Y ${valid.y}`);
  }

  async function save(w: WorkspaceDto, geometry: FrameGeometryDto, announcement: string) {
    try {
      await onGeometry(w.id, geometry);
      onAnnounce(announcement);
    } catch {
      onAnnounce(STRINGS.layoutNotSaved);
      onLayoutError(() => void save(w, geometry, announcement));
    }
  }

  // While a resize is dragged, the frames it will push are shown where they will land.
  const pushed = preview?.pushes ? new Map(pushDown(frames.map((f) => (f.id === preview.id ? { ...preview.rect, id: f.id } : f))).map((f) => [f.id, f])) : null;

  const transform = `translate(${shown.panX}px, ${shown.panY}px) scale(${scaleOf(shown)})`;

  return (
    <div className="canvas-root">
      <div
        ref={viewportRef}
        className="canvas-viewport"
        role="region"
        aria-label={STRINGS.canvasLabel}
        onPointerDown={onBackgroundDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => void onPointerUp()}
        onPointerCancel={() => void onPointerUp()}
        onKeyDown={(e) => {
          if (e.target !== e.currentTarget) return;
          const pan = { ArrowLeft: [40, 0], ArrowRight: [-40, 0], ArrowUp: [0, 40], ArrowDown: [0, -40] } as Record<string, [number, number]>;
          const d = pan[e.key];
          if (!d) return;
          e.preventDefault();
          commitView({ ...latestView.current, panX: latestView.current.panX + d[0], panY: latestView.current.panY + d[1] });
        }}
        tabIndex={0}
      >
        <div className="canvas-world" style={{ transform, transformOrigin: '0 0' }}>
          {ordered.map((w) => {
            const base = rectOf(w);
            const p = preview && preview.id === w.id ? preview : null;
            const rect = p ? p.rect : (pushed?.get(w.id) ?? base);
            const warning = p ? p.collidesWith : null;
            const frameSessions = sessions[w.id] ?? [];
            const isSelected = selectedId === w.id;
            return (
              <div
                key={w.id}
                ref={(el) => {
                  if (el) frameRefs.current.set(w.id, el);
                  else frameRefs.current.delete(w.id);
                }}
                data-frame
                data-workspace-id={w.id}
                role="group"
                aria-label={STRINGS.frameLabel(w.name, frameSessions.length)}
                aria-describedby={costDescId('frame', w.id)}
                tabIndex={0}
                aria-current={isSelected ? 'true' : undefined}
                className={`frame${isSelected ? ' frame-selected' : ''}${warning ? ' frame-warning' : ''}`}
                style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
                onFocus={() => onSelect(w.id)}
                onKeyDown={(e) => onFrameKey(e, w)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setMenuFrame(w.id);
                  frameMenu.openAtPoint(e.clientX, e.clientY, e.currentTarget);
                }}
              >
                <div className="frame-header" onPointerDown={(e) => startFrameGesture(e, w.id, 'move')}>
                  <span className="frame-name" title={w.name}>
                    {w.name}
                  </span>
                  <span className="frame-harness" title="Harness">
                    {profileName(w.harnessProfileId)}
                  </span>
                  <span className="frame-status-slot">
                    {(() => {
                      const agg = workspaceStatus[w.id];
                      if (!agg || agg.summary === '') return null;
                      return (
                        <>
                          <StatusBadge status={agg.top} narrow />
                          <UnreadDot count={agg.counts.unread} />
                          <span className="frame-status-slot__counts">{agg.summary}</span>
                        </>
                      );
                    })()}
                  </span>
                  <CostValue className="frame-cost-slot" agg={valueFor(costs, 'workspaces', w.id)} error={costError} descId={costDescId('frame', w.id)} />
                  <button
                    type="button"
                    className="icon-button compact frame-new"
                    title={w.id === currentWorkspaceId ? `New session (${primaryChord('newSession', platformOf(isMacPlatform())) ?? ''})` : 'New session'}
                    disabled={startingIds.includes(w.id)}
                    aria-busy={startingIds.includes(w.id)}
                    onClick={() => onNewSession(w.id)}
                  >
                    <Icon name={startingIds.includes(w.id) ? 'spinner' : 'plus'} className={startingIds.includes(w.id) ? 'spinner' : undefined} />
                    <span className="visually-hidden">New session</span>
                  </button>
                  <button
                    type="button"
                    className="icon-button compact frame-menu"
                    aria-label="Workspace actions"
                    title="Workspace actions"
                    aria-haspopup="menu"
                    aria-expanded={frameMenu.isOpen && menuFrame === w.id}
                    onClick={(e) => {
                      // A second click closes the menu; a press on another frame's button closes it first (outside click).
                      setMenuFrame(w.id);
                      frameMenu.toggleFrom(e.currentTarget);
                    }}
                  >
                    <Icon name="more" />
                  </button>
                </div>
                <div className="frame-body">
                  {sessionsLoad === 'loading' ? (
                    <div className="tile-placeholder tile-placeholder--loading" role="status">
                      <span className="visually-hidden">Loading sessions…</span>
                    </div>
                  ) : sessionsLoad === 'error' ? (
                    <LoadError text="Could not load sessions." reason={sessionsError} onRetry={onRetrySessions} />
                  ) : frameSessions.length === 0 ? (
                    <div className="tile-placeholder">
                      <span>No sessions yet</span>
                      <button
                        type="button"
                        className="primary compact"
                        disabled={startingIds.includes(w.id)}
                        aria-busy={startingIds.includes(w.id)}
                        onClick={() => onNewSession(w.id)}
                      >
                        {startingIds.includes(w.id) ? <Icon name="spinner" className="spinner" /> : null}
                        New session
                      </button>
                    </div>
                  ) : (
                    <div className="tile-grid">
                      {frameSessions.map((session, index) => (
                        <SessionTile
                          key={session.id}
                          session={session}
                          openChord={w.id === currentWorkspaceId && index < 9 ? jumpChordFor(index + 1, platformOf(isMacPlatform())) : undefined}
                          preview={thumbnails[session.id] ?? null}
                          liveStatus={session.status === 'running' ? (liveStatus[session.id] ?? 'unknown') : 'exited'}
                          unread={unreadIds.includes(session.id)}
                          stale={tileStale(staleIds, session.id, statusStale)}
                          cost={valueFor(costs, 'sessions', session.id)}
                          costError={costError}
                          orchestration={session.orchestration}
                          onAction={onTileAction}
                        />
                      ))}
                    </div>
                  )}
                </div>
                {warning ? <div className="frame-warning-text">{STRINGS.overlaps(nameOf(warning))}</div> : null}
                {EDGE_ALL.map((edge) => (
                  <div
                    key={edge}
                    className={`resize-handle resize-${edge}`}
                    aria-hidden="true"
                    onPointerDown={(e) => startFrameGesture(e, w.id, edge)}
                  />
                ))}
              </div>
            );
          })}
        </div>
      </div>
      {chips ? (
        <div className="tile-numbers" aria-hidden="true">
          {chips.map((chip) => (
            <span key={chip.n} className="tile-number" style={{ left: chip.left, top: chip.top }}>
              {chip.n}
            </span>
          ))}
        </div>
      ) : null}
      <ZoomControl
        zoom={shown.zoom}
        min={50}
        max={150}
        onZoomIn={() => zoomBy(ZOOM_STEP)}
        onZoomOut={() => zoomBy(-ZOOM_STEP)}
        onReset={() => setZoom(100)}
        onFitAll={fitAll}
      />
      <Menu
        menu={frameMenu}
        label="Workspace actions"
        items={workspaceMenuItems((action) => {
          if (menuFrame !== null) onFrameAction(menuFrame, action);
        })}
      />
    </div>
  );
}
