---
id: 020-canvas-and-sidebar-ux-fixes
title: Canvas and sidebar UX fixes
status: done
type: feature
depends: []
relates: [004-projects-and-workspaces, 007-background-run-and-app-exit, 011-status-display-aggregation-and-unread, 015-cost-presentation, 017-visual-redesign-and-theme-switch, 018-keyboard-shortcuts]
tracker:
ui: true
---

# Canvas and sidebar UX fixes

## Abstract

A batch of user feedback on the Code tab: workspace frames take too much room, the canvas jumps away after a visit to Settings, shortcuts are hard to discover, the sidebar is crowded with cost figures, and the full-width notice bar pushes the layout down. This task makes frames collapsible with a remembered state, keeps the canvas where the user left it, shows shortcuts in tooltips, moves sidebar cost into the status icon tooltip, and replaces layout-shifting bars with top-right toasts.

## Requirements

1. Collapse workspace frame. Each workspace frame on the canvas can be collapsed to its header (name, status, count; no tiles) and expanded again, from a control in the frame header and from the frame menu. The state is remembered per workspace across project switches, Settings visits and app restarts. Frames around a collapsed one keep their positions; expanding a frame that would overlap frames below pushes them down with the existing push-down rule. Collapsed frames count in Fit all with their collapsed size. A collapsed frame still shows its aggregated status and unread marker.
2. Canvas position after Settings. Returning to the projects screen (from Settings, with or without a session open before) shows the canvas at the same pan and zoom it had when it was last shown, with no visible jump and without Fit all or manual panning. Opening a session from a tile and going back to the canvas also keeps the pan and zoom.
3. Shortcut hints in tooltips. Every visible control (button, link, menu trigger) whose action has a shortcut in the 018 table shows that shortcut in its hover tooltip, in the platform form used by the shortcut list (for example "Settings (⌘,)" on macOS, "Settings (Ctrl+,)" on Linux). Controls without a shortcut keep their tooltip unchanged. The chord text comes from the shared shortcut table, not from literals.
4. Cost out of the sidebar. Project and workspace rows in the sidebar no longer show the cost value. The cost is added to the tooltip and the accessible description of the row's status icon (the 011 sentence plus the cost). Cost elsewhere (canvas, open view, project details) is unchanged.
5. Toasts top right. App notices that now appear as a full-width bar above the panes (007 "Restored <n> sessions", "Could not check background sessions" with Retry) and the existing toast (bottom centre) are shown as toasts stacked in the top-right corner, over the content, never changing the layout. Auto-dismiss timing, actions (Retry, Dismiss, Open project details) and `role="status"` / `role="alert"` stay as today. Banners inside dialogs, forms and the terminal view are not toasts and stay where they are.

## Acceptance criteria

- 1: Collapsing a frame hides its tiles and reduces the frame to its header height; the state survives a project switch, a Settings visit and an app restart; expanding restores the tiles. A collapsed frame with a session needing input still shows the needs-input status. Expanding a collapsed frame onto a frame below pushes that frame down; no frames overlap afterwards. Collapse and expand work from the keyboard.
- 2: Root cause found and stated in the log before the fix, with a test that fails without the fix. Scenario: pan and zoom the canvas, open a session, open Settings, return to Projects, close the session view: pan and zoom equal the values before the session was opened (no Fit all, no manual pan). Same without an open session, and after a project switch.
- 2 (hypothesis to verify, not a requirement): `App.tsx` unmounts `ProjectsView` on Settings, so on return the view state restarts empty, the canvas renders with `DEFAULT_VIEW` until the async `uiState` read of `canvas.view.<projectId>` lands, and something in that window (a focus request on the restored workspace selection centring the frame, or a 300 ms pending pan/zoom flush or `centreOn` with a 0-size viewport while the canvas was hidden behind the open session) commits a different view, which is then persisted over the saved one. The Implementer confirms or rejects each candidate and records which one held.
- 3: Hovering Settings, Back to canvas, New session and the needs-input jump control (where shown) shows the chord from the 018 table for the current platform; changing a binding in the table changes the tooltip with no other code change. A control without a shortcut shows no chord.
- 4: No cost value is rendered in project or workspace sidebar rows; hovering the row's status icon shows the status sentence followed by the cost; a screen reader reads the cost in the row description; the cost error state is still announced.
- 5: The "Restored <n> sessions" notice appears top right and the sidebar and canvas do not move when it appears or leaves; it still disappears after the existing timeout and on Dismiss. "Could not check background sessions" appears top right with a working Retry. Existing toasts (e.g. workspace saved, moved to the archive with "Open project details") appear top right. Two notices at once stack without overlapping.
- UX: each workspace frame header has a collapse/expand button with `aria-expanded` and an accessible name; it works with Enter/Space; the frame menu has the same action.
- UX: a collapsed frame shows name, status, count and unread marker, and no tiles.
- UX: tooltips of Settings, Back to canvas, New session and the needs-input jump show "<label> (<chord>)" for the current platform; a control without a shortcut shows no brackets. The zoom menu items and the session actions menu item Search show the chord as their menu detail (no separate tooltip; there is no standalone Search control).
- UX: no cost text in sidebar rows; the status icon tooltip and the row description contain the status sentence followed by the cost.
- UX: toasts render in the top-right corner over the content, stacked without overlap; appearing and leaving do not move the sidebar or the canvas.
- UX: toast actions are keyboard reachable, and the auto-dismiss timer pauses while the toast has hover or focus.
- UX: collapse animation (if any) and toast motion are off under reduced motion.

