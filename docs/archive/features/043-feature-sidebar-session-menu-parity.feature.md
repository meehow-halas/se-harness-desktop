---
id: 043-feature-sidebar-session-menu-parity
title: Session menu in the sidebar offers the same actions as the session screen
status: done
type: feature
depends: []
relates: [044-feature-sidebar-session-context-menu]
tracker:
ui: true
---

# Session menu in the sidebar offers the same actions as the session screen

## Abstract

The menu at the top-right of the session screen offers more actions than the sidebar offers for the same session. The user wants a session row in the sidebar to give the same action menu, so a session can be ended, renamed, resumed or archived without opening it first. The menu comes from one shared model, so the two places cannot drift.

## Requirements

- A session row in the sidebar gets the session action menu through a "..." button and through right-click on the row. Both entry points are in scope.
- The menu is built from the shared model in `src/renderer/sessions/sessionMenu.ts` (actions per status, labels, order, danger styling, separators, conditions: End only for a live session, Resume, Send now, Shell disabled without a directory with its reason). No sidebar copy of the list.
- All items the session screen shows for that status are offered. "Open" is excluded: clicking the row opens the session.
- Destructive items (End, Delete/Archive) keep their confirmation dialogs, the same as on the session screen.
- An action chosen on a session that is not open runs against that session, not the open one. Opening it first is not required and the open session does not change. Exception: Resume opens the session (its progress and any failure show in its view).
- Pressing the button or right-clicking does not open the session. Closing the menu returns focus to the row.
- The menu button has an accessible name, `aria-haspopup="menu"` and `aria-expanded`.
- The "Delete session" to "Archive session" rename is a separate change and not a dependency. After that rename both places (session screen and sidebar) show the new label, because both read it from the shared model.

## Acceptance criteria

- For each session status, the sidebar menu lists the same actions, in the same order, as the session screen menu, minus "Open".
- Choosing End, Rename, Resume, Search history, Shell, Send now or Delete on a non-open sidebar session acts on that session only. Resume on a non-open sidebar session also opens that session (exception to the open-session rule above).
- Destructive actions show the confirmation dialog; cancelling changes nothing.
- Right-click and the "..." button open the same menu; Escape or an outside click closes it without effect.
- After the Archive rename, both places show the new label with no per-place change.
- A test fails if the sidebar menu actions diverge from the shared model, or if an action runs against the wrong session.
- UX: the "..." button is hidden until row hover, focus or selection, has the accessible name "Session actions", and its slot keeps the row layout unchanged (name, status, unread dot do not shift).
- UX: a non-open sidebar session's menu has no "Open" item and, for a lost session, no "Search history" (the same list as the session screen menu for that status).
- UX: opening the menu (button, right-click, ContextMenu key, Shift+F10) moves focus into the menu; closing it by Escape, outside click or selection returns focus to the row; the open session and the tree selection do not change.
- UX: the right-click menu opens at the pointer; the "..." menu anchors to the button.
- UX: Shell is disabled for a session without a directory and shows the reason from the shared model as a hint.
- UX: Delete is last, after a separator, in the danger style, and its confirmation dialog names the targeted session.

## Architectural decisions

- Reuse `sessionMenu.ts` (`menuActionsFor`/`openViewActionsFor`, `sessionMenuItems`) so labels and rules live in one place. The sidebar filters out "Open".
- Follow the workspace row's menu pattern (`src/renderer/projects/TreeRow.tsx`, `src/renderer/ui/Menu.tsx`) for the button and right-click.
- Overlap: `044-feature-sidebar-session-context-menu` specifies the same entry points. This task is the parity requirement (all actions, per-session targeting, confirmations). Whichever lands first, the other must reuse the same menu and not add a second one. Recorded as `relates`, not `depends`.

## UX/UI decisions

- Layout: the "..." button sits in the reserved `tree-menu-slot` of the session row, visible on hover, focus and selection, the slot width always reserved. Reason: same as the workspace row, no layout shift.
- Menu content: the open-view set (`openViewActionsFor`: no "Open", no "Search history" for lost) for every sidebar row, rendered with `sessionMenuItems`. Reason: row click already opens; matches the session screen menu.
- Order and styling: from the shared model (Send now first, Delete last after a separator, danger style, Shell disabled with hint). No sidebar overrides.
- Entry points: button, right-click (menu at the pointer), ContextMenu key and Shift+F10 on the focused row, as on the workspace row (`TreeRow.tsx`, `Menu.tsx`, `menuKeys.ts`). None of them opens the session or changes tree selection.
- Focus: focus moves into the menu on open and returns to the row on close.
- Confirmations: End and Delete reuse the existing dialogs; the dialog text names the target session, since it may not be the open one.
- States: the menu reflects the session's live status at open time; if it changes while open, the menu stays as opened and the action is validated by the handler. Keep the existing handler behaviour on failure (existing toast/error path).
- Accessibility: button name "Session actions", `aria-haspopup="menu"`, `aria-expanded`; menu uses the existing `Menu` role semantics and arrow-key navigation. Reuse existing components only; no new tokens.
- UI text: labels come only from the shared model; the new button name goes through `src/renderer/ui/strings.ts` / project strings as the workspace row's does.
- Consistency with 044: same button, name, slot, entry points and keys. Conflict flagged: 044 gives non-open rows the tile set with "Open"; this spec excludes "Open" for all rows. Needs one decision before both land (see report).
