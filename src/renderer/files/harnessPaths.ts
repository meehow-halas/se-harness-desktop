import { insertText } from './filesModel';

// The text a session's harness gets for these files (105). The main process builds it, since it knows where the harness
// works; when that fails the plain absolute paths are inserted, so the action never does nothing.
export async function harnessPathText(sessionId: string, absolutePaths: readonly string[]): Promise<string> {
  try {
    return await window.seh.sessions.insertedPathText(sessionId, [...absolutePaths]);
  } catch (err) {
    console.warn('Could not build the file references:', err);
    return insertText(absolutePaths);
  }
}

// Whether a drop asks for the plain absolute path (105): Option on macOS, Ctrl elsewhere, held at the drop itself.
export function wantsPlainPath(e: { altKey: boolean; ctrlKey: boolean }, isMac: boolean): boolean {
  return isMac ? e.altKey : e.ctrlKey;
}
