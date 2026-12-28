---
id: 119-canvas-shows-session-tiles-newest-first
title: Canvas shows session tiles newest first
status: todo
type: feature
depends: []
relates: [004-projects-and-workspaces, 018-keyboard-shortcuts, 030-cycle-sessions-within-the-current-workspace, 042-bug-sidebar-session-order-newest-first, 047-feature-new-session-row-layout, 049-feature-session-archive-navigation]
tracker:
ui: true
---

# Canvas shows session tiles newest first

## Abstract

The sidebar lists the sessions of a workspace newest first (042), but the workspace frame on the canvas still shows its tiles oldest first, so the newest session is first in one place and last in the other. The canvas takes the sidebar's order, so users who run many parallel sessions find the newest one first in both.

## Requirements

1. Tiles in every workspace frame are ordered by creation time, newest first. The newest is in the top-left cell and the rest flow row by row, left to right. This replaces "session creation order" of 004.
2. The canvas and the sidebar always show the same order for a workspace, also for equal or unreadable creation times.
3. A new session (started by the user or by an agent) takes the first cell and the other tiles move one cell on. A restored session returns to its place by creation time.
4. Activity, status, rename and resume do not change the order.
5. Frame position, size, automatic widening (047), collapse and resize do not change: they depend on the tile count only.
6. Next / previous session follow the tile order within the workspace and wrap, as in 030. With no session open, next takes the first tile and previous the last. "Next session needing input" goes through workspaces in the current order and through sessions in tile order.
7. After archiving a session, the neighbour that opens (049: previous, else next) and the tile that gets focus (014: next, else previous) are chosen in the tile order.
8. Unchanged: the store order, the order of workspaces and projects, palette results and their order, project details and archive lists.

## Acceptance criteria

1. A frame with sessions created A, B, C (in that order) shows C, B, A, in the DOM and on screen; Tab and screen readers meet them in that order.
2. For the same workspace the sidebar rows and canvas tiles have the same order, also with two equal creation times and one unreadable one.
3. Starting a session puts its tile first without a reload; the frame gets the same geometry as before this change for the same tile count.
4. A status change, a rename and a resume leave the order unchanged.
5. With C, B, A shown and B open, next opens A and previous opens C; next from A wraps to C. From the canvas, next opens C and previous opens A.
6. With several sessions waiting in one workspace, "Next session needing input" visits them in tile order.
7. With C, B, A shown, archiving the open B opens C; archiving the open C opens B. Archiving B from the canvas focuses A.
8. Palette rows and project details keep their current order.
9. When a new tile is inserted, a focused tile keeps focus.
10. Tests fail if the canvas, next / previous, needs-input or archive order returns to oldest first.
11. UX: at one, two and three tile columns, tiles read newest to oldest left to right, then top to bottom, and Tab follows the same path.
12. UX: when a session started by an agent appears while the canvas is shown, pan, zoom and the focused element stay as they were.
13. UX: returning to the canvas focuses that session's tile. A fully visible tile leaves pan and zoom as before opening. A tile not fully visible, of a session opened from outside the canvas or moved while it was open, is fully visible after return, at the same zoom.
14. UX: the change adds no control, label, animation or announcement, and the tile looks as before.
15. UX: for a session opened from its own tile whose tile did not move and is only partly visible, return leaves the view exactly where it was; focusing the tile does not shift it.

## Architectural decisions

- One shared ordering rule for sidebar and canvas (the existing `sessionsNewestFirst`), so the two cannot drift apart.
- Ordering stays in the renderer. The store query is not changed, because other consumers rely on its order.
- The key is `createdAt`, not activity: it matches "newest" and tiles do not jump while sessions run.
- Supersedes the tile order in 004 and the 042 statements that the canvas and the next/previous shortcut keep their order (user decision Q1).
- For the Reviewer: no config key, stored data or public contract changes; visible tile order and shortcut direction change.

## UX/UI decisions

- Layout: the tile grid and tile look stay; tiles are in newest-first order in the DOM, filling rows left to right, then top to bottom. No CSS reordering, so screen, Tab and screen reader order stay the same.
- Change on screen: a new tile takes the first cell and the others move at once, with no animation or "new" marker. A pointer about to click may land on the neighbouring tile; accepted.
- View and focus: a tile appearing or moving never pans or zooms the canvas and never moves focus. A focused tile keeps focus even if it moves out of view.
- Return to canvas: the same session's tile gets focus at its current place. Opened from outside the canvas (sidebar, palette, needs input, shortcuts): the view pans only when the tile is not fully visible (035 req. 8, `docs/archive/features/035-session-rows-under-collapsible-workspaces-in-the-sidebar.feature.md:28`). Opened from its own tile: the view stays, unless the tile moved while the session view was open and is no longer fully visible; then it pans the same way. Focusing the tile never scrolls the canvas by itself.
- Copy and controls: no sort control, order label, new text or new announcement; the order matches the sidebar, which has none.
- States: loading, empty, error and collapsed frames do not change; an expanded frame shows the current order.
