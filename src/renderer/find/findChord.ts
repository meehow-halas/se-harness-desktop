import { FIND_EVENT } from './FindBar';

// What the find chord does with the focus in a side or full-body pane (120): the find field of the document or the diffs
// that have the focus, else the search field above the list. A tab without a search field (Terminal, Worktrees): nothing.
export function findInPane(pane: HTMLElement, active: Element | null): void {
  if (active !== null && pane.contains(active)) {
    const inDocument = active.closest('.files-split__preview')?.querySelector('[data-find-text]') != null;
    if (inDocument || active.closest('.find-bar, .changes-diff') !== null) {
      active.dispatchEvent(new CustomEvent(FIND_EVENT, { bubbles: true }));
      return;
    }
  }
  const search = pane.querySelector<HTMLInputElement>('[data-list-search] input');
  search?.focus();
  search?.select();
}
