---
id: 029-open-a-shell-from-a-session-workspace-or-project
title: Open a shell from a session, workspace or project
status: implemented
type: feature
depends: []
relates: [028-permanently-delete-an-archived-workspace]
tracker:
ui: true
---

# Open a shell from a session, workspace or project

## Abstract

While working in a harness session, or looking at a workspace or a project, an engineer often needs a plain shell in the same directory to run a few bash commands. Opening the OS terminal is unreliable: each user has a different terminal app, the app cannot tell which window or tab belongs to which session, and every click would add another window. This feature adds an in-app shell, one per session, one per workspace and one per project, started in that object's directory, shown in the app and kept alive in tmux like sessions.

## Requirements

- "Open shell" is available for a session, a workspace and a project (three scopes, one mechanism).
- Working directory of the shell:
  - session: the session's directory, else its workspace's directory, else its project's directory (the same rule a session starts with);
  - workspace: the workspace's directory, else its project's directory;
  - project: the project's directory.
- When the scope has no directory, the action is not offered (or is disabled with the reason). When the directory no longer exists, no shell starts and the error names the path.
- At most one shell per scope object. "Open shell" on an object whose shell is alive shows that shell; it never starts a second one. When the shell has exited (`exit`, crash), the next "Open shell" starts a new one.
- The shell runs the user's login shell (`$SHELL` as a login shell; fallback `/bin/zsh`, then `/bin/bash`) inside the app's tmux server, with the same environment rules as sessions (login-shell PATH, `LANG`, `LC_*`).
- The shell gets no `SEHD_*` variables and no sehd directory on PATH: it cannot report status or orchestrate as an agent.
- Closing the shell view hides it and leaves the process running. "Leave sessions in background" on quit keeps shells; ending all sessions on quit ends shells too. After relaunch the app reattaches to a shell that is still alive.
- Archiving or deleting a session, workspace or project ends its shell and the shells of everything inside it. Restoring does not start a shell.
- A shell is not a session: it has no status, cost, unread marker, notification, badge or tray entry, thumbnail, stored output, history search entry or archive entry; it is not counted in session counts and not visible to sehd (list, read, wake).
- The shell view uses the same terminal component as sessions (theme, font, zoom, copy/paste, links, search, screen reader support).
- Entry points: the session menu and the session view, the workspace menu, the project menu, and the command palette. Placement and layout of the shell view are decided in the UX/UI decisions (Designer).

## Acceptance criteria

