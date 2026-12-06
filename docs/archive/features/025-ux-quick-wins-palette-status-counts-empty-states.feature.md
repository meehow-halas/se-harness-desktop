---
id: 025-ux-quick-wins-palette-status-counts-empty-states
title: "UX quick wins: command palette, one session status, sidebar counts, start and empty states, Fit all"
status: done
type: feature
depends: [024-layout-alignment-and-visual-hierarchy]
relates: [023-visual-polish-and-component-consistency, 022-global-search-in-the-command-palette, 011-status-display-aggregation-and-unread, 020-canvas-and-sidebar-ux-fixes, 006-terminal-view-and-session-actions]
tracker:
ui: true
---

# UX quick wins: command palette, one session status, sidebar counts, start and empty states, Fit all

## Abstract

The UI/UX audit of 2026-12-05 found problems that layout and colour (023, 024) cannot fix, because they need new or changed elements and texts. With an empty query the command palette is filled with ended sessions and hides workspaces and actions. A session shows two statuses that contradict each other ("Starting" next to "Running", "Exited" next to "lost"). The sidebar count chips and status icons have no visible meaning. Starting a session and empty pages show a blank area with no next step. "Fit all" exists only inside the zoom menu. This task delivers the first package of the audit's ideas (B1, B4, B6, B10 and the button from B3). It is for software engineers who move between many sessions every day.

## Requirements

1. Command palette, empty query (audit B1):
   - groups in this order: Needs input, recent sessions (at most 5 live sessions, most recent first: by the last status or output change the renderer has seen in this app run, else by creation time), Workspaces, Projects, Actions;
   - a "Show all sessions" row lists the remaining sessions in the palette;
   - when consecutive rows share a project / workspace context, that context is shown once as a sub-heading and not repeated in each row; every row's accessible name still contains its context and status;
   - a scroll shadow at the bottom of the list shows when more rows are below.
   - With a typed query, 022's search, ranking and the Archived sessions group stay as they are, with one addition: an ended, not archived session also matches the status label it now shows (for example Lost or Killed) and still matches "exited".
2. One session status (audit B4). Every place that shows a session (tile, open session bar, tree row, palette row, archive row) shows one status:
   - while the process runs, the live status (011);
   - after it ends, one ended status: exited with its code, ended by the user, or lost.
   - "lost" gets a one-line explanation in its tooltip and in the lost view.
   - Status words use one capitalisation everywhere (sentence case).
   - The separate lifecycle text next to a live badge ("Running", "exited (0)", "lost") is removed where it repeats the badge.
3. Sidebar counts (audit B6). The count chip on a project or workspace row counts sessions that are running or need input, not all sessions; it is hidden at 0. Its tooltip and the row's accessible description name what it counts, for example "3 running, 1 needs input". A row with sessions that need input shows that number distinctly (the "needs you" count), in the status colour from 023.
4. Start and empty states (audit B10):
   - A starting session's terminal shows "Starting <harness name>…" until the first visible character of output arrives (control sequences and the empty redraw on attach do not count). The text is replaced by the output and is not stored in the session output.
   - Empty states of Archived projects, Settings > Prices, Costs and an empty workspace frame each show an icon, one sentence saying what will appear there, and the one action that leads there when one exists (for example New session in an empty frame). These views keep their existing texts as the sentence where they already have one.
5. "Fit all" as a visible button (audit B3, button only): an icon button with the accessible name "Fit all" sits in the canvas zoom toolbar next to the zoom button. It does what the zoom menu's "Fit all" does; the menu item stays. No new shortcut.
6. Everything else stays as it is: data, IPC, status detection, costs and the remaining audit ideas (see Out of scope).
7. Visual look follows 023 and layout follows 024; new elements use their tokens, control sizes and layout rules. The one change to 023's tokens is the light theme retune in requirement 8.
8. Fixes found during testing and verification (2026-12-06), in the scope of this task:
   - History search runs while the user types, 300 ms after the query stops changing, and still on Enter; Enter cancels the pending delayed search, so one query runs once.
   - Esc closes the topmost dialog and the command palette wherever focus is (body, terminal behind the backdrop, a button), not only in a form field. A dialog leaves Esc to an open menu inside it, and does not close while busy.
   - The shortcut list footer names the terminal interrupt key per platform: "⌃C" on macOS, "Ctrl+C" elsewhere.
   - The light theme palette uses whites, greys and light blues instead of ecru and butter tones; the main process colours that mirror the canvas and terminal tokens follow the same values. The 023 contrast pairs still hold.
   - Hover in the light theme is clearly visible: `--color-hover` #d6e4f2, `--color-hover-strong` #c5d8ec.
   - Settings > Prices: the Set price dialog backdrop covers the whole window (a width cap meant for page content no longer applies to it).
   - Set price dialog: Provider and Model show the app's chevron used by the filter selects, in place of the platform arrow, and stay free-text inputs with their suggestion list.

