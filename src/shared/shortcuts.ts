// The app-wide shortcut map (018). One table drives key handling, the shortcut list, hints and the macOS menu.
// Matching uses `event.code` so Shift chords work on non-US layouts. Terminal copy / paste stay in
// renderer/terminal/chords.ts (006); they are listed here for display only.

export type ShortcutPlatform = 'mac' | 'linux';

export type ShortcutAction =
  | 'shortcutList'
  | 'palette'
  | 'newSession'
  | 'backToCanvas'
  | 'nextSession'
  | 'previousSession'
  | 'jumpSession'
  | 'nextNeedsInput'
  | 'settings'
  | 'search'
  | 'focusBar'
  | 'zoomIn'
  | 'zoomOut'
  | 'zoomReset';

// 'either': Shift may or may not be held (Cmd+W and Cmd+Shift+W).
type ShiftRule = 'no' | 'yes' | 'either';
type Modifier = 'meta' | 'ctrl';

export interface ShortcutBinding {
  action: ShortcutAction;
  code: string;
  mod: Record<ShortcutPlatform, Modifier>;
  shift: Record<ShortcutPlatform, ShiftRule>;
}

const CMD_OR_CTRL_SHIFT = { mac: 'yes', linux: 'yes' } as const;

// Ctrl on macOS is a different modifier from Cmd: Ctrl+Tab is the same chord on both platforms.
export const SHORTCUT_BINDINGS: readonly ShortcutBinding[] = [
  { action: 'shortcutList', code: 'Slash', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'yes' } },
  { action: 'newSession', code: 'KeyN', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'yes' } },
  { action: 'backToCanvas', code: 'KeyW', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'either', linux: 'yes' } },
  { action: 'nextSession', code: 'Tab', mod: { mac: 'ctrl', linux: 'ctrl' }, shift: { mac: 'no', linux: 'no' } },
  { action: 'previousSession', code: 'Tab', mod: { mac: 'ctrl', linux: 'ctrl' }, shift: { mac: 'yes', linux: 'yes' } },
  { action: 'nextSession', code: 'BracketRight', mod: { mac: 'meta', linux: 'ctrl' }, shift: CMD_OR_CTRL_SHIFT },
  { action: 'previousSession', code: 'BracketLeft', mod: { mac: 'meta', linux: 'ctrl' }, shift: CMD_OR_CTRL_SHIFT },
  { action: 'palette', code: 'KeyK', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'yes' } },
  { action: 'nextNeedsInput', code: 'KeyJ', mod: { mac: 'meta', linux: 'ctrl' }, shift: CMD_OR_CTRL_SHIFT },
  { action: 'settings', code: 'Comma', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'no' } },
  { action: 'search', code: 'KeyF', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'either', linux: 'yes' } },
  { action: 'focusBar', code: 'KeyB', mod: { mac: 'meta', linux: 'ctrl' }, shift: CMD_OR_CTRL_SHIFT },
  { action: 'zoomIn', code: 'Equal', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'no' } },
  { action: 'zoomOut', code: 'Minus', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'no' } },
  { action: 'zoomReset', code: 'Digit0', mod: { mac: 'meta', linux: 'ctrl' }, shift: { mac: 'no', linux: 'no' } },
];

// Digit1..Digit9 jump to the n-th session of the current workspace.
const JUMP_BINDINGS: readonly ShortcutBinding[] = Array.from({ length: 9 }, (_, i) => ({
  action: 'jumpSession' as const,
  code: `Digit${i + 1}`,
  mod: { mac: 'meta', linux: 'ctrl' },
  shift: { mac: 'no', linux: 'yes' },
}));

const ALL_BINDINGS: readonly ShortcutBinding[] = [...SHORTCUT_BINDINGS, ...JUMP_BINDINGS];