- From a session, "Open shell" opens a shell whose `pwd` equals the session's effective directory; from a workspace, the workspace's effective directory; from a project, the project's directory.
- A second "Open shell" on the same object shows the same shell (same shell PID); different objects get separate shells.
- After `exit` in the shell, the next "Open shell" starts a new shell in the same directory.
- A scope without a directory does not offer a working "Open shell"; a scope whose directory was removed shows an error naming the path and starts nothing.
- `env` in the shell shows no `SEHD_TOKEN`, `SEHD_SOCKET` or `SEHD_HOOK`, and `sehd` is not found through the sehd bin directory.
- Closing the shell view, then reopening it, shows the same shell with its scrollback. Quit with "Leave sessions in background" and relaunch: the shell is still alive and reattaches.
- Archiving a session, workspace or project ends the shells of that object and of the objects inside it (no `seh-shell-*` tmux session left for them).
- Shells do not change session counts, cost totals, unread markers, badge, tray, notifications, global or history search results, or the sehd session list.
- UX: the session menu (tile and open view), the workspace menu and the project menu contain "Open shell" at the D3 positions; the open-session bar has an "Open shell" / "Hide shell" icon button with an accessible name and `aria-pressed`.
- UX: in the open session view with layout Replace, Cmd/Ctrl+Shift+T switches the body from the session terminal to the shell and back, the open-session bar stays visible, and both processes keep running.
- UX: with layout Split, the session terminal is on the left and the shell on the right; Cmd/Ctrl+Shift+T hides and shows the shell pane while the session terminal stays visible.
- UX: the "Split view" toggle changes the layout of the open session only; another session keeps its own layout; layout, split width and shell visibility survive closing the session view and an app relaunch.
- UX: the splitter changes the shell width only between 25% and 75%, by mouse and by Left/Right arrow keys, updating `aria-valuenow`; the width is restored next time; each pane keeps at least 320px, and a body too narrow for both shows Replace while the stored layout stays Split.
- UX: with the shell pane shown and focus in it, Cmd/Ctrl+W hides the shell and focus goes to the session terminal; with focus elsewhere, Cmd/Ctrl+W leaves the session view. The shortcut list shows "Hide shell (when the shell has focus)" with the same chord.
- UX: leaving the session view puts focus on that session's tile; after Cmd/Ctrl+W the whole tile shows a visible focus ring.
- UX: "Open shell" from a session tile shows the shell once the session view has loaded its layout.
- UX: a session left in Split with the shell shown opens again (also after relaunch) with the shell pane shown and focus in the session terminal; a session in Replace always opens on the session terminal.
- UX: a workspace or project shell opens full-body in the open-view layout, and "Back" returns to the previous view.
- UX: opening or showing the shell moves focus into the shell terminal; showing the session terminal or hiding the shell returns focus to the session terminal (full-body view: to the opener).
- UX: "Hide shell" then "Open shell" shows the same scrollback and the same process.
- UX: a scope with no directory shows the menu item and the button disabled (`aria-disabled`) with a visible or tooltip reason "No directory set"; the command palette has no "Open shell" entry for it.
- UX: a missing directory shows an alert banner naming the path ("Can't start a shell: the folder <path> no longer exists.") with a "Hide shell" action, and no terminal.
- UX: while starting, the view shows "Starting shell…" (`role="status"`); after exit or crash it shows a "Shell exited" banner with "Start new shell", the terminal read-only, and no auto-restart.
- UX: the shell view shows no status badge, cost, unread marker or notification.
- UX: the command palette shows "Open shell" for the current object (open session, else workspace, else selected project) only when it has a directory.

## Architectural decisions

- In-app shell, not the OS terminal (Q1): no per-terminal-app integration, no macOS Automation permission, no ambiguity with several windows or tabs, a deterministic cwd, and reuse of the existing tmux + node-pty + xterm stack. "Open in external terminal" is out of scope (possible later task).
- A shell is identified by its scope: the tmux session name is derived from the scope kind and object id (for example `seh-shell-session-<id>`, `seh-shell-workspace-<id>`, `seh-shell-project-<id>`). Liveness is "the tmux session exists". No database table or migration.
- Same tmux server and start guard (tmux version) as sessions, so shells survive the window and "leave in background" the same way.
- Shells reuse the session start path for command building and environment filtering but not the session store, status monitor, cost, output storage or orchestration.
- Do not change the session data model, the harness profiles, or sehd's protocol.

## UX/UI decisions