## Acceptance criteria

- With an empty palette query, the group order is Needs input, recent sessions, Workspaces, Projects, Actions; the recent sessions group has at most 5 rows, all live, ordered by the last status or output change seen in this run (else creation time). "Show all sessions" shows the rest. At 1000 x 640, with Needs input empty and 5 recent sessions, the five recent sessions, "Show all sessions" and the Workspaces heading with its first row are visible without scrolling, and a bottom shadow shows that more rows follow.
- In the empty-query palette, a context shared by consecutive rows appears once. Each row's accessible name still contains name, context and status (022 `paletteOptionLabel` contract). A bottom scroll shadow is shown only when the list can scroll further.
- A typed palette query returns the same results and order as before this task (existing 022 tests pass unchanged), except that an ended, not archived session shown as Lost or Killed is also found by that label; it is still found by "exited".
- No view shows two different statuses for one session at once: a running session with live status Starting shows only "Starting", and an ended lost session shows only "Lost". Its tooltip explains it in one sentence, for example that the app could not reattach to the process.
- Status words in tile, open session bar, tree, palette and archive use one capitalisation.
- The sidebar count chip shows running plus needs-input sessions, is hidden at 0, and its tooltip and the row description say what it counts. A row with N sessions needing input shows N distinctly.
- A new session shows "Starting <harness name>…" in its terminal until the first visible character of output; control sequences alone and the empty attach redraw do not remove it. The text never appears in stored output, previews or history search.
- Empty Archived projects, Settings > Prices, Costs and an empty workspace frame each show an icon, a sentence and their action, where one exists. Each action works from the keyboard and has an accessible name.
- The zoom toolbar has a "Fit all" icon button next to the zoom button with the same effect as the menu item. The menu item still exists. The button has a tooltip and meets the 24 x 24 px target.
- New and changed elements meet 023's control sizes and colours and 024's layout rules, in light and dark. Before / after screenshots of the palette, a tile and the open session bar in each status, the sidebar, each empty state and the zoom toolbar are saved under `docs/feature-log/025-screenshots/` and linked from the log.
- Existing tests pass. Tests that pin texts or counts changed by this task are updated to the new contract, never weakened.
- History search: typing a query runs the search once, 300 ms after the last keystroke, with no Enter; Enter runs it at once and no second search follows from the pending delay; further typing within 300 ms starts no search for the earlier text.
- Esc closes the open dialog or command palette when focus is on the body, in the terminal behind it, or on a button, as well as in a field. With a menu open inside a dialog, Esc closes only the menu. A busy dialog stays open on Esc. With two dialogs open, Esc closes only the top one.
- The shortcut list footer reads "⌃C" on macOS and "Ctrl+C" on other platforms.
- The light theme has no ecru or butter surfaces: canvas, surfaces and borders are white, grey or light blue, and the main process canvas and terminal colours equal their tokens. The contrast tests in `tests/renderer/tokens.test.ts` pass unchanged in what they assert.
- In the light theme `--color-hover` is #d6e4f2 and `--color-hover-strong` is #c5d8ec, and a hovered row or button is visibly distinct from its surface.
- Settings > Prices, Set price: the dialog backdrop covers the full window width and height, at any window size.
- Set price: Provider and Model show the same chevron as the filter selects and no platform arrow; typing any text still works and the suggestion list still opens.
- UX: ended sessions read "Exited (<code>)", "Killed" or "Lost" in tile, open bar, palette and archive; each of these has its tooltip sentence, and the lost view shows the Lost sentence as visible text.
- UX: an ended tile has no lifecycle text in its footer or placeholder, and its accessible name contains the badge's status.
- UX: Archive status filter options start with a capital letter.
- UX: a row with 3 live sessions, 1 of them needing input, shows chip "3" and the text "2 running, 1 needs input" in the chip tooltip and the row description; its status pill shows 1 in the need colours, also when the row has an error session.
- UX: Enter on "Show all sessions" keeps the palette open with focus in the field, the first added row active, heading "Sessions", and a polite announcement of the number added.
- UX: two or more consecutive rows with one context show it once as a sub-heading; sub-headings are skipped by Up / Down; each row's accessible name still contains its context.
- UX: the bottom scroll shadow is absent when the list fits or is scrolled to the end, and never receives pointer events.
- UX: the starting text stays while the terminal shows no printed character, has role status, does not take focus or block typing, and is gone after the first printed character, process end or attach error.
- UX: each empty state in the UX table has its icon (aria-hidden), sentence and listed action and no other; "Show archived costs" checks Include archived and focuses it.
- UX: "Fit all" is left of the zoom button, square, at least 32 x 32 px, reachable by Tab before the zoom button, and keeps focus after activation.

