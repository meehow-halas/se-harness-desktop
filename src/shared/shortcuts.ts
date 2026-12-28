// The app-wide shortcut map (018). One table drives key handling, the shortcut list, hints and the macOS menu.
// Matching uses `event.code` so Shift chords work on non-US layouts. Terminal copy / paste stay in
// renderer/terminal/chords.ts (006); they are listed here for display only.

export type ShortcutPlatform = 'mac' | 'linux';

export type ShortcutAction =
  | 'shortcutList'
  | 'palette'
  | 'newSession'
  | 'backToCanvas'
  | 'archiveSession'
  | 'nextSession'
  | 'previousSession'
  | 'nextNeedsInput'
  | 'settings'
  | 'search'
  | 'focusBar'
  | 'addReviewNote'
  | 'toggleShell'
  | 'files'
  | 'changes'
  | 'worktrees'
  | 'artifacts'
  | 'tasks'
  | 'switchFocus'
  // 060: a palette action without a chord: shows the review notes footer.
  | 'showReviewNotes'
  | 'toggleSidePaneMode'
  | 'zoomIn'
  | 'zoomOut'
  | 'zoomReset';

type ShiftRule = 'no' | 'yes';
type Modifier = 'meta' | 'ctrl';

export interface ShortcutBinding {
  action: ShortcutAction;
  code: string;
  mod: Record<ShortcutPlatform, Modifier>;
  shift: Record<ShortcutPlatform, ShiftRule>;
  // Only on these platforms when set (031: Files is Cmd+Shift+F on macOS, Ctrl+Shift+E on Linux).
  platforms?: readonly ShortcutPlatform[];
}

const CMD_OR_CTRL_SHIFT = { mac: 'yes', linux: 'yes' } as const;

// Ctrl on macOS is a different modifier from Cmd: Ctrl+Tab is the same chord on both platforms.
export const SHORTCUT_BINDINGS: readonly ShortcutBinding[] = [
  { action: 'shortcutList', code: 'Slash', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'yes' } },
  { action: 'newSession', code: 'KeyN', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'yes' } },
  { action: 'backToCanvas', code: 'KeyW', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'no' } },
  // 048: Cmd+Shift+W on macOS, Ctrl+Shift+W on Linux. Archives the open session (confirmation dialog).
  { action: 'archiveSession', code: 'KeyW', mod: { mac: 'meta', linux: 'ctrl' }, shift: CMD_OR_CTRL_SHIFT },
  { action: 'nextSession', code: 'Tab', mod: { mac: 'ctrl', linux: 'ctrl' }, shift: { mac: 'no', linux: 'no' } },
  { action: 'previousSession', code: 'Tab', mod: { mac: 'ctrl', linux: 'ctrl' }, shift: { mac: 'yes', linux: 'yes' } },
  { action: 'nextSession', code: 'BracketRight', mod: { mac: 'meta', linux: 'ctrl' }, shift: CMD_OR_CTRL_SHIFT },
  { action: 'previousSession', code: 'BracketLeft', mod: { mac: 'meta', linux: 'ctrl' }, shift: CMD_OR_CTRL_SHIFT },
  { action: 'palette', code: 'KeyK', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'yes' } },
  { action: 'nextNeedsInput', code: 'KeyJ', mod: { mac: 'meta', linux: 'ctrl' }, shift: CMD_OR_CTRL_SHIFT },
  { action: 'settings', code: 'Comma', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'no' } },
  { action: 'search', code: 'KeyF', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'yes' } },
  { action: 'focusBar', code: 'KeyB', mod: { mac: 'meta', linux: 'ctrl' }, shift: CMD_OR_CTRL_SHIFT },
  // 058: Cmd+L on macOS, Ctrl+Shift+L on Linux. Handled only with focus in the Changes pane or its note field (D18).
  { action: 'addReviewNote', code: 'KeyL', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'yes' } },
  // 032: Cmd+J on macOS only (Claude Code's Ctrl+J stays a line feed). Placed first so it is the shown chord.
  { action: 'toggleShell', code: 'KeyJ', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'no' }, platforms: ['mac'] },
  // 098: Cmd+T on macOS only, as in iTerm (Linux Ctrl+T belongs to the harness and the shell). Before Cmd+Shift+T for the list order.
  { action: 'toggleShell', code: 'KeyT', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'no' }, platforms: ['mac'] },
  { action: 'toggleShell', code: 'KeyT', mod: { mac: 'meta', linux: 'ctrl' }, shift: CMD_OR_CTRL_SHIFT },
  { action: 'files', code: 'KeyF', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'yes', linux: 'no' }, platforms: ['mac'] },
  { action: 'files', code: 'KeyE', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'yes', linux: 'yes' }, platforms: ['linux'] },
  // 057: Cmd+Shift+D on macOS, Ctrl+Shift+D on Linux (matches Claude Code's diff view). The side pane's Changes kind.
  { action: 'changes', code: 'KeyD', mod: { mac: 'meta', linux: 'ctrl' }, shift: CMD_OR_CTRL_SHIFT },
  // 057: Cmd+Shift+G on macOS, Ctrl+Shift+G on Linux. The side pane's Worktrees kind (051).
  { action: 'worktrees', code: 'KeyG', mod: { mac: 'meta', linux: 'ctrl' }, shift: CMD_OR_CTRL_SHIFT },
  // 075: Cmd+Shift+A on macOS, Ctrl+Shift+A on Linux. The side pane's Artifacts kind.
  { action: 'artifacts', code: 'KeyA', mod: { mac: 'meta', linux: 'ctrl' }, shift: CMD_OR_CTRL_SHIFT },
  // 099: Cmd+Shift+X on macOS, Ctrl+Shift+X on Linux. The side pane's Tasks kind (seh projects).
  { action: 'tasks', code: 'KeyX', mod: { mac: 'meta', linux: 'ctrl' }, shift: CMD_OR_CTRL_SHIFT },
  // 033: Cmd+` on macOS, Ctrl+` on Linux. Moves focus between the harness and the side pane.
  { action: 'switchFocus', code: 'Backquote', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'no' } },
  // 038 R7: Cmd+D on macOS (Ctrl+D is EOF for the harness). Full view ⇄ split view.
  { action: 'toggleSidePaneMode', code: 'KeyD', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'no' }, platforms: ['mac'] },
  // 057: Ctrl+Shift+S on Linux (Ctrl+Shift+D is Changes there).
  { action: 'toggleSidePaneMode', code: 'KeyS', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'yes' }, platforms: ['linux'] },
  { action: 'zoomIn', code: 'Equal', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'no' } },
  { action: 'zoomOut', code: 'Minus', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'no' } },
  { action: 'zoomReset', code: 'Digit0', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'no' } },
];

