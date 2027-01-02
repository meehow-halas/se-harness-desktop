import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';

// Where focus goes, in this order, when the focused element of a pane went away (137): the list's tab stop, the search
// field, Refresh, the selected side-pane tab.
const LIST_STOPS = [
  '[role="treeitem"][tabindex="0"]',
  '.changes-item__toggle:not([tabindex="-1"])',
  '.record__main',
];
// What refreshed contents can take away: the rows, their controls and the button of an empty state. A control of an
// error or a toolbar goes by the user's own doing and is left to whoever handles it.
const CONTENTS = '[role="tree"], .changes-list, .worktrees-list, .changes-panel__state:not([role="alert"])';
const AFTER_LIST = ['input[type="search"], input[role="searchbox"], .list-toolbar input', 'button[aria-label^="Refresh"]'];

// A change the app makes to the pane never leaves focus on the document body.
export function useKeptFocus(pane: RefObject<HTMLElement | null>): void {
  const held = useRef<HTMLElement | null>(null);
  useEffect(() => {
    // The element of this pane that has focus; none once focus or the pointer goes elsewhere.
    const onFocus = (event: FocusEvent): void => {
      const target = event.target as HTMLElement;
      held.current = pane.current?.contains(target) === true && target.closest(CONTENTS) !== null ? target : null;
    };
    const onPointer = (): void => {
      held.current = null;
    };
    document.addEventListener('focusin', onFocus);
    document.addEventListener('pointerdown', onPointer, true);
    return () => {
      document.removeEventListener('focusin', onFocus);
      document.removeEventListener('pointerdown', onPointer, true);
    };
  }, [pane]);
  // After every render: the element may be gone, or moved by a reordered list.
  useLayoutEffect(() => {
    const last = held.current;
    const root = pane.current;
    if (last === null || root === null || (document.activeElement !== null && document.activeElement !== document.body)) return;
    if (last.isConnected) {
      last.focus();
      return;
    }
    held.current = null;
    for (const selector of [...LIST_STOPS, ...AFTER_LIST]) {
      const next = root.querySelector<HTMLElement>(selector);
      if (next !== null) {
        next.focus();
        return;
      }
    }
    root.closest('.side-pane')?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus();
  });
}