## Architectural decisions

- Renderer-only change, apart from the mirrored light theme colours in `src/shared/theme.ts` (requirement 8): data from the main process (sessions with `createdAt` / `endedAt`, live status and thumbnail events, costs) already carries what these views need. `SessionDto` has no last-activity field, so recency is what the renderer observes during the run (status and thumbnail events), with `createdAt` as fallback; no new IPC, setting, dependency or stored field.
- One status function decides what a session shows, and every view calls it. Views do not combine lifecycle and live status on their own.
- The starting text is a view state of the terminal view, not output written to the PTY or tmux.
- Esc for dialogs and the palette is a capture listener on the window, so it runs before the terminal and the page whatever has focus; the topmost modal only acts, and an open menu keeps its own Esc.
- The light retune keeps `tokens.css` as the source; `src/shared/theme.ts` only mirrors the canvas and terminal values the main process needs (tmux window style), so those values change with it and nothing else in `src/shared/` does. No IPC or stored data changes.
- Depends on 024 (which depends on 023): it touches the same views and stylesheets and builds on their tokens and layout. It starts after 024 is done.

## UX/UI decisions

Facts: the tree has no session rows (only project and workspace aggregates); the palette is at most 70vh (448 px at 1000 x 640, about 390 px of list) and has 13 actions; project rows have no count chip today; the tree status pill shows the attention number (011).

**One session status**
- Running: the 011 badge (Unknown before the first update). Ended: "Exited (<code>)" ("Exited (?)" without a code), "Killed" (ended by the user; same word as 022 and the archive filter) or "Lost". Ended badges use the neutral exited colours; icons: stop (Exited, Killed), warning (Lost). The tile header uses the same words.
- Tooltips: "The process ended with exit code <code>." / "The process ended. The exit code is not known." / "This session was ended." / "The app could not reattach to this session's process." On tiles the tooltip also shows on focus and is the open button's description (011 pattern).
- Lost view: the Lost sentence is added as a muted line under the existing message; the other texts stay.
- Tile: the footer lifecycle text and the second line of the no-preview placeholder are removed; the tile's accessible name uses the same status. Open bar: only the badge. The ended banners keep their sentences.
- Palette: live and ended rows show the same badge; archived rows keep the 022 neutral text badge, with the code for Exited.
- Archive table: Status stays plain text: "Exited (<code>)", "Killed", "Lost"; a running, non-archived row shows its live status label; an archived row stored as running shows "Unknown". Lost has the tooltip and the same sentence as visually hidden text. Filter options read "All statuses", "Running", "Exited", "Killed", "Lost". Counts inside a sentence ("2 exited, 1 lost") stay lower case.
- Workspace and project aggregates (frame header, tree) are not session statuses and keep 011: "Exited" there means ended.
- Typed palette query (Q6): an ended, not archived session matches the label it shows and still matches "exited"; ranking and groups are unchanged.

**Sidebar counts**
- The chip counts live sessions (running, including those that need input), on project and workspace rows, in the existing 40 px neutral slot; hidden at 0, slot kept.
- Text: "<R> running, <N> need(s) input", R = live sessions not waiting, zero parts left out; the chip equals R + N. It is the chip's tooltip and replaces "<n> sessions" in the row's description; project rows get it too.
- "Needs you": when a row has sessions that need input, its status pill (bell, need colours) shows that number N. In other states the pill keeps the 011 attention number. Reason: one distinct number in the existing slot, no second bell and no new column. The description keeps "N need attention".