const ALL_BINDINGS: readonly ShortcutBinding[] = SHORTCUT_BINDINGS;

export interface ShortcutMatch {
  action: ShortcutAction;
}

export interface ShortcutKeyLike {
  code: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

function modifierMatches(e: ShortcutKeyLike, mod: Modifier): boolean {
  if (e.altKey) return false;
  return mod === 'meta' ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
}

function appliesTo(b: ShortcutBinding, platform: ShortcutPlatform): boolean {
  return b.platforms === undefined || b.platforms.includes(platform);
}

function shiftMatches(e: ShortcutKeyLike, rule: ShiftRule): boolean {
  return rule === 'yes' ? e.shiftKey : !e.shiftKey;
}

// The app's shortcut for this key press on this platform, or null. A press that matches nothing goes to the harness.
export function matchShortcut(e: ShortcutKeyLike, platform: ShortcutPlatform): ShortcutMatch | null {
  for (const b of ALL_BINDINGS) {
    if (e.code !== b.code || !appliesTo(b, platform)) continue;
    if (!modifierMatches(e, b.mod[platform]) || !shiftMatches(e, b.shift[platform])) continue;
    return { action: b.action };
  }
  return null;
}

// Human chord text for a binding on a platform: macOS symbols in the order ⌃ ⌥ ⇧ ⌘, Linux words.
const KEY_LABELS: Record<string, string> = {
  Slash: '/',
  Comma: ',',
  Equal: '=',
  Minus: '-',
  BracketLeft: '[',
  BracketRight: ']',
  Tab: 'Tab',
  Backquote: '`',
};

function keyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return KEY_LABELS[code] ?? code;
}

