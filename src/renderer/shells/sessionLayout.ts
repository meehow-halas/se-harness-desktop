import type { JsonValue } from '../../shared/api';

// The open session's shell layout (029 D1, D13, D14), stored per session in the app settings key-value store.
// The stored value is an object so a pane `kind` can be added later without a format change (D15).
export type ShellLayoutMode = 'replace' | 'split';

// The side pane's kind (031): the shell (terminal) or the read-only Files tree; Changes (050) is the session's git changes;
// Worktrees (051) lists the repository's git worktrees (session screen only).
// A missing or unknown stored value is `shell`.
export type PaneKind = 'shell' | 'files' | 'changes' | 'worktrees' | 'artifacts' | 'tasks';

export interface SessionLayout {
  mode: ShellLayoutMode;
  // The user changed the mode in this session (038 R5): its own mode is kept. Otherwise the app's default mode applies.
  modeOwn: boolean;
  // The kind the pane shows while shown (031). The kind is kept while the pane is hidden.
  kind: PaneKind;
  // The shell pane's share of the body width (Split), in percent.
  shellWidthPct: number;
  // The shell is shown: full-size in Replace, the right pane in Split.
  shellShown: boolean;
}

// The app-wide default side-pane mode (038 R5, Q7, Q9), stored in the app settings key-value store. Split view unless set.
export const SIDE_PANE_MODE_KEY = 'sidePane.defaultMode';
export const DEFAULT_SIDE_PANE_MODE: ShellLayoutMode = 'split';

export function sidePaneModeFrom(value: unknown): ShellLayoutMode {
  return value === 'replace' || value === 'split' ? value : DEFAULT_SIDE_PANE_MODE;
}

export const DEFAULT_LAYOUT: SessionLayout = { mode: DEFAULT_SIDE_PANE_MODE, modeOwn: false, kind: 'shell', shellWidthPct: 50, shellShown: false };

// Each pane is at least this wide (D14).
export const MIN_PANE_PX = 320;
// Splitter range before the pixel minimum applies (D14).
export const MIN_WIDTH_PCT = 25;
export const MAX_WIDTH_PCT = 75;
export const KEY_STEP_PCT = 5;
// A drag snaps to the even split when the right section's whole percent is this close to it (133).
const SNAP_RANGE_PCT = 2;

export function layoutKey(sessionId: string): string {
  return `session.shellLayout.${sessionId}`;
}

// Stored values are checked before use: anything unknown falls back to the defaults.
export function parseLayout(value: JsonValue | undefined): SessionLayout {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return DEFAULT_LAYOUT;
  const storedMode = value.mode === 'split' || value.mode === 'replace' ? value.mode : null;
  const mode = storedMode ?? DEFAULT_LAYOUT.mode;
  // A layout stored before 038 has no `modeOwn`: its stored mode is kept as its own (Q4).
  const modeOwn = typeof value.modeOwn === 'boolean' ? value.modeOwn : storedMode !== null;
  const width = typeof value.shellWidthPct === 'number' && Number.isFinite(value.shellWidthPct) ? value.shellWidthPct : DEFAULT_LAYOUT.shellWidthPct;
  const shown = typeof value.shellShown === 'boolean' ? value.shellShown : DEFAULT_LAYOUT.shellShown;
  const kind = paneKindFrom(value.kind);
  return { mode, modeOwn, kind, shellWidthPct: clampPct(width), shellShown: shown };
}

// Stored kind check (031, 050): anything that is not a known kind is the shell.
export function paneKindFrom(value: unknown): PaneKind {
  return value === 'files' || value === 'changes' || value === 'worktrees' || value === 'artifacts' || value === 'tasks' ? value : 'shell';
}

export function clampPct(pct: number): number {
  return Math.min(MAX_WIDTH_PCT, Math.max(MIN_WIDTH_PCT, pct));
}

// The allowed shell width for a body this wide: the 25–75 % range, narrowed so that both panes keep MIN_PANE_PX.
// null when the body cannot hold two panes (Split then displays as Replace).
export function widthBounds(bodyPx: number): { min: number; max: number } | null {
  if (bodyPx <= 0) return null;
  const minByPane = (MIN_PANE_PX / bodyPx) * 100;
  const min = Math.max(MIN_WIDTH_PCT, minByPane);
  const max = Math.min(MAX_WIDTH_PCT, 100 - minByPane);
  return min <= max ? { min, max } : null;
}

// The layout that is displayed: Split only when the body can hold both panes. The stored setting is not changed.
export function displayedMode(layout: SessionLayout, bodyPx: number): ShellLayoutMode {
  return layout.mode === 'split' && widthBounds(bodyPx) !== null ? 'split' : 'replace';
}

// The shell width used for drawing: the stored share, moved into the allowed range for this body.
export function displayedWidthPct(layout: SessionLayout, bodyPx: number): number {
  const bounds = widthBounds(bodyPx);
  if (bounds === null) return layout.shellWidthPct;
  return Math.min(bounds.max, Math.max(bounds.min, layout.shellWidthPct));
}

// The layout with the mode that applies (038 R5): the session's own mode, else the app's default mode.
export function withDefaultMode(layout: SessionLayout, defaultMode: ShellLayoutMode): SessionLayout {
  return layout.modeOwn || layout.mode === defaultMode ? layout : { ...layout, mode: defaultMode };
}