**Command palette, empty query**
- Headings: "Needs input", "Recent sessions", "Workspaces", "Projects", "Actions". A session in Needs input is not repeated in Recent. Order is fixed while the palette is open.
- "Show all sessions" is the last row of the recent group, an option with a chevron-down icon and the number left, accessible name "Show all sessions, <n> more"; absent when nothing is left. Enter or click keeps the palette open, replaces the row with the remaining sessions (live by recency, then ended, newest first), renames the heading to "Sessions", makes the first added row active, keeps focus in the field and announces "<n> more sessions shown" politely. Typing or reopening collapses it.
- A run of two or more consecutive rows with the same context (sessions and workspaces) gets one muted caption sub-heading (not selectable, aria-hidden), --space-2 above; its rows omit the visible context. A single row keeps its inline context. Names stay on the 024 left edge, no indent. Action hints such as "Select a workspace first" stay in each row.
- Every session and workspace row has an accessible name with name, context and, for sessions, status and "unread".
- Scroll shadow: a decorative overlay at the bottom edge of the list, from a new shadow token (light and dark, no gradient), no pointer events, shown only while more is below; a 1 px line under forced colours.
- Loading, error and no-result states stay as in 018 / 022.

**Starting terminal**
- Shown for a running session that is new or in status Starting while the terminal has no printed character yet: a spinner (static under reduced motion) and "Starting <harness name>…" centred over the terminal, muted, role status, no pointer events. It replaces "Connecting to <name>…" for that case. Terminal focus and typing work under it.
- "First output" means the first printed character; the blank redraw and control sequences of the attach do not count. It also goes away when the process ends or attaching fails (existing exited and error texts). It never returns for that session.

**Empty states**
- One pattern: decorative 24 px muted icon, sentence, optional action, --space-2 apart. In pages it is left-aligned on the content edge (024 A7); in a frame it stays centred in the tile placeholder.

| view | icon | sentence | action |
|---|---|---|---|
| Archived projects | archive | existing | none (Back to canvas is in the header) |
| Prices, Needs a price | check-circle | existing | none |
| Prices, Your prices | info | existing | none (no add-price action exists) |
| Costs, only archived data | archive | existing | button "Show archived costs": checks Include archived and moves focus to that checkbox |
| Costs, no data | info | existing | none |
| Empty workspace frame | new terminal icon | "No sessions yet" | existing "New session" |

- Loading and error states of these views stay.

**Fit all**
- Icon button with a new "fit" icon (four corners), md square, left of the zoom button so that button keeps its corner; accessible name and tooltip "Fit all"; ghost look of the toolbar. Both buttons are Tab stops, in visual order. Focus stays on the button after use. No chord.

**Reuse**
- StatusBadge and status/display.ts, the 011 tile tooltip, tree-count-chip and TreeStatus pill, CommandPalette rows and paletteOptionLabel, .empty-state, Icon, ZoomControl onFitAll; 023 tokens and control sizes, 024 spacing.

## Out of scope (remaining audit ideas, for later tasks)

- B2 semantic zoom: below about 80% zoom, frames and tiles show only name and status at a readable size.
- B3 (rest): fit all on first project open, an indicator for frames off screen that need attention, a minimap.
- B5 ended sessions: a collapsible "Ended (n)" group in frames, "Archive ended sessions", a more useful tile preview for ended sessions (last meaningful line, end time, model).
- B7 Overview as a dashboard: active and waiting sessions, cost per workspace, recent activity, actions.
- B9 costs: share bar in the Cost column, sort by cost by default, collapsible workspace groups, sticky header and Total, Source as an icon; later a chart over time and a date range.
- B11 dialogs: reason for a disabled Save, default harness preselected, project name suggested from the folder.
- B12 Settings sidebar width equal to the projects sidebar.
- B13 texts: one date format, ⌘C instead of Cmd+C on macOS, "unknown model · 20 records" wording.
- B14 shortcut list in two columns with a filter.
- B15 Archive: telling apart groups with the same name, bulk actions.
- B16 duplicates: History search shows "Search history" twice and a text Close button; the stored output dialog repeats the name under its title.
