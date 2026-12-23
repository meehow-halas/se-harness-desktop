// Focus for a side pane's content that may not be there yet (095): the content, else the selected pane tab, moving on to
// the content when it appears only while focus is still on the tab (as Changes does, changes/listFocus.ts).
let observer: MutationObserver | null = null;

export function focusPaneWhenReady(selector: string): void {
  observer?.disconnect();
  observer = null;
  const pane = document.querySelector('.side-pane');
  if (pane === null) return;
  const target = (): HTMLElement | null => pane.querySelector<HTMLElement>(selector);
  const found = target();
  if (found !== null) {
    found.focus();
    return;
  }
  const tab = pane.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
  if (tab === null) return;
  tab.focus();
  const watching = new MutationObserver(() => {
    const next = target();
    const moved = document.activeElement !== tab;
    if (next === null && !moved) return;
    watching.disconnect();
    if (!moved) next?.focus();
  });
  watching.observe(pane, { childList: true, subtree: true, attributes: true, attributeFilter: ['tabindex'] });
  // Moving away cancels the wait, also when focus comes back to the tab.
  tab.addEventListener('focusout', (e) => e.relatedTarget !== null && watching.disconnect(), { once: true });
  observer = watching;
}
