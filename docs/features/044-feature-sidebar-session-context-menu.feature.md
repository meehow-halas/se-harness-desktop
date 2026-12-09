---
id: 044-feature-sidebar-session-context-menu
title: Session context menu in the sidebar (... button and right-click)
status: todo
type: feature
depends: []
relates: []
tracker:
ui: true
---

# Session context menu in the sidebar (... button and right-click)

## Abstract

A session row in the sidebar tree has no menu today; workspace rows have one (a "..." button, right-click, ContextMenu key). The user wants the same session actions available from the sidebar: through a "..." button on the row and through right-click on the row. This saves opening the session first to rename, end or delete it.

## Requirements

- A session row in the sidebar tree gets a "..." button in the reserved menu column (`tree-menu-slot`), shown on hover, focus and selection like the workspace row's button; the column keeps its width when the button is hidden.
- Right-click on a session row opens the same menu at the pointer. The ContextMenu key and Shift+F10 on the focused row open it too, as on the workspace row.
- Both entry points open one and the same menu, built from the shared session menu model (`menuActionsFor` / `openViewActionsFor`, `sessionMenuItems`), so actions, labels, order, danger styling and conditions (End only for live, Resume, Send now, Shell disabled without a directory) match the session tile and the open session view.
- The row of the session that is open in the view uses the open-view action set (no "Open"); other rows use the tile set (with "Open").
- Selecting an action runs the same handler as the tile and the open view; no new behaviour per action.
- Pressing the button or right-clicking does not open the session and does not change the tree selection or focus except for moving focus into the menu; closing the menu returns focus to the row.
- The menu button has an accessible name ("Session actions"), `aria-haspopup="menu"` and `aria-expanded`.

## Acceptance criteria

- Hover a session row in the sidebar: a "..." button appears; pressing it opens the session menu.
- Right-click on a session row opens the same menu; the ContextMenu key and Shift+F10 on a focused row do too.
- The menu actions for a given session status equal those of the tile (or the open view for the open session).
- Choosing an action behaves as it does from the tile; choosing nothing (Escape, outside click) changes nothing and restores focus to the row.
- Row layout is unchanged when the button is hidden: name, status and unread dot do not shift.
- A test fails if a session row stops offering the menu, or if the sidebar menu actions diverge from the shared model.
- UX: the session row's "..." button sits in the `tree-menu-slot`, uses the workspace row's markup and classes (`icon-button compact node-menu`, `Icon name="more"`) and is visible on hover, focus, selection and while its menu is open; when hidden the column keeps its width.
- UX: the button has `aria-label` and `title` "Session actions" (from `src/renderer/projects/strings.ts`), `aria-haspopup="menu"`, `aria-expanded` equal to the menu's open state, and is not a tab stop.
- UX: the ContextMenu key or Shift+F10 on the focused session row opens the menu; Escape closes it and focus returns to the row.
- UX: right-click on a session row opens the menu at the pointer and the native browser menu does not appear; the button opens it anchored to the button.
- UX: the menu on a row other than the open session lists the tile action set (including "Open"); on the open session's row it lists the open-view set without "Open".
- UX: "Shell" is disabled without a project directory and its tooltip shows `STRINGS.shell.noDirectory`; a destructive action asks for the same confirmation as from the tile, no more and no less.
- UX: opening the menu (button, right-click or key) does not open or select the session; closing it without an action returns focus to the row.

## Architectural decisions

- Reuse the shared session menu model rather than a sidebar copy, so the sidebar cannot drift from the tile and the open view. This also covers the parked parity item `docs/backlog/sidebar-session-menu-parity.md` for the sidebar; that item is not closed by this task.
- Follow the workspace row's menu pattern (`src/renderer/projects/TreeRow.tsx`, `src/renderer/ui/Menu.tsx`, `menuKeys.ts`) for the button, right-click and key handling.
- Q1 (see log): menu content equals the tile/open-view menu, not a reduced set.

## UX/UI decisions

- Layout: put a "..." button in the reserved `tree-menu-slot` of the session row, built exactly like the workspace row's button (`icon-button compact node-menu`, `Icon name="more"`) with the same visibility rules (hover, focus, selected, menu open). The slot keeps its width when hidden so name, status and unread dot do not shift. Reason: visual and behavioural parity with the workspace row, no new styling.
- Accessibility: `aria-label` and `title` "Session actions" from `src/renderer/projects/strings.ts` (the project's string table); `aria-haspopup="menu"`; `aria-expanded` bound to the menu state; the button is not a tab stop (the row is the stop). ContextMenu key and Shift+F10 on the focused row open the menu (`isMenuKey`); Escape closes it and returns focus to the row. Reason: keyboard users reach the menu without a tab stop per row, as on the workspace row.
- Menu mechanics: reuse `Menu` / `useMenu` as in `TreeRow.tsx`. The button opens it anchored (`toggleFrom`); right-click and the key open it at the pointer or row (`openAtPoint` / `openAtElement`); the native browser menu is suppressed; the `menu-open` class keeps the button visible while open. Reason: one interaction pattern across the tree.
- Content: built from the shared model in `sessionMenu.ts`. Rows other than the open session use the tile set (with "Open"); the open session's row uses the open-view set (no "Open"). A disabled "Shell" shows `STRINGS.shell.noDirectory` as its tooltip. The destructive confirmation stays as in the tile handler; the sidebar neither adds nor bypasses one. Reason: no drift, no per-surface behaviour.
- Isolation: opening the menu does not activate or select the session; closing it without an action returns focus to the row. Reason: the menu is for acting on a session without navigating to it.
