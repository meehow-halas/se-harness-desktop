---
id: 035-session-rows-under-collapsible-workspaces-in-the-sidebar
title: Session rows under collapsible workspaces in the sidebar
status: todo
type: feature
depends: []
relates: [004-projects-and-workspaces, 006-terminal-view-and-session-actions, 011-status-display-aggregation-and-unread, 018-keyboard-shortcuts, 020-canvas-and-sidebar-ux-fixes, 022-global-search-in-the-command-palette, 030-cycle-sessions-within-the-current-workspace]
tracker:
ui: true
---

# Session rows under collapsible workspaces in the sidebar

## Abstract

The sidebar tree stops at workspaces (004), so reaching a session means finding its tile on the canvas. This task lists each workspace's sessions under it in the tree, makes workspace rows collapsible, and opens a session on click. When the user returns from a session opened outside the canvas, the canvas moves only if that session's tile is not fully in view. It is for engineers who move between many sessions.

## Requirements

1. Session rows. An expanded workspace lists its sessions as child rows: the same sessions, in the same order, as the tiles in its canvas frame (live and ended: exited, killed, lost; archived excluded). The list follows session start, end, rename, delete and archive without a reload, for every expanded project, not only the one shown on the canvas.
2. Session row content: name (truncated, full name in tooltip), 011 status as a labelled icon (never colour only), unread mark. No cost, no count chip, no "..." menu. A workspace with no sessions shows no child rows.
3. Collapsible workspace. A workspace row has a chevron button before its name ("Expand <workspace>" / "Collapse <workspace>", target at least 24x24 px). Only the chevron toggles; a click on the name selects the workspace and centres its frame, as today.
4. Default and auto-expand. A new workspace starts collapsed. Adding its first session expands it once; later sessions do not change its state.
5. Persistence. Each workspace's expanded state survives a project switch, a Settings visit and an app restart. It is independent of the canvas frame collapse (020).
6. Opening. A click on a session row, or Enter on it, opens the session as a tile click does; a lost session opens the 006 D15 view. A session of a project not shown on the canvas switches the canvas to that project first. The open session's row is selected (`aria-selected`).
7. Keyboard. The tree keeps roving focus. Up/Down move across visible project, workspace and session rows. Right expands a collapsed workspace; Left collapses an expanded workspace; on a session row, Left moves focus to its workspace. Enter on a workspace selects and centres it.
8. Return to canvas. For a session opened outside the canvas (sidebar, command palette, needs-input button, 018 / 030 shortcuts), returning to the canvas checks the session's tile at the current zoom. Tile fully inside the viewport: the view does not move. Otherwise the view pans, zoom unchanged, to centre the workspace frame, or the tile when the frame does not fit the viewport. A session opened from its tile does not move the canvas. Focus returns to the tile (006 D15).
9. The command palette no longer centres the frame unconditionally when it opens a session (022); requirement 8 replaces that.

## Acceptance criteria

