// Keys the app takes before the terminal (006 D9). Everything else goes to the harness. Ctrl+C always reaches the harness.

export type TerminalChord = 'copy' | 'paste' | 'back' | 'focusBar' | 'search';

export interface KeyLike {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
}

// Cmd+C / Cmd+V on macOS (no Shift needed); Cmd+Shift+letter there, Ctrl+Shift+letter elsewhere. Plain Ctrl+letter on
// Windows/Linux is a terminal control code, so it is never a chord, except Ctrl+W (048: back to canvas).
export function chordFor(e: KeyLike, isMac: boolean): TerminalChord | null {
  const key = e.key.toLowerCase();
  if (isMac && e.metaKey && !e.ctrlKey && !e.shiftKey) {
    if (key === 'c') return 'copy';
    if (key === 'v') return 'paste';
    if (key === 'w') return 'back';
    if (key === 'f') return 'search';
  }
  // 048: Linux Ctrl+W is back to canvas (Ctrl+Shift+W archives the session instead, see shortcuts.ts).
  if (!isMac && e.ctrlKey && !e.metaKey && !e.shiftKey && key === 'w') return 'back';
  const modifier = isMac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  if (modifier && e.shiftKey) {
    if (key === 'c') return 'copy';
    if (key === 'v') return 'paste';
    if (key === 'b') return 'focusBar';
    // macOS: Cmd+Shift+F is the Files chord (031), so only Ctrl+Shift+F searches here.
    if (key === 'f' && !isMac) return 'search';
  }
  return null;
}

// Cmd+Enter on macOS and Shift+Enter on any platform send Alt+Enter (ESC CR): omp reads that as a newline, and xterm.js
// sends a plain CR for both, which submits. Returns the bytes to send, or null when the key is not one of these.
export function enterSequenceFor(e: KeyLike, isMac: boolean): string | null {
  if (e.key !== 'Enter' || e.ctrlKey) return null;
  if (isMac && e.metaKey && !e.shiftKey) return '\x1b\r';
  if (!e.metaKey && e.shiftKey) return '\x1b\r';
  return null;
}

export function isMacPlatform(): boolean {
  return typeof navigator !== 'undefined' && navigator.userAgent.includes('Macintosh');
}

// xterm.js forces a local selection (bypassing tmux mouse mode) with Option on macOS, with Shift elsewhere.
export function selectionModifierText(isMac: boolean): string {
  return isMac ? 'Option' : 'Shift';
}

// Copy chord as shown to the user: Cmd+C on macOS, Ctrl+Shift+C elsewhere.
export function copyChordText(isMac: boolean): string {
  return isMac ? 'Cmd+C' : 'Ctrl+Shift+C';
}

export function copyHintText(isMac: boolean): string {
  return `Drag selects in tmux and copies on release. Hold ${selectionModifierText(isMac)} to select in the terminal instead, then copy with ${copyChordText(isMac)}.`;
}
