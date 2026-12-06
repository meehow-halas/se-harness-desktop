// The first visible output of a session (025): what ends the starting text. No DOM and no IPC.

// Escape sequences (CSI, OSC and two-byte forms) that print nothing (025).
const ESCAPE_SEQUENCE = /\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[ -/]*[0-~]/g;

// True when output carries a character the user can see (025): control sequences, spaces and the blank redraw of an
// attach do not count. Used to end the "Starting <harness>" text.
export function hasVisibleText(data: string): boolean {
  return /[^\x00-\x20\x7f]/.test(data.replace(ESCAPE_SEQUENCE, ''));
}
