---
id: 035-session-rows-under-collapsible-workspaces-in-the-sidebar
title: Session rows under collapsible workspaces in the sidebar
status: done
type: feature
depends: []
relates: [004-projects-and-workspaces, 006-terminal-view-and-session-actions, 011-status-display-aggregation-and-unread, 018-keyboard-shortcuts, 020-canvas-and-sidebar-ux-fixes, 022-global-search-in-the-command-palette, 030-cycle-sessions-within-the-current-workspace]
tracker:
design: docs/archive/designs/035-session-rows-under-collapsible-workspaces-in-the-sidebar.design.md
ui: true
---

# Session rows under collapsible workspaces in the sidebar

## Abstract

The sidebar tree stops at workspaces (004), so reaching a session means finding its tile on the canvas. This task lists each workspace's sessions under it in the tree, makes workspace rows collapsible, and opens a session on click. When the user returns from a session opened outside the canvas, the canvas moves only if that session's tile is not fully in view. The tree rows share one column grid, so chevrons, names and status icons line up, and Tab walks the visible rows in order. It is for engineers who move between many sessions.

## Requirements

1. Session rows. An expanded workspace lists its sessions as child rows: the same sessions, in the same order, as the tiles in its canvas frame (live and ended: exited, killed, lost; archived excluded). The list follows session start, end, rename, delete and archive without a reload, for every expanded project, not only the one shown on the canvas.
2. Session row content: name (truncated, full name in tooltip), 011 status as a labelled icon (never colour only), unread mark. No cost, no count chip, no "..." menu. A workspace with no sessions shows no child rows.
3. Collapsible workspace. A workspace row has a chevron button before its name ("Expand <workspace>" / "Collapse <workspace>", target at least 24x24 px). Only the chevron toggles; a click on the name selects the workspace and centres its frame, as today.
4. Default and auto-expand. A new workspace starts collapsed. Adding its first session expands it once; later sessions do not change its state.
5. Persistence. Each workspace's expanded state survives a project switch, a Settings visit and an app restart. It is independent of the canvas frame collapse (020).
6. Opening. A click on a session row, or Enter on it, opens the session as a tile click does; a lost session opens the 006 D15 view. A session of a project not shown on the canvas switches the canvas to that project first. The open session's row is selected (`aria-selected`).
7. Keyboard. Up/Down move focus across visible project, workspace and session rows. Right expands a collapsed workspace; Left collapses an expanded workspace; on a session row, Left moves focus to its workspace. Enter on a workspace selects and centres it. Tab follows requirement 15.
8. Return to canvas. For a session opened outside the canvas (sidebar, command palette, needs-input button, 018 / 030 shortcuts), returning to the canvas checks the session's tile at the current zoom. Tile fully inside the viewport: the view does not move. Otherwise the view pans, zoom unchanged, to centre the workspace frame, or the tile when the frame does not fit the viewport. A session opened from its tile does not move the canvas. Focus returns to the tile (006 D15).
9. The command palette no longer centres the frame unconditionally when it opens a session (022); requirement 8 replaces that.
10. One column grid. Project, workspace and session rows share one indent step and one chevron slot of the same width on every level. A project row has no indent, a workspace row one step. A session row has the workspace indent and an empty chevron slot, so its name starts in the same column as the workspace name. Its level shows through the missing chevron and `aria-level` 3.
11. One chevron look. The project chevron and the workspace chevron have the same icon size and colour, and neither has a frame or background at rest. The project chevron stays part of the project row (the whole row toggles the project, as today); the workspace chevron stays a separate button.
12. Status column. A session row keeps an empty slot on the right as wide as the "..." menu button, so its status icon lines up with the workspace status icon. The session row still shows no menu.
13. The layout change keeps requirement 3 and the arrow keys of requirement 7 as they are: the 24x24 px chevron target and the chevron outside the Tab order do not change.
14. Status and menu spacing. On project and workspace rows there is a visible gap between the status icon and the "..." button, and the "..." focus ring does not overlap the status icon. The earlier spacing change had no visible effect in the running app, so this is checked by measurement in the running app, not by reading CSS.
15. Tab order (Q7). Every visible tree row (project, workspace, session) is a Tab stop, in the order the rows are shown. Tab from a workspace row with visible sessions goes to its first session row; Tab from the last visible row leaves the tree for the next control ("Archived projects"); Shift+Tab goes back the same way. Collapsed rows' children are not Tab stops. Chevrons and "..." buttons are never Tab stops; a row's menu opens with Shift+F10 or the ContextMenu key on the focused row, or by right-click.
16. Row focus ring. Keyboard focus on a project, workspace or session row draws one focus ring round the whole row, not only its name button.
17. Every criterion of requirements 14-16 is checked in the running app (DevTools measurement or screenshot), and the measured values or screenshots are recorded in the log.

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
- UX: a session row has no chevron, keeps an empty chevron slot, and its name starts in the same column as its workspace name. Its `aria-level` is 3 (workspace 2, project 1).
- UX: the workspace chevron is a button of at least 24x24 px labelled "Expand <workspace>" or "Collapse <workspace>", with `aria-expanded` matching the state. It is not in the Tab order.
- UX: a workspace with no sessions has a disabled chevron, no child rows and no placeholder text.
- UX: Up/Down move across project, workspace and session rows. A workspace cannot be collapsed while focus is on its child: Left on a child moves focus to the workspace, and only the next Left collapses it.
- UX: after the selected session row is archived or deleted, focus is on the next visible row, or on its workspace when there is none. Never on `body`.
- UX: the status of every session row is distinguishable without colour (icon shape and label), also for exited, killed and lost.
- UX: starting, renaming or ending a session updates its row in place: the sidebar scroll position and focus do not change.
- UX: the tree does not animate expanding and collapsing, and the pan on return to the canvas does not animate.
- UX: all new visible and accessible texts come from `strings.ts`.
- UX: the chevrons of all workspaces share one left edge, and the chevrons of all projects share one left edge one indent step to the left of it.
- UX: the project chevron and the workspace chevron have the same icon size and colour, and no frame or background at rest.
- UX: session names start in the workspace name column; workspace names share one column, project names share one column.
- UX: a session row keeps an empty chevron slot, and its status icon is in the same column as the workspace status icon: in the running app the left edges of the session and workspace status icons (`getBoundingClientRect().left`) differ by at most 1 px.
- UX: a click on the workspace chevron does not select the workspace.
- UX: the whole project row still expands and collapses the project; arrow keys and Enter behave as before the layout change.
- UX: indents and sizes come from tokens and shared CSS variables, with no new colour literals and no separate per-level `calc`.
- UX: hover and selection highlight the whole row including the chevron slot; hovering the workspace chevron shows its own 24x24 background.
- UX: in the running app, on a project row and a workspace row with a status icon, at the sidebar's minimum width (200 px) and at its default width, `menuButton.getBoundingClientRect().left - statusIcon.getBoundingClientRect().right` is at least 8 px (`--space-2`), where `statusIcon` is the status badge's icon element and `menuButton` the "..." button.
- UX: in the running app, with the "..." button showing its focus ring (`:focus-visible`, forced in DevTools or after closing its menu with Escape), the ring's box (the button rect grown by the computed `outline-width` plus `outline-offset` on each side) does not overlap the status icon rect, with at least 4 px (`--space-1`) between them; a screenshot shows the icon whole and the ring clear of it.
- UX: in the running app, with a project expanded and a workspace expanded with two sessions, focus on the workspace row and Tab: focus goes to its first session row, Tab again to the second, then to the next visible row; Tab from the last visible row focuses "Archived projects"; Shift+Tab walks the same rows back. No Tab press stops on a chevron or a "..." button, and the rows of a collapsed workspace or project are skipped.
- UX: in the running app, keyboard focus (Tab or arrows) on a project row, a workspace row and a session row each shows one 2 px accent ring round the whole row (chevron slot, name, count, status and menu columns), not round the name button alone and not a second ring inside it; checked by a screenshot of each of the three row kinds.