// The mode button and the mode chord (038 R6, R7): the other mode, from now on the session's own. `shown` is the mode
// displayed now (Split shows as full view when the body is too narrow). Visibility, kind and width stay as they are.
export function toggledMode(layout: SessionLayout, shown: ShellLayoutMode): SessionLayout {
  return { ...layout, mode: shown === 'split' ? 'replace' : 'split', modeOwn: true };
}

// Entering a session (D4): Replace always starts on the session terminal; Split keeps the stored visibility.
export function enteredLayout(layout: SessionLayout): SessionLayout {
  return layout.mode === 'replace' ? { ...layout, shellShown: false } : layout;
}

// The shell width for a drag or key press: kept in the 25–75 % range and the 320 px minimum (D14).
export function shellWidthClamped(pct: number, bodyPx: number): number {
  const bounds = widthBounds(bodyPx);
  return bounds === null ? clampPct(pct) : Math.min(bounds.max, Math.max(bounds.min, pct));
}

// The right section's width for a pointer drag, after the limits: exactly 50 near the middle, else unchanged (133).
export function snapRightPct(rightPct: number): number {
  return Math.abs(Math.round(rightPct) - 50) <= SNAP_RANGE_PCT ? 50 : rightPct;
}

// The shell's share of the body from a pointer position: the shell is on the right, so its width is right − x.
export function pointerWidthPct(clientX: number, rect: { right: number; width: number }): number {
  return ((rect.right - clientX) / rect.width) * 100;
}

// Left widens the shell by one step, Right narrows it (D10). null for any other key.
export function keyWidthPct(current: number, key: string): number | null {
  if (key === 'ArrowLeft') return current + KEY_STEP_PCT;
  if (key === 'ArrowRight') return current - KEY_STEP_PCT;
  return null;
}

// The stored form (D13): a plain object, so the settings store accepts it as JSON.
export function layoutJson(layout: SessionLayout): JsonValue {
  return { mode: layout.mode, modeOwn: layout.modeOwn, kind: layout.kind, shellWidthPct: layout.shellWidthPct, shellShown: layout.shellShown };
}

// The focus chord (033, Cmd+` on macOS, Ctrl+` on Linux): what it does now. `split` is the displayed mode, `inPane` whether focus is in the pane.
export type FocusSwitch = 'to-harness' | 'to-pane' | 'hide-pane' | 'show-pane';

export function focusSwitch(layout: SessionLayout, split: boolean, inPane: boolean): FocusSwitch {
  if (layout.shellShown && split) return inPane ? 'to-harness' : 'to-pane';
  if (layout.shellShown) return 'hide-pane';
  return 'show-pane';
}

// The Terminal and Files chords (031): hidden → show that kind; shown with that kind → hide; shown with the other kind →
// switch to that kind. The width and the mode stay as they are.
export function togglePane(layout: SessionLayout, kind: PaneKind): SessionLayout {
  if (layout.shellShown && layout.kind === kind) return { ...layout, shellShown: false };
  return { ...layout, kind, shellShown: true };
}

// The focus region (079): where the user is working in a session view. The last keyboard focus or press decides; the
// region is stored separately from DOM focus because a press on non-focusable pane content moves no focus.
export type FocusRegion = 'harness' | 'pane';
// Where a focus or pointer event happened: inside the side pane, inside the harness area, or elsewhere (session bar,
// sidebar, dialogs, menus).
export type FocusArea = FocusRegion | 'other';

// R2, R5: an event inside one of the two areas sets the region; an event outside both leaves it as it was.
export function regionAfterEvent(current: FocusRegion, area: FocusArea): FocusRegion {
  return area === 'other' ? current : area;
}

// R3: the region that applies now. A hidden pane leaves only the harness; Replace with the pane shown leaves only the
// pane (`split` is the displayed mode); in Split the tracked region applies.
export function effectiveRegion(layout: SessionLayout, split: boolean, tracked: FocusRegion): FocusRegion {
  if (!layout.shellShown) return 'harness';
  return split ? tracked : 'pane';
}

// The pane chords of a session view (079 R6–R9): what the chord for `kind` does now.
// show: the pane is hidden → show that kind and focus it. hide: that kind is shown and the user is in the pane (or in
// Replace) → hide it, focus the harness. focus-pane: that kind is shown in Split, the user is in the harness → only
// move focus into the pane. switch: another kind is shown → switch to `kind` and focus it.
export type PaneChord = 'show' | 'hide' | 'focus-pane' | 'switch';

export function paneChord(layout: SessionLayout, kind: PaneKind, split: boolean, region: FocusRegion): PaneChord {
  if (!layout.shellShown) return 'show';
  if (layout.kind !== kind) return 'switch';
  return effectiveRegion(layout, split, region) === 'harness' ? 'focus-pane' : 'hide';
}

// Cmd+W in a session view (079 R11, R12): with the pane shown and the region `pane` it hides the pane; otherwise it
// leaves the session view.
export type BackAction = 'hide-pane' | 'leave';

export function backAction(layout: SessionLayout, split: boolean, region: FocusRegion): BackAction {
  return layout.shellShown && effectiveRegion(layout, split, region) === 'pane' ? 'hide-pane' : 'leave';
}
