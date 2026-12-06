---
id: 029-open-a-shell-from-a-session-workspace-or-project
title: Open a shell from a session, workspace or project
status: todo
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
- UX: in the open session view the shell appears under the terminal, the session terminal stays visible, and the splitter is operable by keyboard (arrow keys).
- UX: a workspace or project shell opens full-body in the open-view layout, and "Back" returns to the previous view.
- UX: opening a shell moves focus into the shell terminal; hiding it returns focus to the session terminal or to the opener.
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

- D1: In the open-session view the shell is a panel docked under the session terminal, hidden by default. A bar (title "Shell", cwd path, "Hide shell") sits above the reused `TerminalView`. Height about 35%, resized with a keyboard-operable splitter. The session terminal stays visible, since the usual need is to run a command next to the agent.
- D2: A workspace or project shell has no session terminal to share the view with, so it shows full-body in the open-view layout, with "Back" returning to the previous view. Same bar as D1.
- D3: "Open shell" entries: session menu after "Search history" and before "Rename…" (non-destructive group); open-session bar icon button "Open shell" / "Hide shell" with `aria-pressed`, next to "Session actions"; workspace menu after "New session…"; project menu after "Project details"; command palette one "Open shell" for the current object (open session, else workspace, else selected project), only when it has a directory.
- D4: Opening focuses the shell terminal. Hide keeps the process; focus returns to the session terminal, or to the opener for the full-body view. Reopen shows the same scrollback. After relaunch the panel starts hidden and "Open shell" reattaches to a live shell. No new global shortcut; existing terminal chords are unchanged.
- D5: No directory: the menu item and the button are `aria-disabled` with the visible reason "No directory set" (or a tooltip); the palette entry is omitted.
- D6: Missing directory: no terminal; an error `Banner` (`role="alert"`) "Can't start a shell: the folder <path> no longer exists." with a "Hide shell" action; nothing is started.
- D7: Starting shows a skeleton with "Starting shell…" (`role="status"`). Any other start failure shows an error banner with the reason and "Try again".
- D8: After exit or crash the terminal stays visible, read-only, with a banner "Shell exited" and "Start new shell". No auto-restart, so the user can read the final output.
- D9: No status badge, cost, unread dot or running marker for the shell: it is not a session.
- D10: Accessibility: region `aria-label` "Shell: <object name>"; splitter `role="separator"` with arrow keys, `aria-valuenow` and a visible focus style; targets at least 24px; colours from tokens; screen-reader mode inherited from `TerminalView`.
- D11: UI text lives in `src/renderer/projects/strings.ts` and `ui/strings.ts`, not hardcoded in JSX.