## Architectural decisions

- This deliberately reverses 004 ("no session nodes, a workspace node does not expand") and 016 D7, at the user's request.
- The visibility test and pan target are pure view maths next to `visibleWorld` / `centreOn` in `src/renderer/projects/canvasView.ts`, so they are unit-tested without the DOM.
- The pan happens on return, not on open: when the tile was already in view, the user comes back to the canvas exactly as they left it (Q1, Q5).
- The workspace expanded state is stored through `uiState`, like `projects.expanded`. "First session expands" is a one-time transition from 0 to 1 sessions, not a rule applied on every render.
- No new dependency.
- The tree layout (requirements 10-13) follows `docs/archive/designs/035-session-rows-under-collapsible-workspaces-in-the-sidebar.design.md`, added after 035 was accepted, at the user's request. It replaces "a session row is indented one level deeper than its workspace" with "session name in the workspace name column" (design Q1, user: "Tak, ta sama kolumna"). It is a CSS and row-markup change; tree data and open/return logic do not change.
- Tab order (requirement 15, Q7, decided by the user: yes): every visible row is a Tab stop, replacing roving focus (one tabbable row) from requirement 7 and design D6 ("roving focus kept"; the design file is not edited), at the user's request after a check in the running app. Trade-off: the tree no longer has the single Tab stop of the WAI-ARIA tree pattern, and a long expanded tree needs more Tab presses to reach "Archived projects" and Settings; collapsing a project or workspace removes its children from the Tab order. Chevrons and "..." stay outside Tab so each row costs one stop; the menu stays on Shift+F10 / ContextMenu / right-click.
- Requirements 14-16 are accepted only on evidence from the running app, because the earlier spacing change passed a reading of the CSS and was not visible in the app.

