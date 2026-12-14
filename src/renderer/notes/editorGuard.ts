// One editor or composer at a time (060 D7). The note editor registers a guard; the composer asks it before it opens.
// The guard closes an editor whose text is unchanged and returns true, or keeps an edit with changed text, focuses it,
// and returns false (the composer does not open).
let guard: (() => boolean) | null = null;

export function setEditorGuard(next: (() => boolean) | null): void {
  guard = next;
}

export function mayOpenComposer(): boolean {
  return guard === null ? true : guard();
}
