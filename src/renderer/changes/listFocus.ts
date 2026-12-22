// Choosing Changes (092): focus goes to the first file's chevron. While there is no list it goes to the selected tab, and
// moves on to the file if the first read brings one and focus is still there.
let waiting: HTMLElement | null = null;

// The listeners are module functions, so adding one again to the same element adds nothing.
function unmark(e: Event): void {
  (e.currentTarget as HTMLElement).removeAttribute('data-chosen');
}

// Moving to another control cancels the wait, also when focus comes back. A window blur has no related target.
function cancelWait(e: FocusEvent): void {
  if (e.relatedTarget !== null && waiting === e.currentTarget) waiting = null;
}

function focusRow(row: HTMLElement): void {
  // The arrows act on this row, so it shows the focus ring also after a mouse click on the tab (CSS: data-chosen).
  row.setAttribute('data-chosen', '');
  row.addEventListener('blur', unmark);
  row.addEventListener('pointerdown', unmark);
  row.focus();
}

function firstRow(pane: ParentNode | null): HTMLElement | null {
  return pane?.querySelector<HTMLElement>('.changes-item__toggle') ?? null;
}

export function focusChangesList(): void {
  waiting = null;
  const row = firstRow(document.querySelector('.side-pane'));
  if (row !== null) {
    focusRow(row);
    return;
  }
  const tab = document.querySelector<HTMLElement>('.side-pane [role="tab"][aria-selected="true"]');
  if (tab === null) return;
  tab.focus();
  waiting = tab;
  tab.addEventListener('focusout', cancelWait);
}

export function takeListFocus(): void {
  const tab = waiting;
  waiting = null;
  if (tab === null || document.activeElement !== tab) return;
  const row = firstRow(tab.closest('.side-pane'));
  if (row !== null) focusRow(row);
}
