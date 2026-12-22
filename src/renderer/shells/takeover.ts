import { widthBounds, type SessionLayout } from './sessionLayout';

// A session created from an open session view takes over that view's side pane layout (091).
// `bodyPx` is the source view's body width: the new view has the same one.
export function takenOverLayout(source: SessionLayout, bodyPx: number): SessionLayout {
  if (!source.shellShown) return { ...source };
  // Too narrow for Split: the pane would cover the harness, so it starts hidden.
  if (widthBounds(bodyPx) === null) return { ...source, shellShown: false };
  // A full-view pane becomes Split, as the new session's own mode, so the harness is visible.
  return source.mode === 'replace' ? { ...source, mode: 'split', modeOwn: true } : { ...source };
}

// Two sessions work in the same directory only when both directories are known and equal.
export function sameDirectory(a: string | null | undefined, b: string | null | undefined): boolean {
  return typeof a === 'string' && a !== '' && a === b;
}