- D1: In the open-session view the session's shell has two layouts, chosen per session: Replace (default) and Split. The open-session bar (header) stays visible in both. Replace: the body shows either the session terminal or the shell at full size; Cmd/Ctrl+Shift+T switches between them, cyclically; the hidden one keeps its process and scrollback. Split: vertical split, session terminal on the left, shell on the right, with a splitter; Cmd/Ctrl+Shift+T shows and hides the shell pane, and the session terminal is always visible (full width when the shell is hidden).
- D2: A workspace or project shell has no session terminal to share the view with, so it shows full-body in the open-view layout, with "Back" returning to the previous view. Same bar as D1.
- D3: "Open shell" entries: session menu after "Search history" and before "Rename…" (non-destructive group); open-session bar icon button "Open shell" / "Hide shell" with `aria-pressed`, next to "Session actions"; workspace menu after "New session…"; project menu after "Project details"; command palette one "Open shell" for the current object (open session, else workspace, else selected project), only when it has a directory.
- D4: Opening or showing the shell focuses the shell terminal; showing the session terminal (Replace) or hiding the shell (Split, "Hide shell") focuses the session terminal; for the full-body workspace or project shell, Hide returns focus to the opener. Hide keeps the process; showing again shows the same scrollback. Entering a session (also after relaunch): in Split with the stored visibility "shown", the shell pane is shown (reattaching to a live shell, else starting one as "Open shell" does) and focus goes to the session terminal; in Replace the session terminal is shown, whatever visibility is stored. "Open shell" on a session whose layout has not loaded yet is kept as a pending request: the shell is shown once the layout loads; closing the view before that drops the request. Cmd/Ctrl+Shift+T (`toggleShell`) acts in the open-session view only and is listed in the shortcut list and the app menu; existing terminal chords are unchanged, except Cmd/Ctrl+W (`backToCanvas`): when the shell pane is shown and focus is inside it, the chord hides the shell only (focus to the session terminal); otherwise it leaves the session view as before. The shortcut list shows this as a second row "Hide shell (when the shell has focus)" with the same chord. Leaving the session view returns focus to the session's tile (retried for up to 10 frames until the tile button is focused); when the chord closed the view, the tile shows a focus ring (`focusVisible`). The ring is drawn on the whole tile (inset 2px), not on the inner button.
- D5: No directory: the menu item and the button are `aria-disabled` with the visible reason "No directory set" (or a tooltip); the palette entry is omitted.
- D6: Missing directory: no terminal; an error `Banner` (`role="alert"`) "Can't start a shell: the folder <path> no longer exists." with a "Hide shell" action; nothing is started.
- D7: Starting shows a skeleton with "Starting shell…" (`role="status"`). Any other start failure shows an error banner with the reason and "Try again".
- D8: After exit or crash the terminal stays visible, read-only, with a banner "Shell exited" and "Start new shell". No auto-restart, so the user can read the final output.
- D9: No status badge, cost, unread dot or running marker for the shell: it is not a session.
- D10: Accessibility: region `aria-label` "Shell: <object name>"; splitter `role="separator"` with `aria-orientation="vertical"`, `aria-valuenow` (shell width %), `aria-valuemin` 25, `aria-valuemax` 75, Left/Right arrow keys and a visible focus style; the splitter's hit target is 24px wide and overlaps each pane by 11px, so only its 1px line takes layout space; targets at least 24px; colours from tokens; screen-reader mode inherited from `TerminalView`.
- D11: UI text lives in `src/renderer/projects/strings.ts` and `ui/strings.ts`, not hardcoded in JSX.
- D12: The shell bar (title "Shell", cwd path, layout toggle, "Hide shell") has a "Split view" toggle button (`aria-pressed` true in Split) that switches the open session between Replace and Split; switching keeps the shell shown and focus in the shell.
- D13: Layout (Replace or Split), split width and shell visibility (shown or hidden) are stored per session in the existing app settings key-value store (key `session.shellLayout.<sessionId>`, value `{ mode, shellWidthPct, shellShown }`), written on each change that alters the stored value and read when the session view opens, also after relaunch; entering a session writes the value back only when entering changed it (Replace resets visibility to hidden, or a pending "Open shell"). Defaults Replace, shell width 50%, hidden; an unreadable or invalid stored value falls back to the defaults. No table, migration or session data model change; keys of deleted sessions are left and ignored. The pane kind (D15) is not stored yet, but the stored value is an object that can gain a `kind` field without a format change.
- D14: In Split the shell pane width is adjustable from 25% to 75% of the body width (mouse drag; arrow keys in 5% steps), saved when the drag or key press ends; a cancelled drag (lost pointer, system gesture) drops the unsaved width and the stored one applies. Each pane is at least 320px; when the body is narrower than both minimums, Split displays as Replace without changing the stored setting. Both terminals refit to their pane on every resize.
- D15: The area that shows the shell (the Replace alternate view and the Split right pane) is a generic side pane, not a shell-only panel: one slot with a pane kind, its bar (title, context path, layout toggle, hide) and its content chosen by kind. The shell (terminal) is the only kind in this task; a read-only file tree is a planned later kind shown in the same slot, in place of the terminal. Layout, width, visibility, splitter, focus and shortcut rules (D1, D4, D12-D14) belong to the pane, not to the shell kind.