function chordOf(b: ShortcutBinding, platform: ShortcutPlatform): string {
  // "Either" bindings show the first chord only (the one without Shift on macOS).
  const shift = b.shift[platform] === 'yes';
  const key = keyLabel(b.code);
  if (platform === 'mac') {
    const ctrl = b.mod.mac === 'ctrl' ? '⌃' : '';
    return `${ctrl}${shift ? '⇧' : ''}${b.mod.mac === 'meta' ? '⌘' : ''}${key}`;
  }
  return ['Ctrl', shift ? 'Shift' : null, key].filter((part): part is string => part !== null).join('+');
}

// All chords that do an action on a platform, in table order. Used by the shortcut list and menus.
export function chordsFor(action: ShortcutAction, platform: ShortcutPlatform): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const b of ALL_BINDINGS) {
    if (b.action !== action || !appliesTo(b, platform)) continue;
    const text = chordOf(b, platform);
    if (!seen.has(text)) {
      seen.add(text);
      out.push(text);
    }
  }
  return out;
}

// The chord shown next to an action: the first one only. Undefined when the action has none.
export function primaryChord(action: ShortcutAction, platform: ShortcutPlatform): string | undefined {
  return chordsFor(action, platform)[0];
}

export function platformOf(isMac: boolean): ShortcutPlatform {
  return isMac ? 'mac' : 'linux';
}

export interface ShortcutRow {
  label: string;
  chords: string[];
  note?: string;
}

export interface ShortcutGroup {
  title: string;
  rows: ShortcutRow[];
}

// The shortcut list (018 UX): four groups, the current platform's notation only.
export function shortcutGroups(platform: ShortcutPlatform): ShortcutGroup[] {
  const row = (label: string, chords: string[]): ShortcutRow => ({ label, chords });
  const copy = platform === 'mac' ? 'Cmd+C' : 'Ctrl+Shift+C';
  const paste = platform === 'mac' ? 'Cmd+V' : 'Ctrl+Shift+V';
  return [
    {
      title: 'General',
      rows: [
        row('Command palette', chordsFor('palette', platform)),
        row('Keyboard shortcuts', chordsFor('shortcutList', platform)),
        row('Settings', chordsFor('settings', platform)),
        row('Find: session history, the list of a side-pane tab, or the text of a document or open diff', chordsFor('search', platform)),
        row('Close dialog or menu', ['Esc']),
      ],
    },
    {
      title: 'Sessions',
      rows: [
        row('New session', chordsFor('newSession', platform)),
        row('Back to canvas', chordsFor('backToCanvas', platform)),
        row('Archive session', chordsFor('archiveSession', platform)),
        row('Hide side pane (when it has focus)', chordsFor('backToCanvas', platform)),
        row('Next session', chordsFor('nextSession', platform)),
        row('Previous session', chordsFor('previousSession', platform)),
        row('Next session needing input', chordsFor('nextNeedsInput', platform)),
      ],
    },
    {
      // 060: the review notes keys, as the footer, the note editor and the note composer take them.
      title: 'Review notes',
      rows: [
        row('Add review note (Changes, Files or Artifacts)', chordsFor('addReviewNote', platform)),
        row('Show or hide the notes list', ['Click the chevron on the footer']),
        row('Move between notes in the list', ['↑ or ↓']),
        row('Select several notes in the list', [platform === 'mac' ? 'Cmd+click' : 'Ctrl+click', 'Shift+click']),
        row('Edit a note in the list', ['Enter or double-click', 'Edit icon']),
        row('Delete the selected notes in the list', ['Delete or Backspace']),
        row('Back from the list to the marker in the file', ['Esc']),
        row('Save the note being edited', ['Enter', platform === 'mac' ? 'Cmd+Enter' : 'Ctrl+Enter']),
        row('New line while editing or writing a note', ['Shift+Enter']),
        row('Cancel an edit or a new note', ['Esc']),
        row('Add a note (new note field)', ['Enter']),
        row('Add a note and insert the list (new note field)', [platform === 'mac' ? 'Cmd+Enter' : 'Ctrl+Enter']),
      ],
    },
    {
      title: 'Terminal',
      rows: [
        row('Focus session bar', chordsFor('focusBar', platform)),
        row('Switch between session and shell', chordsFor('toggleShell', platform)),
        row('Switch between session and files', chordsFor('files', platform)),
        row('Switch between session and changes', chordsFor('changes', platform)),
        row('Switch between session and worktrees', chordsFor('worktrees', platform)),
        row('Switch between session and artifacts', chordsFor('artifacts', platform)),
        row('Switch between session and tasks', chordsFor('tasks', platform)),
        row('Switch focus between session and side pane', chordsFor('switchFocus', platform)),
        row('Toggle side-pane mode', chordsFor('toggleSidePaneMode', platform)),
        row('Copy', [copy]),
        row('Paste', [paste]),
      ],
    },
    {
      title: 'Canvas',
      rows: [
        row('Zoom in', chordsFor('zoomIn', platform)),
        row('Zoom out', chordsFor('zoomOut', platform)),
        row('Reset zoom to 100%', chordsFor('zoomReset', platform)),
      ],
    },
  ];
}