## Architectural decisions

- Collapse state lives in the renderer UI-state store (as the tree's expanded list and the canvas view do), keyed per project; no schema change.
- One toast region for the whole app (top right), used by the projects screen and the lifecycle notices; dialogs and in-view banners stay as they are.
- Shortcut text is derived from `src/shared/shortcuts.ts` (018), the single source for chords.
- The canvas fix targets the cause (view lost or overwritten on remount), not a Fit all on return.
- Cost is moved, not removed: the 015 cost data and aggregation are unchanged.

## UX/UI decisions

- D1 Collapse control: a chevron icon button in the frame header, first element, `aria-expanded`, a constant `aria-label` "Workspace tiles" (the state is carried by `aria-expanded`, so a screen reader does not announce it twice); the tooltip and the frame menu item say "Collapse workspace"/"Expand workspace". The same action is also in the frame menu. Reason: header control is discoverable and the menu gives a text alternative. Keyboard: the button is in the tab order, Enter/Space toggles.
- D2 Collapsed look: frame shrinks to header height only (name, aggregated status icon, session count, unread marker, chevron); no tiles, no empty body. Status and unread are reused from 011 and not recomputed. Reason: the status must stay visible when the content is hidden.
- D3 Collapse motion: instant, or a short height transition that is off under `prefers-reduced-motion`. Pushing frames down on expand uses the existing push-down rule with no extra animation. Reason: no new patterns.
- D4 Shortcut hints: tooltip text is "<label> (<chord>)", with the chord from `src/shared/shortcuts.ts` in the platform form used by the shortcut list; one helper builds the tooltip. A control without a shortcut has no brackets. The `aria-keyshortcuts` attribute is not added (the tooltip text is enough). Reason: one source of truth.
- D5 Sidebar cost: project and workspace rows show no cost text. The status icon tooltip shows the 011 sentence with each part on its own line, then the cost on its own line as a short summary (amount and marks, e.g. "Cost $0.08 (at least, partly estimated)"). The full cost sentence (tokens, records without a price) stays in the accessible description, and is shown visibly under "Project cost" on the Overview tab of project details (aria-hidden there, so a screen reader reads it once). The row's accessible description holds "<011 sentence> · <cost>" as one sentence. The cost error state keeps its announcement. A node without sessions has no icon, so the cost stays only in the description and project details (Q8).
- D6 Toast region: one fixed region top right, over the content (`position: fixed`, high z-index, below dialogs), toasts stacked vertically with a gap, newest at the bottom, no layout shift. `role="status"` for info, `role="alert"` for errors (as today). Reason: bars that shift layout were the complaint.
- D7 Toast content and behaviour: actions (Retry, Dismiss, Open project details) are buttons reachable by Tab. Auto-dismiss timing stays; the timer pauses on hover and focus. The region does not trap focus. Banners in dialogs, forms and the terminal view stay in place. Reason: WCAG 2.2.1 (timing adjustable) and no regression of existing behaviour.
- D8 Tokens and components: reuse the existing toast and LifecycleBanners styling, theme tokens from 017 (both themes), and the existing icon button and tooltip components; no new design-system parts.
