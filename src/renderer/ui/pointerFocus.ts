// Chromium shows the focus ring of a clicked element as soon as any key goes down, a bare Shift included (Shift+wheel
// scrolls sideways). This marks the root while focus came from the pointer, so styles can leave the ring out until a
// key that is not a modifier says the keyboard is in use.

const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta']);

export function trackPointerFocus(target: EventTarget, root: { dataset: Record<string, string | undefined> }): () => void {
  const onPointer = (): void => {
    root.dataset.pointerFocus = '';
  };
  const onKey = (e: Event): void => {
    if (!MODIFIERS.has((e as KeyboardEvent).key)) delete root.dataset.pointerFocus;
  };
  const capture = { capture: true };
  target.addEventListener('pointerdown', onPointer, capture);
  target.addEventListener('keydown', onKey, capture);
  return () => {
    target.removeEventListener('pointerdown', onPointer, capture);
    target.removeEventListener('keydown', onKey, capture);
    delete root.dataset.pointerFocus;
  };
}