export interface ShortcutMatch {
  action: ShortcutAction;
  // 1..9 for jumpSession, otherwise undefined.
  index?: number;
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

function shiftMatches(e: ShortcutKeyLike, rule: ShiftRule): boolean {
  if (rule === 'either') return true;
  return rule === 'yes' ? e.shiftKey : !e.shiftKey;
}

// The app's shortcut for this key press on this platform, or null. A press that matches nothing goes to the harness.
export function matchShortcut(e: ShortcutKeyLike, platform: ShortcutPlatform): ShortcutMatch | null {
  for (const b of ALL_BINDINGS) {
    if (e.code !== b.code) continue;
    if (!modifierMatches(e, b.mod[platform]) || !shiftMatches(e, b.shift[platform])) continue;
    if (b.action === 'jumpSession') return { action: 'jumpSession', index: Number(b.code.slice(-1)) };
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
    if (b.action !== action) continue;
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

// The jump chord of one tile number, shown on numbered tiles (018): ⌘3 on macOS, Ctrl+Shift+3 on Linux.
export function jumpChordFor(n: number, platform: ShortcutPlatform): string {
  return platform === 'mac' ? `⌘${n}` : `Ctrl+Shift+${n}`;
}

export function jumpChordText(platform: ShortcutPlatform): string {
  return platform === 'mac' ? '⌘1..9' : 'Ctrl+Shift+1..9';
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
        row('Close dialog or menu', ['Esc']),
      ],
    },
    {
      title: 'Sessions',
      rows: [
        row('New session', chordsFor('newSession', platform)),
        row('Back to canvas', chordsFor('backToCanvas', platform)),
        row('Next session', chordsFor('nextSession', platform)),
        row('Previous session', chordsFor('previousSession', platform)),
        row('Jump to session 1–9', [jumpChordText(platform)]),
        row('Next session needing input', chordsFor('nextNeedsInput', platform)),
      ],
    },
    {
      title: 'Terminal',
      rows: [
        row('Search in terminal', chordsFor('search', platform)),
        row('Focus session bar', chordsFor('focusBar', platform)),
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

// Electron accelerator text for the macOS menu (018): the first chord of the action, or of digit `index` for jump.
// Undefined where the action has no chord on this platform.
export function electronAccelerator(action: ShortcutAction, platform: ShortcutPlatform, index?: number): string | undefined {
  // Linux has no menu bar, so its chords are matched by the window only.
  if (platform !== 'mac') return undefined;
  const candidates = action === 'jumpSession' ? JUMP_BINDINGS.filter((b) => b.code === `Digit${index ?? 1}`) : ALL_BINDINGS.filter((b) => b.action === action);
  const b = candidates.find((c) => c.shift[platform] !== 'either') ?? candidates[0];
  if (!b) return undefined;
  const shift = b.shift[platform] === 'yes' ? 'Shift+' : '';
  const mod = b.mod[platform] === 'meta' ? 'Cmd' : 'Ctrl';
  return `${shift}${mod}+${keyLabel(b.code)}`;
}

// Menu commands sent from the main process to the window: a ShortcutAction, or jumpSession with its digit.
export function menuCommandFor(action: ShortcutAction, index?: number): string {
  return action === 'jumpSession' ? `jumpSession:${index ?? 1}` : action;
}

export function parseMenuCommand(command: string): { action: ShortcutAction; index?: number } | null {
  const [name, digit] = command.split(':');
  const known: readonly ShortcutAction[] = [
    'shortcutList', 'palette', 'newSession', 'backToCanvas', 'nextSession', 'previousSession', 'jumpSession',
    'nextNeedsInput', 'settings', 'search', 'focusBar', 'zoomIn', 'zoomOut', 'zoomReset',
  ];
  const action = known.find((k) => k === name);
  if (!action) return null;
  if (action !== 'jumpSession') return { action };
  const index = Number(digit);
  return Number.isInteger(index) && index >= 1 && index <= 9 ? { action, index } : null;
}

// What the window tells main so the macOS menu can disable items that do nothing now (018).
export interface MenuStateDto {
  // An open session view (not the canvas).
  sessionOpen: boolean;
  // The canvas is shown (zoom and fit act only here).
  canvas: boolean;
  // A current workspace exists (New session and jump act only here).
  hasWorkspace: boolean;
}

export function menuItemEnabled(action: ShortcutAction, state: MenuStateDto): boolean {
  switch (action) {
    case 'newSession':
    case 'jumpSession':
      return state.hasWorkspace;
    case 'nextSession':
    case 'previousSession':
      return state.sessionOpen || state.hasWorkspace;
    case 'backToCanvas':
    case 'search':
    case 'focusBar':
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
  return typeof v.sessionOpen === 'boolean' && typeof v.canvas === 'boolean' && typeof v.hasWorkspace === 'boolean';
}

// Fit all is the canvas's: the palette asks for it with this window event (018).
export const FIT_ALL_EVENT = 'seh:fit-all';
