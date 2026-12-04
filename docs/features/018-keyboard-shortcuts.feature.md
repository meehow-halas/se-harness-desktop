---
id: 018-keyboard-shortcuts
title: Keyboard shortcuts
status: todo
type: feature
depends: [017-visual-redesign-and-theme-switch]
relates: [004-projects-and-workspaces, 006-terminal-view-and-session-actions, 007-background-run-and-app-exit]
tracker:
ui: true
---

# Keyboard shortcuts

## Abstract

Engineers switch between many sessions and want to do it without the mouse. This task adds an app-wide shortcut set that follows Claude Code desktop where the actions match, and one consistent rule where they do not, working the same way on macOS and Linux. It also makes the shortcuts easy to discover.

## Requirements

- The shortcut set is the table below.

| Action | macOS | Linux | Origin |
|---|---|---|---|
| Shortcut list | Cmd+/ | Ctrl+Shift+/ | Claude desktop (Linux adapted) |
| New session in the current workspace (default harness) | Cmd+N | Ctrl+Shift+N | Claude desktop |
| Close the session view, back to the canvas (session keeps running) | Cmd+W (and existing Cmd+Shift+W) | Ctrl+Shift+W | Claude desktop, 006 |
| Next / previous session | Ctrl+Tab / Ctrl+Shift+Tab | Ctrl+Tab / Ctrl+Shift+Tab | Claude desktop |
| Next / previous session | Cmd+Shift+] / Cmd+Shift+[ | Ctrl+Shift+] / Ctrl+Shift+[ | Claude desktop |
| Jump to session 1–9 | Cmd+1..9 | Ctrl+Shift+1..9 | Claude desktop |
| Command palette: sessions, workspaces, projects and actions | Cmd+K | Ctrl+Shift+K | Claude desktop ("Command Palette") |
| Next session needing input | Cmd+Shift+J | Ctrl+Shift+J | new |
| Settings | Cmd+, | Ctrl+, | Claude desktop, OS convention |
| Search in the terminal | Cmd+F (and existing Cmd+Shift+F) | Ctrl+Shift+F | Claude desktop, 006 |
| Focus the session bar | Cmd+Shift+B | Ctrl+Shift+B | 006 (unchanged) |
| Copy / paste in the terminal | Cmd+C / Cmd+V | Ctrl+Shift+C / Ctrl+Shift+V | 006 (unchanged) |
| Canvas zoom in / out / 100% | Cmd+= / Cmd+- / Cmd+0 | Ctrl+= / Ctrl+- / Ctrl+0 | Claude desktop, convention (outside the terminal only) |
| Close a dialog or menu | Esc | Esc | convention (in the terminal Esc always goes to the harness) |

- Platform rule: macOS uses Cmd as in Claude Code desktop. Linux uses Ctrl+Shift wherever plain Ctrl+key would be a terminal control code; Ctrl+Tab chords are the same on both.
- On Linux, chords with Shift and `/`, `[`, `]` or a digit are matched by physical key (`event.code`), because Shift changes the character.
- While the terminal has focus, only the listed chords and the standard system shortcuts on macOS (Quit, Hide, Minimize, full screen, the standard Edit menu) are taken by the app; every other key goes to the harness. Esc and Ctrl+C always reach the harness.
- Where chords act: zoom only while the canvas is shown; terminal search, focus session bar, copy / paste and back to canvas only in an open session; the other chords on the canvas, in an open session, on project details and in Settings. In a modal dialog no app chord acts.
- Current workspace: the open session's workspace; otherwise the one last selected in the tree or on the canvas; otherwise the project's only workspace.
- New session starts a session with the current workspace's default harness without a dialog, like the 017 frame "+": an unavailable default harness or a missing directory opens the dialog showing the error. With no current workspace it does nothing, and the shortcut list and palette say "Select a workspace first".
- The command palette lists sessions, workspaces, projects and app actions, filters as the user types, and Enter opens or runs the result.
- Jump to session 1–9 opens the n-th session of the current workspace in the order the canvas shows; a number with no session does nothing.
- Next session needing input opens the next session with status "needs input" or "maybe needs input", across all projects, in tree order then tile order, wrapping; with none it shows a short message.
- The shortcut list shows every shortcut for the current platform. A tooltip or menu item shows a chord only where pressing that chord at that moment does the same thing.
- On macOS the app menu lists the shortcuts.
- On Linux the window has no menu bar (main process), so the default Ctrl+Q, Ctrl+W and Ctrl+R accelerators no longer take terminal keys; "Quit SE Harness" in the palette opens the existing quit flow.
- Electron defaults that clash (Cmd+W closing the window, Reload, built-in page zoom) are replaced by this set.
- Shortcuts cannot be changed by the user in this task.

## Acceptance criteria

- Each shortcut in the table does its action on macOS and Linux where it applies: zoom while the canvas is shown; terminal search, focus session bar, copy / paste and back to canvas in an open session; the others on the canvas, in an open session, on project details and in Settings.
- In an open session, plain Ctrl+letter, Esc and Ctrl+C reach the harness on Linux; on macOS, Cmd chords that are neither in the table nor standard system shortcuts (Quit, Hide, Minimize, full screen, Edit menu) reach the harness.
- Cmd+N or Ctrl+Shift+N opens a new session in the current workspace in one keystroke when its default harness is available and its directory exists; otherwise it opens the new session dialog showing the error.
- In a project with a single workspace and nothing selected, New session uses that workspace.
- Next session needing input also reaches a session in "maybe needs input" and a session in another project.
- Cmd+W or Ctrl+Shift+W returns to the canvas and the session keeps running.
- Ctrl+Shift+/, Ctrl+Shift+], Ctrl+Shift+[ and Ctrl+Shift+1..9 work on Linux with a US and a non-US keyboard layout (matched by `event.code`).
- Canvas zoom shortcuts change the canvas zoom, not the page zoom.
- The command palette finds a session, a workspace, a project and an action by part of its name and opens or runs it with Enter.
- The shortcut list shows only the current platform's keys.
- UX: the palette chord opens a centred palette with focus in its field; with an empty query it shows Needs input (when any), current-workspace sessions with numbers, and actions without destructive ones.
- UX: typing words from a session name and its workspace finds it; Up / Down and Enter open it; Esc closes the palette and focus returns to where it was, including the terminal.
- UX: the palette shows loading, "No results for ..." and error-with-Retry states.
- UX: destructive palette actions appear only for a query, last in their group, and open their confirmation.
- UX: next / previous reaches every session of the current project and wraps; jump 1-9 follows the tile grid of the current workspace.
- UX: next needing input crosses projects, includes "maybe needs input", and shows "No session needs input" or "No other session needs input" when there is no target.
- UX: with a project that has several workspaces and none selected, New session does nothing and the shortcut list and palette show "Select a workspace first".
- UX: Cmd+1 / Ctrl+1 does not run Fit all; Fit all works from the zoom menu and the palette.
- UX: Cmd+W / Ctrl+Shift+W on the canvas, project details or Settings does not close the window.
- UX: the shortcut list shows the four groups in the current platform's notation and the harness footer.
- UX: menu items and tooltips show a chord only where that chord does the same thing at that moment; "New session..." shows none.
- UX: holding Cmd (macOS) or Ctrl+Shift (Linux) on the canvas for 400 ms shows numbers on the first nine tiles of the current workspace without moving content; releasing hides them.
- UX: Settings > General has the "Keyboard" card; the first-run hint appears once and is not shown again after dismissal.
- UX: the macOS menu has the items of the UX section with their chords and no Reload or page zoom; Linux shows no menu bar and the palette's "Quit SE Harness" opens the quit flow.

## Architectural decisions

- One shortcut map in `src/shared` drives the key handling, tooltips, the shortcut list and the macOS menu, so they cannot drift apart.
- It extends the 006 chord mechanism (`src/renderer/terminal/chords.ts`) instead of adding a second key path; the existing chords keep working.
- Linux deliberately uses Ctrl+Shift instead of Claude desktop's Ctrl, because plain Ctrl+letter belongs to the terminal (006 D9).
- Cmd+Shift+B stays "focus the session bar" (006), although Claude desktop uses it for its browser pane; Cmd+J is not used because Claude desktop uses it for its terminal pane.
- No hotkey library: the existing chord code covers it.
- Windows is out of v1 (PRD constraints); no Windows column.
- Deliberate changes to done tasks: on macOS Cmd+W no longer closes the window (changes the 007 criterion; the window still closes from its close button and the Window menu); Cmd/Ctrl+1 no longer runs Fit all (replaces 004 D25 for that key; Fit all stays in the zoom menu and the palette).
- The Linux menu bar removal and the palette's "Quit SE Harness" are main-process work: the menu is set in main, and the palette reaches the existing 007 quit flow through IPC. Linux verification stays deferred.

## UX/UI decisions

### Current workspace and order
- Current workspace: that of the open session; otherwise the workspace last selected in the tree or on the canvas; otherwise the project's only workspace. Opening any session makes its workspace current (switching project if needed). Its frame keeps the 017 selection ring.
- Jump 1-9 counts the tiles of the current workspace in grid order (row by row), ended and lost ones included.
- Next / previous cycles through all sessions of the current project (frames row by row, left to right, then tiles), wrapping, so one chord reaches every tile. From the canvas, next opens the first and previous the last session of the current workspace (of the project when there is none).
- Next needing input covers all projects, in tree order then tile order, starting after the open session and wrapping; "maybe needs input" counts, as for the 017 Needs input button. Messages (017 toast): "No session needs input"; "No other session needs input" when only the open one does.
- Switching puts focus in the new terminal (lost session: on "Back to canvas") and closes the history panel.

### Where chords act
- Palette, shortcut list, Settings, new session and the session chords work on the canvas, in an open session, on project details and in Settings; with focus in a text field too.
- Cmd+W / Ctrl+Shift+W outside an open session does nothing and never closes the window. Terminal search and focus session bar act only in an open session. Zoom acts only while the canvas is shown.
- In a modal dialog no app chord acts. In the palette, the shortcut list chord replaces it and the new session and session chords close it and run. In the shortcut list, the palette chord replaces it. An open object menu closes and the chord runs.
- Held keys do not repeat New session; a press while a start is in progress is ignored.
- New session behaves as the 017 frame "+" (spinner, dialog with the error, toast with "Options...").
- Cmd/Ctrl+1 no longer means Fit all, on both platforms (replaces 004 D25 for that key); Fit all stays in the zoom menu and the palette.

### Command palette
- Centred near the top over the dimmed backdrop: 017 dialog surface, 560 px, radius 12, elevation 3, never wider or taller than the window; the list scrolls. One field, no title or buttons; placeholder "Search or run...", accessible name "Command palette".
- Empty query: "Needs input" (when any), "Sessions" (current workspace, with their numbers), "Actions" (applicable now, non-destructive).
- Typing: case-insensitive; every typed word must occur in the name or in the context (project / workspace). Groups "Sessions", "Workspaces", "Projects", "Actions"; the group with the best match first; in a group, name-start, then word-start, then other matches. All projects; archived items excluded.
- Row (32 px): icon, name, muted context; right: status badge (sessions) and shortcut chip (when one exists). Selected row: selected fill and weight 600.
- Focus stays in the field; the first row is preselected; Up / Down wrap; pointer moves the selection; Enter or click runs and closes. Esc, outside click or the palette chord closes and returns focus where it was (terminal included).
- Enter: session opens it; workspace goes to the canvas, selects and scrolls to its frame; project shows its canvas.
- Actions (only when applicable): New session, New session..., New workspace, New project, Next session needing input, Next session, Previous session, Back to canvas, Send now, Search history, Rename session..., End session..., Delete session..., Edit workspace..., Position and size..., Delete workspace..., Edit project..., Project details, Delete project..., Zoom in, Zoom out, Reset zoom to 100%, Fit all, Settings, Settings: Notifications, Settings: Harnesses, Settings: Prices, Back to projects, Theme: System, Theme: Light, Theme: Dark, Keyboard shortcuts, Quit SE Harness. Destructive ones appear only for a query, last in their group, in error colour, and keep their confirmation.
- With no current workspace "New session" is listed disabled with "Select a workspace first".
- States: skeleton rows while sessions load; "No results for \"<query>\"."; on failure "Some results could not be loaded." with "Retry", loaded results stay usable.
- Combobox with listbox semantics.

### Shortcut list
- Dialog "Keyboard shortcuts" (017 dialog, 560 px, scrolls), opened by its chord (which also closes it), the palette, Settings > General and the macOS Help menu; Esc or "Close" closes and returns focus.
- Single column, no search: "General" (palette, shortcut list, Settings, close dialog or menu), "Sessions" (new, back to canvas, next / previous, jump 1-9, next needing input), "Terminal" (search, focus session bar, copy, paste), "Canvas" (zoom in, out, 100%). Action left, key chips right; alternative chords separated by "or"; 1-9 as one row.
- Footer: "In a terminal, Esc and Ctrl+C always go to the harness."
- With no current workspace the New session row has the muted note "Select a workspace first".

### Hints
- Notation: macOS symbols in the order Control, Option, Shift, Command (⌘K, ⇧⌘J, ⌃Tab); Linux words (Ctrl+Shift+K). Chips: caption, muted, right aligned. Existing 006 hint sentences keep their wording.
- A menu item or tooltip shows a chord only where pressing it at that moment does the same thing. Examples: "Back to canvas", open-session "Search history", Settings (sidebar), zoom menu, Needs input button (tooltip), "+" of the current workspace (tooltip "New session (⌘N)"), tile "Open" and tile tooltip for numbered tiles. Never on "New session..." (dialog). First chord only where two exist.
- Settings > General gets a "Keyboard" card after "Appearance" with "Command palette" and "Keyboard shortcuts" rows (button "Show", chip).
- Once, on the first start with a project, a bottom overlay: "⌘K to search and run anything. ⌘/ for all shortcuts." with "Got it"; dismissed also by opening either; never shown again. No new always-visible control.

### Session numbers
- Holding Cmd (macOS) or Ctrl+Shift (Linux) for 400 ms on the canvas shows number chips 1-9 over the top-left of the preview of the current workspace's first nine tiles; release, another key or window blur hides them; nothing moves. At other times numbers appear only in the palette, menu item and tooltip.

### macOS menu, Linux menu
- macOS: app menu (About, Settings... ⌘,, Hide, Quit ⌘Q as standard), Edit (standard), View (Command Palette, Zoom In, Zoom Out, Actual Size, Toggle Full Screen; no Reload, no page zoom), Session (New Session, Back to Canvas, Next, Previous, Next Needing Input, Search History, Focus Session Bar, Jump to 1-9), Window (Minimize, Zoom, Close Window without a shortcut), Help (Keyboard Shortcuts). Inapplicable items are disabled; one press runs an action once. Standard system chords (Quit, Hide, Minimize, full screen) stay with the app.
- Linux: no menu bar (removes the default Ctrl+Q, Ctrl+W, Ctrl+R accelerators that took terminal keys); "Quit SE Harness" in the palette opens the existing quit flow.