// Electron accelerator text for the macOS menu (018): the first chord of the action. Undefined where the action has no
// chord on this platform.
export function electronAccelerator(action: ShortcutAction, platform: ShortcutPlatform): string | undefined {
  // Linux has no menu bar, so its chords are matched by the window only.
  if (platform !== 'mac') return undefined;
  const candidates = ALL_BINDINGS.filter((b) => b.action === action && appliesTo(b, platform));
  const b = candidates[0];
  if (!b) return undefined;
  const shift = b.shift[platform] === 'yes' ? 'Shift+' : '';
  const mod = b.mod[platform] === 'meta' ? 'Cmd' : 'Ctrl';
  return `${shift}${mod}+${keyLabel(b.code)}`;
}

// Menu commands sent from the main process to the window: a ShortcutAction name.
export function menuCommandFor(action: ShortcutAction): string {
  return action;
}

export function parseMenuCommand(command: string): { action: ShortcutAction } | null {
  const known: readonly ShortcutAction[] = [
    'shortcutList', 'palette', 'newSession', 'backToCanvas', 'archiveSession', 'nextSession', 'previousSession',
    'nextNeedsInput', 'settings', 'search', 'focusBar', 'toggleShell', 'files', 'changes', 'worktrees', 'artifacts', 'tasks', 'switchFocus', 'toggleSidePaneMode', 'zoomIn', 'zoomOut', 'zoomReset',
  ];
  const action = known.find((k) => k === command);
  return action === undefined ? null : { action };
}

// What the window tells main so the macOS menu can disable items that do nothing now (018).
export interface MenuStateDto {
  // An open session view (not the canvas).
  sessionOpen: boolean;
  // The canvas is shown (zoom and fit act only here).
  canvas: boolean;
  // A current workspace exists (New session acts only here).
  hasWorkspace: boolean;
  // A workspace or project shell / Files pane fills the body (back, Terminal and Files act on it). Absent: false.
  paneOpen?: boolean;
  // The canvas has a Terminal / Files chord target: a selected workspace or project (079 R10f). Absent: false.
  canvasShell?: boolean;
}

export function menuItemEnabled(action: ShortcutAction, state: MenuStateDto): boolean {
  switch (action) {
    case 'newSession':
      return state.hasWorkspace;
    case 'nextSession':
    case 'previousSession':
      return state.sessionOpen || state.hasWorkspace;
    case 'archiveSession':
      return state.sessionOpen;
    case 'backToCanvas':
      return state.sessionOpen || state.paneOpen === true;
    case 'toggleShell':
    case 'files':
    case 'artifacts':
    case 'tasks':
      return state.sessionOpen || state.paneOpen === true || state.canvasShell === true;
    case 'changes':
    case 'worktrees':
      return state.sessionOpen;
    case 'search':
      return state.sessionOpen || state.paneOpen === true;
    case 'focusBar':
    case 'switchFocus':
    case 'toggleSidePaneMode':
      return state.sessionOpen;
    case 'zoomIn':
    case 'zoomOut':
    case 'zoomReset':
      return state.canvas;
    default:
      return true;
  }
}

export function isMenuStateDto(value: unknown): value is MenuStateDto {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.sessionOpen === 'boolean' &&
    typeof v.canvas === 'boolean' &&
    typeof v.hasWorkspace === 'boolean' &&
    (v.paneOpen === undefined || typeof v.paneOpen === 'boolean') &&
    (v.canvasShell === undefined || typeof v.canvasShell === 'boolean')
  );
}

// Fit all is the canvas's: the palette asks for it with this window event (018).
export const FIT_ALL_EVENT = 'seh:fit-all';