- Expanding a workspace shows its sessions in tile order with name, labelled status and unread mark; archived sessions are absent. Starting, ending, renaming and archiving a session updates the rows without a reload, also for an expanded project not shown on the canvas.
- A new workspace is collapsed; its first session expands it; after the user collapses it, a second session leaves it collapsed.
- Clicking the chevron toggles the workspace only. Clicking the name selects it and centres the frame, with no toggle.
- Expanded and collapsed workspaces keep their state after a project switch, a Settings visit and an app restart. Collapsing a canvas frame does not change the tree, and the other way round.
- Clicking a session row opens it; a lost session shows the 006 D15 view; a session of another project switches the canvas. The open session's row has `aria-selected="true"`.
- Keyboard only: Up/Down reach session rows, Right/Left expand and collapse a workspace, Left on a session focuses its workspace, Enter on a session opens it.
- Tile fully visible, session opened from the sidebar or palette, back to canvas: pan and zoom equal the values before opening.
- Tile partly or fully outside the viewport: after return the tile is fully visible, the frame is centred (the tile when the frame is larger than the viewport), and zoom is unchanged.
- Opening a session from the palette no longer moves the canvas behind the session view.
- Tests fail if the visibility check accepts a partly visible tile, if the zoom changes, or if a fully visible tile still causes a pan.
- UX: a session row shows the truncated name with the full name in a tooltip, a status icon with an accessible label naming the state, and a mark with the text "Unread" when unread. It shows no cost, no count and no "..." button.
- UX: a session row is indented one level deeper than its workspace and has no chevron. Its `aria-level` is 3 (workspace 2, project 1).
- UX: the workspace chevron is a button of at least 24x24 px labelled "Expand <workspace>" or "Collapse <workspace>", with `aria-expanded` matching the state. It is not in the Tab order.
- UX: a workspace with no sessions has a disabled chevron, no child rows and no placeholder text.
- UX: Tab enters the tree on exactly one row. Up/Down move across project, workspace and session rows. A workspace cannot be collapsed while focus is on its child: Left on a child moves focus to the workspace, and only the next Left collapses it.
- UX: after the selected session row is archived or deleted, focus is on the next visible row, or on its workspace when there is none. Never on `body`.
- UX: the status of every session row is distinguishable without colour (icon shape and label), also for exited, killed and lost.
- UX: starting, renaming or ending a session updates its row in place: the sidebar scroll position and focus do not change.
- UX: the tree does not animate expanding and collapsing, and the pan on return to the canvas does not animate.
- UX: all new visible and accessible texts come from `strings.ts`.

## Architectural decisions

- This deliberately reverses 004 ("no session nodes, a workspace node does not expand") and 016 D7, at the user's request.
- The visibility test and pan target are pure view maths next to `visibleWorld` / `centreOn` in `src/renderer/projects/canvasView.ts`, so they are unit-tested without the DOM.
- The pan happens on return, not on open: when the tile was already in view, the user comes back to the canvas exactly as they left it (Q1, Q5).
- The workspace expanded state is stored through `uiState`, like `projects.expanded`. "First session expands" is a one-time transition from 0 to 1 sessions, not a rule applied on every render.
- No new dependency.

## UX/UI decisions

- Layout: a session row is a child of its workspace row, indented one level deeper than the workspace name, with no chevron. Slots: name (truncated, full name in tooltip), 011 status icon, unread mark. The mark is a dot with the accessible text "Unread". Cost, count and "..." slots are absent.
- Workspace chevron: a separate icon-only button (`Icon` chevron-right / chevron-down, `Button`), at least 24x24 px, labelled "Expand <workspace>" / "Collapse <workspace>", with `aria-expanded`. A click on the name is unchanged. It is not a second Tab stop (roving focus).
- A workspace with no sessions: chevron disabled, no child rows, no placeholder text.
- Status: `StatusBadge` / `TreeStatus` (011). Icon shape and accessible label name the state (running, needs input, exited, killed, lost). Colour is never the only signal. Ended states use the same icons as the tile.
- Selection and focus: the open session's row has `aria-selected="true"` and the existing `.selected` style. The workspace stays selected when only the frame is selected.
- Keyboard: session rows are `treeitem`s with roving `tabIndex` (the `tabbable` mechanism as in `TreeRow`). Up/Down move across all visible rows. Right expands a collapsed workspace. Left collapses an expanded workspace; on a session row it moves focus to the workspace. Enter on a session opens it. The chevron button has `excludeFromTabOrder`. The tree role keeps `aria-level` (project 1, workspace 2, session 3) and `aria-expanded` only on workspaces.
- Row description: each session row has `aria-describedby` with the status and unread text. After collapsing, focus stays on the workspace row. When the selected session row disappears (archive, delete), focus goes to the next row, or to the workspace when there is none.
- Live updates: rows are added, removed and renamed in place, with no list reset and no scroll jump. Status announcements only through the existing `announce.ts`, for changes that are announced today.
- Expanding and collapsing do not animate. The pan on return to the canvas does not animate either.
- Texts through `strings.ts`. New: "Expand <workspace>", "Collapse <workspace>", "Unread".
- Return to the canvas: the pan happens on return, without animation; the view is final when the canvas appears. Focus goes to the tile (006 D15).