## UX/UI decisions

- Layout: a session row is a child of its workspace row, with no chevron. Every row is `[level indent][chevron slot][name][chip][status][menu]`; the session row has the workspace indent and an empty chevron slot, so its name starts in the workspace name column (design D1, D3). Slots: name (truncated, full name in tooltip), 011 status icon, unread mark. The mark is a dot with the accessible text "Unread". Cost and count are absent; the "..." button is absent but its width is reserved, so the session status lines up with the workspace status (design D5).
- Grid: one indent step `--space-4` per level (project 0, workspace and session 1) and a chevron slot of `--control-h-sm` (24 px) on every level, which always takes its space. Shared CSS variables (for example `--tree-indent`, `--tree-chevron-slot`) drive the indent from the row level, not per-level `calc` on `.workspace-node` / `.session-node`.
- Status and menu spacing: at least `--space-2` between the status icon and the "..." button on every row that has both, from tokens; the "..." focus ring stays inside the space that leaves, at least `--space-1` clear of the icon. The session row's reserved menu slot keeps the same width, so session and workspace status icons stay in one column.
- Workspace chevron: a separate icon-only button (`Icon` chevron-right / chevron-down, `Button`), at least 24x24 px, labelled "Expand <workspace>" / "Collapse <workspace>", with `aria-expanded`. No frame or background at rest; hover and press show `--color-hover-strong` within the 24x24 area with `--radius-control`. A click on the name is unchanged. It is not a Tab stop; it keeps `:focus-visible` when focused by script.
- Project chevron: stays decorative inside the project row button (`aria-hidden`; a click on its slot activates the row as today), in the same 24 px slot with the same icon size and colour (`--color-muted`) as the workspace chevron (design D2, D4).
- A workspace with no sessions: chevron disabled (dimmed like other disabled controls, slot kept), no child rows, no placeholder text.
- Status: `StatusBadge` / `TreeStatus` (011). Icon shape and accessible label name the state (running, needs input, exited, killed, lost). Colour is never the only signal. Ended states use the same icons as the tile.
- Selection and focus: the open session's row has `aria-selected="true"` and the existing `.selected` style. Row hover (`--color-hover`) and selection (`--color-selected-row`) cover the whole row including the chevron slot. The workspace stays selected when only the frame is selected. The keyboard focus ring is drawn on the row (`.tree-node`), the same on all three levels, and the name button draws none of its own.
- Keyboard: session rows are `treeitem`s. Every visible row's `treeitem` button is in the Tab order in visible order (Q7); Up/Down move across all visible rows. Right expands a collapsed workspace. Left collapses an expanded workspace; on a session row it moves focus to the workspace. Enter on a session opens it. The chevron and "..." buttons have `excludeFromTabOrder`. The tree role keeps `aria-level` (project 1, workspace 2, session 3) and `aria-expanded` only on workspaces.
- Row description: each session row has `aria-describedby` with the status and unread text. After collapsing, focus stays on the workspace row. When the selected session row disappears (archive, delete), focus goes to the next row, or to the workspace when there is none.
- Live updates: rows are added, removed and renamed in place, with no list reset and no scroll jump. Status announcements only through the existing `announce.ts`, for changes that are announced today.
- Expanding and collapsing do not animate; any chevron rotation is off under `prefers-reduced-motion`. The pan on return to the canvas does not animate either.
- Texts through `strings.ts`. New: "Expand <workspace>", "Collapse <workspace>", "Unread". The layout and Tab changes add no text.
- Tokens only (colours, `--space-*`, `--control-h-sm`); the `--color-muted` chevron keeps at least 3:1 contrast on hover and selected backgrounds.
- Return to the canvas: the pan happens on return, without animation; the view is final when the canvas appears. Focus goes to the tile (006 D15).
