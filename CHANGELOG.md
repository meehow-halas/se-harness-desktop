# Changelog

## [Unreleased]

### Changed

- 090-bug-folder-watchers-test-flaky-under-load (2026-12-21): Test-only: the folderWatchers change-notification test rewrites the file until notified, so it no longer fails under load.

## [0.25.0] - 2026-12-23

### Added

- `npm run preview` starts the app from the checkout next to an installed copy (own data directory and tmux server); quitting it ends its sessions; `npm run preview:clean` also deletes the test profile (2026-12-30).
- 128-change-the-title-of-a-task-or-backlog-item-in-the-tasks-tab (2026-12-30): Tasks tab: the title of a task or backlog item can be changed from its preview; only the title (and a matching heading) is written to the file.
- 127-plan-unready-tasks-and-drag-tasks-into-the-session (2026-12-30): Tasks tab: unready tasks are marked "no plan" and offer Plan it; task and backlog rows can be dragged onto the harness or inserted from their row menu.
- 125-sort-tasks-in-the-tasks-tab (2026-12-29): Tasks tab: sort tasks inside every group by finish date, creation date, last change or name, in either direction; the choice is remembered.
- 121-open-related-tasks-from-the-front-matter-in-the-tasks-tab (2026-12-28): Front matter depends and relates entries in the Tasks tab link to the named task, with a back control; a tracker-kept spec shows its local front matter.
- 120-context-aware-search-in-files-artifacts-tasks-changes-and-sessions (2026-12-28): Search fields above the Files, Artifacts and Changes lists (Files searches the whole directory), and find in the shown document and in open diffs.
- 118-reorder-side-pane-tabs-by-dragging (2026-12-28): Side pane tabs can be reordered by dragging or from their menu; one order applies to the whole app and survives a restart.
- 116-feature-plan-a-parked-backlog-item-from-the-tasks-tab (2026-12-27): Plan it on a parked backlog item in the Tasks tab (with and without seh) inserts a planning request; sessions are named after the item and listed on it.
- 115-feature-show-parked-backlog-items-in-the-tasks-tab (2026-12-27): Tasks tab lists parked docs/backlog items in a Backlog group (search, read, review notes); status group headings are capitalised.
- 106-feature-mark-changed-files-in-the-files-tree (2026-12-25): The Files tree marks changed files with the letter chips of Changes and shows on each folder how many changes it holds, following the comparison chosen in Changes.
- 104-feature-choose-what-changes-compares-with (2026-12-23): The Changes tab names what it compares with and can show uncommitted changes, all changes since a base branch, or one commit, per session and worktree; Push depends on unpushed commits and review notes remember their comparison.
- `npm run install:app` builds the app from a checkout and installs it on macOS or Linux (2026-12-23).
- 102-feature-search-seh-tasks-in-the-command-palette (2026-12-23): Command palette finds seh tasks by number, key, title or tracker key and opens them in the Tasks tab.
- 101-feature-tracker-only-task-content-in-the-tasks-tab (2026-12-23): Tasks tab reads tracker-only task content through the project's seh scripts after consent: statuses, documents, Show item, open by key.
- 100-feature-run-seh-skills-from-the-tasks-tab (2026-12-23): Tasks tab actions Run it / Do it / Check it (with critical and autonomous modes) insert seh commands into a session; sessions are named after the task and listed per task.
- 099-feature-tasks-tab-for-seh-projects (2026-12-23): Side pane Tasks tab for seh projects: task list by status, spec/prompt/log/tests preview, insert prompt, Cmd+Shift+X / Ctrl+Shift+X and a Browse tasks palette action.

### Changed

- 126-icon-button-for-hiding-the-side-pane (2026-12-30): The side pane's hide and Back buttons are icon buttons with a tooltip, next to the view button at the right edge.
- 124-choose-and-follow-the-directory-of-a-project-without-git (2026-12-29): A project without git in a seh directory can be opened in Files and the Terminal by its directory (Directory select, Project directory entry), and open views follow a repository that comes or goes; with nested projects the nearest one is the current one in the Terminal.
- 123-support-seh-directories-and-projects-without-git (2026-12-29): A seh directory and its projects work with and without git: the app takes the rules of seh 5.1.0, runs no git for a project without git and says so in Tasks, Changes, Worktrees, selects and Terminal; incompatible: a registry that lists its own root as a project is now refused.
- 122-open-and-update-a-tracker-item-from-one-button-in-the-tasks-tab (2026-12-28): The Tasks tab has one tracker button in the action row that opens the Jira or Azure DevOps item and, from its menu, updates from the tracker.
- 120-context-aware-search-in-files-artifacts-tasks-changes-and-sessions (2026-12-28): Cmd+F / Ctrl+Shift+F now searches what has the focus: session history, the list of Files, Artifacts, Tasks or Changes, or the shown document or open diffs; incompatible: from the side pane it no longer opens history search, and the menu item is named Find.
- 119-canvas-shows-session-tiles-newest-first (2026-12-28): Canvas tiles, next/previous, next needing input and archive neighbour follow the sidebar's newest-first session order; return to canvas pans to a tile that moved out of view.
- 117-show-task-numbers-titles-and-file-paths-in-the-tasks-tree (2026-12-28): Tasks tree rows show the task number as an outlined label and the title; row tooltips hold only the file path.
- 114-feature-read-trackers-of-seh-projects-in-a-seh-directory (2026-12-27): In a seh directory the Tasks tab reads each project's tracker (Jira or Azure DevOps) with one consent per seh directory and tracker address, names the covered projects and the server, and inserts tracker-kept prompts with the project named; incompatible: there an earlier per-project consent does not count and the inserted line has a new form.
- 113-feature-changes-files-and-worktrees-for-the-chosen-seh-project (2026-12-27): In a seh directory, Changes, Worktrees and the change marks of Files follow the chosen seh project, Changes shows the number of changed files per project, and the Terminal opens a worktree of any project; incompatible: there Changes and Worktrees show the chosen project's repository, Files can show its directory, and the Terminal lists the worktrees of all projects.
- 112-feature-run-tasks-from-a-seh-directory-with-several-projects (2026-12-27): In a seh directory the Tasks tab actions run tasks of the chosen project with `<project>/<key>` commands or plain prompts, start sessions in the seh directory, offer Run in new session, name and link sessions per project and check dependencies across projects; incompatible: there commands carry the project and sessions no longer start in the workspace directory.
- 111-feature-tasks-tab-for-the-projects-of-a-seh-directory (2026-12-27): In a seh directory the Tasks tab and the palette show a chosen seh project, remember the choice per session and pane, and count the waiting tasks of each project; incompatible: there the tracker is not read, and several error banners above the task list are now one.
- 110-feature-show-tasks-of-a-seh-directory-with-several-projects (2026-12-27): A seh directory with several projects is recognised: each project's composed config and base branch are read, and Changes and Worktrees leave the git of the seh directory to seh and the user; incompatible: there the app no longer shows, dims, commits or pushes that repository.
- 109-feature-task-actions-without-seh-skills (2026-12-27): Without seh the Tasks tab lists a project's tasks and its actions insert plain English prompts, says why, offers the install command and warns about two tasks in one checkout; incompatible: with a config and no .seh/, actions no longer insert skill commands or read the tracker.
- 108-feature-extract-task-running-and-session-takeover-from-projectsview (2026-12-27): Task running and session takeover moved out of ProjectsView into modules of their own (useTaskRunner, useSessionTakeover), with no change in behaviour.
- 107-feature-offer-run-it-and-do-it-for-a-task-with-an-open-change (2026-12-27): A built task (implemented or in review) with an open spec or UX change offers Run it and Do it instead of Check it, is marked changed in the list and palette, and shows the changes; the Tasks tab says when the project's seh is newer than the app knows.
- The Changes header labels the comparison select "Compare" and aligns it with the Worktree select (2026-12-25).
- 105-feature-insert-file-paths-into-the-harness-as-at-references (2026-12-23): File paths go into Claude Code and omp sessions as @ references relative to the harness's current directory, so the harness attaches the file; Option (macOS) or Ctrl (Linux) at a drop keeps the plain path.
- 103-feature-colour-the-markdown-preview-and-source-views (2026-12-23): Markdown preview and source views in Files, Artifacts and Tasks tracker content are coloured (front matter, fences, headings, links, quotes); Changes diffs of Markdown stay plain.
- 098-feature-cmd-t-terminal-shortcut (2026-12-23): On macOS, Cmd+T now shows, focuses or hides the Terminal, like Cmd+J and Cmd+Shift+T; Linux is unchanged.
- 097-single-key-context-menu-actions (2026-12-23): Frequent context menu actions run on a single letter key shown as a keycap (R renames a session); other letters do nothing in menus with keys.
- 096-feature-focus-region-bottom-line (2026-12-23): In Split the focus region line also shows on the bottom edge of the active section (harness or side pane).
- 095-command-palette-cleanup-and-worktree-switching (2026-12-23): Command palette trimmed (no navigation or zoom actions, no disabled rows, Quit not listed on macOS), new empty-query order, and a Worktrees group that switches the open session's viewed worktree.
- 094-feature-tool-activity-setting-for-claude-code-sessions (2026-12-22): Tool activity setting also for Claude Code sessions (own value, viewMode), Claude Code always fullscreen, new Settings tab Sessions.
- 091-feature-new-session-takes-over-side-pane-layout (2026-12-22): A new session created from an open session view takes over its side pane layout and, in the same directory, its Files, Artifacts and Changes expansion.
- 092-bug-changes-arrow-keys-switch-tabs (2026-12-22): Fix: in the Changes tab, Left/Right and Shift+Left/Right act on the changes, and choosing Changes puts focus on the first file.
- 093-bug-wake-events-after-session-resume (2026-12-22): Fix: a resumed or restarted orchestrator gets wake events again, and a resumed child reports every later end.
- The side pane splitter and the Files and Artifacts splitters turn the accent colour on hover and drag, like the sidebar's edge.
- 087-feature-restart-harness-from-the-session-menu (2026-12-22): Restart harness item in the session menu restarts a running Claude Code or omp session on the same conversation, so it loads the installed harness version.
- 088-feature-tool-activity-setting-for-omp-sessions (2026-12-22): Tool activity setting (Detailed/Concise/Hidden) in Settings > General controls omp tool and thinking display via the per-session overlay.
- 089-bug-omp-session-id-flag-needs-19-4-2 (2026-12-21): Fix: omp older than 19.4.2 no longer exits at once; --session-id is passed only to 19.4.2+, the omp minimum is 19.4.2, and sessions started on older omp cannot be resumed.

### Fixed

- The packaged app no longer drops dependencies of dependencies when npm is set to `depth=0`; it had started without the login shell's PATH and could not find tmux or any harness. `check:packaged` now fails on a missing dependency.
- Thumbnails: a tile no longer keeps a stale (or blank) thumbnail when the pane prints more output in the same second as the capture.
- bug-empty-card-over-side-pane (2026-12-23): The "No workspaces in this project" card no longer lies over an open project pane (Terminal, Files, Artifacts).

## [0.23.0] - 2026-12-21

### Changed

- 070-feature-linux-ubuntu-26-04-alongside-24-04 (2026-12-21): Linux: Ubuntu 26.04 LTS is supported next to 24.04 LTS with the same deb; user guide names both releases (26.04 checked manually, no CI on 26.04)
- 067-feature-manual-linux-vm-test-sessions-and-harnesses (2026-12-21): Manual Linux VM test of sessions, harnesses, status, side pane and orchestration passed on Ubuntu 24.04 arm64 (Wayland)
- 066-feature-manual-linux-vm-test-desktop-integration (2026-12-21): Manual Linux VM test of install, app lifecycle and desktop integration passed on Ubuntu 24.04 arm64 (Wayland)
- 086-bug-window-size-lost-on-logout (2026-12-21): Fix: main window size, maximised and full screen state are saved while the window changes, so they survive a logout or kill.
- 072-bug-linux-first-show-window-after-close-does-nothing (2026-12-21): Linux: after closing the window, the first "Show window" or launch from Activities shows the window; it no longer waits for a second request.
- 071-bug-linux-deb-app-icon-only-1024 (2026-12-21): Linux: the deb ships the app icon at the standard hicolor sizes (16-512), so GNOME shows the SE Harness icon; check:deb rejects a deb without them.
- 068-feature-linux-release-workflow (2026-12-18): Release workflow builds macOS dmg and Linux x64/arm64 debs via shared linux-package action
- 069-bug-linux-deb-build-invalid-electron-builder-config (2026-12-16): Linux: the deb build works again in CI (deb options moved to build.deb, statusline helper is executable); npm test now validates the electron-builder config.
- 065-feature-linux-desktop-integration (2026-12-16): Linux: closing the window keeps the app running with a tray icon and launcher badge (window-title fallback), the first-close hint uses tray wording, and Settings > Notifications shows the libnotify and AppIndicator guidance.
- 064-feature-linux-deb-packaging-and-runtime-dependencies (2026-12-16): Linux: deb only for Ubuntu 24.04 (x64 and arm64), AppImage removed; deb depends on tmux (>= 3.4) and netcat-openbsd; sehd and status hooks prefer nc.openbsd; packaged smoke also checks better-sqlite3; check:deb validates the deb in CI.

### Fixed

- Sessions (2026-12-18): a session whose process exits right after start is no longer left without an end state when tmux records no exit status.
- 063-bug-unit-tests-green-on-macos-and-linux (2026-12-16): Updating a project whose saved folder no longer exists keeps that folder and does not block the edit (004); the Worktrees tab refresh button, its rows and the Files review-note markers use the shared Button (026), so the UI scan has no raw controls (0.19.1)

## [0.22.0] - 2026-12-18

### Added

- 083-feature-browse-artifacts-from-project-and-workspace-menus-and-palette (2026-12-18): "Browse artifacts" in the project and workspace context menus and the command palette; the canvas chord Cmd/Ctrl+Shift+A is covered by tests
- 078-feature-export-artifacts-as-md-or-zip (2026-12-18): User-only export of artifacts: one file as `.md`, several files or a folder as `.zip` with the tree paths (new dependency `fflate` 0.8.4); from the Artifacts tab menu and toolbar ("Export all visible…") and from the Archive view for archived projects, workspaces and sessions, without restoring them

### Changed

- 076 follow-up (2026-12-18): The start instruction lets an agent create a new artifact on its own when something is worth keeping; changing, moving, rescoping or deleting an existing one still needs the user's request
- 084-feature-artifacts-tree-scope-icons-replace-header-and-badges (2026-12-18): Artifacts tree: compact scope icons (box, layers, terminal) with tooltip and accessible name before the context switch replace the Scope / Agent context header and the text badges of 081
- 081-feature-explain-artifacts-tree-scope-and-agent-context-columns (2026-12-18): Artifacts tree: Scope and Agent context column header with tooltips, tooltips on the scope badge and context switch
- 078-feature-export-artifacts-as-md-or-zip (2026-12-18): Export artifacts as .md or .zip from Artifacts tab and Archive view (fflate)
- 077-feature-review-notes-on-artifact-previews (2026-12-18): Review notes on artifact previews: artifact:/<path> notes with line ranges, stale check against the store, jump and markers
- 076-feature-artifacts-as-agent-context-start-instruction-and-injection (2026-12-18): Artifacts as agent context: start instruction and injection via --append-system-prompt, sehd artifact context, tab notice
- 075-feature-artifacts-tab-tree-preview-drag-to-harness-context-toggle (2026-12-18): Artifacts tab: read-only tree, preview, drag/Copy reference of artifact: references, context toggle, Cmd/Ctrl+Shift+A

### Fixed

- 076 follow-up (2026-12-18): The Artifacts tab compares the agent context again after the agent reads it with `sehd artifact context` and when the refresh button is pressed, so the "Agent context changed" notice clears
- 076 (2026-12-18): The Artifacts tab no longer shows "Agent context changed since the session started" for changes the session's own agent made through `sehd artifact`, and `sehd artifact context` clears it; changes from outside (the `context` switch in the tab, another session) still show it, also in other running sessions

## [0.21.0] - 2026-12-18

### Added

- 074-feature-artifacts-scoped-markdown-store-and-sehd-artifact-commands (2026-12-18): Artifacts: a per-project tree of markdown notes in seh.db, each node with a project, workspace or session scope, versions and limits; `sehd artifact list|find|read|create|write|move|scope|context|delete` (content on stdin) for Claude Code and omp sessions; archive hides and restore brings back (name clash gives ` (restored)`), hard delete removes; a tree-changed event for the window (0.21.0)
- 075-feature-artifacts-tab-tree-preview-drag-to-harness-context-toggle (2026-12-18): Artifacts side-pane tab (session, workspace, project; Cmd+Shift+A / Ctrl+Shift+A, menu "Browse Artifacts"): live read-only tree with scope badges, markdown preview, drag and "Copy reference" of `artifact:` references (disabled with a reason for harnesses without artifact support), and a keyboard-operable `context` switch with stale-version reload (0.21.0)
- 076-feature-artifacts-as-agent-context-start-instruction-and-injection (2026-12-18): Claude Code and omp sessions get a start instruction about `sehd artifact` and the active (`context` on) artifacts through `--append-system-prompt`, within 32 KB with overflow listed by reference; `sehd artifact context` refreshes it; the Artifacts tab shows "Agent context changed since the session started" when the set or content differs from the start; live check: the start context does not reach subagents in either harness (0.21.0)
- 077-feature-review-notes-on-artifact-previews (2026-12-18): Review notes on artifact previews: select a fragment (formatted Markdown block or Source/Raw lines) or the whole artifact and add a note with Cmd+L / Ctrl+Shift+L; notes reference `artifact:/<path>` with their line range, share the Changes/Files list, numbering and insert gate (no Enter; Insert disabled with a reason for harnesses without references), and are checked against the store as same, moved or "Artifact text changed" (0.21.0)

## [0.20.0] - 2026-12-18

### Changed

- 079-feature-focus-aware-side-pane-shortcuts (2026-12-18): Focus-aware side pane chords and Cmd+W, canvas Terminal/Files chords, chord labels in object menus, subtle focus region indicator (0.20.0)

### Fixed

- 073-bug-session-auto-name-never-tag-markup (2026-12-18): A session's automatic name is never taken from tag markup: a closing tag with attributes (`</pasted_content id="22ee">`) closes its block, lines made only of tags are skipped, and the user's own words outside tag blocks win over text inside them (0.20.0)

## [0.19.0] - 2026-12-16

### Added

- 062-feature-session-view-state-files-changes (2026-12-16): Changes and Files remember their view per session while the app runs: expanded Changes files, expanded Files folders and the previewed file come back when the pane or the session is shown again; a folder or file that is gone is dropped silently, and a transient read error keeps the remembered folder (0.19.0)
- 061-feature-worktree-view-files-changes (2026-12-16): Worktree view in the session Files and Changes panes and the session Terminal: a Worktree select in each header shows the chosen worktree (branch and path), with a note and "Back to session directory" when it is not the session folder; Changes commit, push and commit + push show the branch and path in their confirmation, with the lock state; the Terminal select opens a new terminal in a chosen worktree; the Worktrees tab rows are boxed, with a menu (Files, Changes, Open in terminal), and a missing worktree is shown and disabled; review notes record their worktree, are marked in another one, and their insert names it (0.19.0)
- 058-feature-session-review-notes-changes (2026-12-14): Review notes on selected code in the session Changes pane: select diff lines (or a file) and press Cmd+L (Ctrl+Shift+L on Linux) or click Add review note; a popover follows its line; notes list in a bar at the bottom of the pane with edit, delete, Insert, Restore and Clear; notes are inserted into the session input as file:line quotes with the note text, without pressing Enter; notes stay with the session through archive and are removed with a permanent delete (0.17.0)
- 057-feature-changes-worktrees-shortcuts (2026-12-14): Worktrees side-pane tab has its own shortcut, Cmd+Shift+G (Ctrl+Shift+G on Linux); the macOS Session menu gets "Browse Changes" (⇧⌘D) and "Browse Worktrees" (⇧⌘G) after "Browse Files", disabled without an open session; the shortcut list has a Worktrees row (0.17.0)
- 051-feature-active-worktree-list-terminal-focus (2026-12-12): Worktrees tab in the session side pane (Terminal | Files | Worktrees): read-only list of the session repository's git worktrees with the main and current ones marked, missing ones flagged and not clickable; a click or Enter/Space opens the session Terminal in that worktree (as Open in terminal) (0.16.0)
- 050-feature-session-changes-tab (2026-12-12): Changes pane in the session side pane (Terminal | Files | Changes, Cmd/Ctrl+Shift+G): git changed files of the session's repository as an accordion with a diff per file, a live refresh while visible, Collapse all / Expand all in an Options menu (Shift+Left / Shift+Right), and Commit, Push and Commit + Push in the same menu with the commit message form above the list (0.16.0)
- 048-feature-archive-session-restore-and-permanent-delete (2026-12-10): The Archive tab in project details lists archived sessions with Restore (returns the session to its workspace, no confirmation) and Delete permanently (removes the session, its stored output and cost history; cannot be undone); Restore is not offered while the session's workspace is archived (0.15.0)
- 047-feature-new-session-row-layout (2026-12-10): New sessions fill canvas rows of N tiles (default 3, setting "Session tiles per row" in Settings > General, 1 to 6); a workspace frame widens one column per new session while it is one full row, so tiles form rows instead of a tall column; blocked widening falls back to the next row (0.15.0)
- 046-feature-files-context-menu-open-in-terminal (2026-12-10): Files rows (session, workspace and project) open an item menu on right-click, or Shift+F10 / the ContextMenu key; its first item "Open in terminal" shows the scope's Terminal in the row's folder (a file's parent folder) and focuses it: a running shell gets a quoted `cd`, otherwise a new shell starts there; session Files keep "Insert path into session" after it (0.15.0)
- 045-feature-session-limit-auto-archive-oldest (2026-12-10): Session limit per workspace, default 30 (0–100, 0 = no limit), set globally in Settings > General and overridden per project and per workspace in the project's Overview; when a new session would exceed the limit, the oldest idle sessions of the workspace are archived without confirmation (running ones only when no idle one is left), with a toast and a "Show archive" action (0.15.0)
- 043-feature-sidebar-session-menu-parity (2026-12-09): Session rows in the sidebar offer the session action menu ("..." button, right-click, Shift+F10): End, Rename, Resume, Search history, Shell, Send now, Delete, from the same model as the session screen; actions run on the row's session without opening it (0.15.0)

### Changed

- 062-feature-session-view-state-files-changes (2026-12-16): Files and Changes panels remember and restore their view state per session
- 061-feature-worktree-view-files-changes (2026-12-16): Worktrees tab: a click on a row chooses that worktree for the session and opens its terminal there (was: Open in terminal with cd); the menu's Open in terminal keeps the cd behaviour; the session side pane tabs are Terminal, Changes, Files, Worktrees (0.19.0)
- 061-feature-worktree-view-files-changes (2026-12-16): Side pane: the tab workspace (below the toolbar) is white in light and #222 in dark, the terminal's tone; the tab strip and toolbars take the project column gradient; Changes files and Worktrees records are cards with their own fill and edge; the Files refresh button moves into the toolbar row, at the right edge; the Worktrees toolbar title is removed (the count stays); a note on JSON is made in Raw only, Pretty shows a notice (0.19.0)
- 060-feature-session-review-notes-gaps (2026-12-14): Review notes: note editor popover, footer Edit button, icon-only changed marker, shared omp gate and shortcut/palette gaps closed in Changes and Files
- 059-feature-session-review-notes-files (2026-12-14): Review notes in the Files preview and non-source views (Markdown, CSV, rendered), with marks and a header count
- 057-feature-changes-worktrees-shortcuts (2026-12-14): Changes side-pane shortcut moves to Cmd+Shift+D (macOS) and Ctrl+Shift+D (Linux), matching Claude Code's diff view (was Cmd/Ctrl+Shift+G); on Linux the side-pane mode toggle moves from Ctrl+Shift+D to Ctrl+Shift+S; tooltips of the Changes and Worktrees tabs and of the mode button show their chords (0.17.0)
- 056-bug-archive-actions-column-aligned (2026-12-14): Project details: Archive Actions column and workspace-row buttons aligned across groups; Overview, Costs and Archive tabs made consistent (square tabs, shared heading, filter row, shared empty state, bordered group cards, single scroll)
- 055-feature-consistent-tab-strip (2026-12-13): Consistent underline tab strip: shared Tabs for session side pane kinds and project details tabs (0.16.0)
- 054-feature-changes-reveal-in-files (2026-12-13): Changes pane: compact status chips (square letter, shared chip style with a contrast fix for light theme and hovered or selected rows), reveal-in-Files path button, chevron-only toggle, absolute top-level path from the git snapshot (0.16.0)
- 049-feature-session-archive-navigation (2026-12-10): Archiving the open session opens its neighbour in the workspace (previous, else next) or the canvas; previously always the canvas
- 048-feature-archive-session-restore-and-permanent-delete (2026-12-10): "Delete session" renamed to "Archive session" (reversible, confirmation says it can be restored); Cmd+Shift+W / Ctrl+Shift+W now archives the session and Cmd+W / Ctrl+W returns to the canvas (Linux Ctrl+W was not bound before) (0.15.0)
- 046-feature-files-context-menu-open-in-terminal (2026-12-10): Files: menu kontekstowe z „Otwórz w terminalu” (cd w działającej powłoce lub nowa powłoka z cwd), strony przewodnika Files i Terminal
- 043-feature-sidebar-session-menu-parity (2026-12-10): Sidebar session rows offer the same menu as the session screen, from one shared model; actions run on the chosen session, Resume also opens it
- 042-bug-sidebar-session-order-newest-first (2026-12-09): Sidebar lists sessions of each workspace newest first by creation time (0.15.0)
- 041-feature-harness-input-os-file-drop-and-paste (2026-12-09): Drop and paste OS files into the harness input: paths inserted from Finder/file manager drops (Split and Replace) and clipboard file lists; image paste sends Ctrl+V

- 051-feature-active-worktree-list-terminal-focus: Worktrees tab: linked worktrees (not the main one) carry a "linked" badge, so each row has a main or linked badge (0.16.0)

### Fixed

- 062-feature-session-view-state-files-changes (2026-12-16): A review note chosen in Changes whose file opens in Files shows a JSON file in Raw, as the note's jump does, not in Pretty (0.19.0)
- 051-feature-active-worktree-list-terminal-focus: Worktrees tab: the current worktree no longer has a blue inset bar (it stays marked by the "current" badge, text not colour only) (0.16.0)
- 061-feature-worktree-view-files-changes (2026-12-16): The Changes list scrolls instead of squeezing its cards; a Markdown file's leading YAML block shows line by line; a JSON note's jump opens Raw at its quoted line; focus rings of Changes rows, Files rows, review rows and Settings harness rows follow the element's radius (0.19.0)

## [0.13.0] - 2026-12-09

### Added

- Files dragged from Finder or the Linux file manager onto the harness pane (Split or harness only) insert their absolute paths into the harness input, as a Files drop does; the pane highlights as a drop target
- Cmd/Ctrl+V in the harness terminal with files copied in a file manager inserts their absolute paths; copied text pastes as before; an image on the clipboard is passed to the harness as Ctrl+V, so it pastes the image itself

### Fixed

- After a Files drop onto the harness (Split), keyboard focus moves to the harness input

## [0.12.0] - 2026-12-09

### Fixed

- Shift+Enter in a session terminal sends Alt+Enter (ESC CR) too, so omp inserts a newline; on macOS Cmd+Enter does the same
- Saving a new project while a session view is open closes that view and shows the canvas with the project selected (the "No workspaces in this project" state), instead of staying on the session

### Changed

- Disabled "Open shell" and "Browse files" in the project and workspace menus show "No directory set" as a tooltip and accessible description, not as a second visible line
- A project needs a directory on create and on edit (the Save button stays disabled until one is chosen); workspaces and sessions may still leave theirs empty and inherit the project's. Existing projects without a directory are not changed

## [0.11.1] - 2026-12-09

### Fixed

- Cmd+Enter in a session terminal sends Alt+Enter (ESC CR), so omp inserts a newline instead of submitting; the app's terminal (xterm.js) sent a plain Enter for it

## [0.11.0] - 2026-12-08

### Changed

- 038-sidebar-session-naming-and-side-pane-ux-fixes (2026-12-08): Sidebar workspace/project clicks return to the canvas, tag-wrapped first prompts name sessions, pointer cursor on clickable items, default side-pane mode setting, side-pane mode chord (⌘D / Ctrl+Shift+D) and chords in tooltips
- 037-live-git-branch-status-line-in-omp-and-claude-code-sessions (2026-12-08): omp and Claude Code sessions show a muted git branch line (`⑂ <name>`, or `⑂ detached <sha7>`) for the project's checkout. omp updates it after a checkout in another shell, with no user message, and its own git footer segment is hidden through a per-run `--config` overlay (`statusLine.segmentOptions.git`); Claude Code redraws it every second when the user has no statusline command of their own. Version 0.11.0.
- 039-update-two-stale-tests-that-fail-on-clean-head (2026-12-08): Updated two stale tests to the intended 272 px default frame width and the 032 view-* icon set
- 036-resume-coding-agent-sessions-after-reboot (2026-12-08): Resume Claude Code and omp sessions on their stored conversation after reboot or exit (auto on open for lost/exited, Resume for ended)
- 035-session-rows-under-collapsible-workspaces-in-the-sidebar (2026-12-07): Session rows under collapsible workspaces in the sidebar tree, with aligned status tracks and one Tab stop per row

### Fixed

- Resumed sessions are no longer ended by a pane-died event of the replaced pane: the pane-died hook records the pane pid, and a resumed row matches its own pane by pid, since a restarted tmux server reuses pane ids (%0)
- The agentResume tests restore the standard harness stub before each test, so one test's stub no longer leaks into the next
- The End session tests wait for the shell to run a command, not for a `$` prompt (root's prompt is `#`); the env-prefix test waits for all three argv entries
- Deleting a workspace while its session view is open closes that view, so the empty-workspace state no longer shows over a session of the archived workspace
- The omp git branch line is indented one column, in line with omp's status bar above it
- The side pane's dividers (session | pane, Files preview | tree) use the sidebar's border colour, and the side pane, its terminal and Files split use the sidebar's tone in both themes (a shell's tmux window no longer paints the app terminal colour over it)
- Browse files and Open shell for a workspace or project fill the whole viewport instead of a strip at the top
- On a workspace or project shell / Files pane, the Terminal and Files chords switch or close the pane and Cmd+W closes it, as in a session (also in the macOS menu)
- Session and shell terminals show a vertical scrollbar (tmux pane scrollbars, tmux 3.6 or later; older tmux keeps working without one), also on a tmux server left running by an earlier app run; in the light theme the track is a little darker than the terminal and the slider clearly darker than the track
- No empty strip at the right edge of a terminal: xterm no longer reserves room for a scrollbar of its own, and tmux's scrollbar sits at the edge (no right padding, the width left over after whole columns goes to the left), and half the left padding (6 px)
- Archiving a workspace or project stops its running sessions and records them as ended before they are archived. A session whose exit was not yet recorded no longer blocks permanent delete of the archived workspace ("has a running session")

## [0.10.0] - 2026-12-08

### Added

- 036-resume-coding-agent-sessions-after-reboot (2026-12-08): Claude Code and omp sessions store the coding agent's own session id (`agent_session_id`, migration 14) and start with `--session-id`. An ended, not archived session with a stored id resumes in the same session row with `--resume`: lost and exited sessions resume when opened, a session ended with End session resumes by a Resume button or menu item. Failures show the reason in an error banner; no retry loop. `SEH_TMUX_SOCKET` sets the name of the app's tmux server (default `seh`), so a test run can use its own server.

### Fixed

- 036-resume-coding-agent-sessions-after-reboot (2026-12-08): The resume failure banner shows the plain reason without the IPC error prefix. A resumed Claude Code session's first turn is recorded even when its first statusline snapshot arrives more than 2 s after Stop: the turn stays open until a snapshot comes.

## [0.9.0] - 2026-12-07

### Added

- 035-session-rows-under-collapsible-workspaces-in-the-sidebar (2026-12-07): Workspaces in the sidebar tree have a chevron that lists their sessions (name, labelled status, unread mark); the list is in canvas order and follows start, end, rename and archive. A new workspace starts collapsed and expands on its first session. Keyboard: Up/Down, Right/Left, Enter. Grid tracks align status badges across rows; one Tab stop per visible row with a whole-row focus ring.
- 031-browse-project-workspace-and-session-files-in-the-side-pane (2026-12-07): Browse project, workspace and session files in the side pane
- 033-switch-focus-between-the-harness-and-the-side-pane (2026-12-07): Cmd+` (macOS) / Ctrl+` (Linux) moves focus between the session and the side pane (Terminal or Files) and leaves the pane open; in Replace it shows the session, in a hidden pane it shows the pane. Session menu item added.
- 032-preview-files-in-the-side-pane (2026-12-07): Files side pane previews the selected file: text, Markdown (Source / Formatted), JSON (Pretty / Raw), CSV (Table / Raw, 5 000-row cap), source code with syntax colours and images; binary, too-large and unreadable files show metadata only. Previewer on the left, tree on the right, split draggable and saved. Cmd+J toggles the Terminal pane on macOS. New dependencies: markdown-it, dompurify, highlight.js.

### Changed

- App icon: macOS build uses its own icon (`build/icon.icns`), Linux keeps `build/icon.png` (`mac.icon` / `linux.icon` in package.json).
- 035: Opening a session from the command palette no longer centres the frame behind it. Back to canvas pans only when the session's tile is not fully visible, zoom unchanged.
- Side-pane kind toggle (Terminal / Files) pressed state is flat (`--color-surface`) instead of a gradient, so the token-usage check passes (033 follow-up).
- 034-retune-the-dark-and-light-themes-toward-claude-code-colours (2026-12-07): Dark and light themes retuned toward Claude Code colours: neutral grey surfaces, blue accent, neutral terminal background and text. ANSI colours, status hues and syntax hues unchanged.
- 030-cycle-sessions-within-the-current-workspace (2026-12-06): Next/Previous session now cycle only within the open session's workspace
- 028-permanently-delete-an-archived-workspace (2026-12-06): Permanently delete an archived workspace: trash button, confirm dialog, main-process hard delete (0.6.0)
- 027-public-release-workflow-and-pre-public-repository-audit (2026-12-06): Added tag-triggered release workflow publishing installers and checksums to GitHub Releases, CODEOWNERS, and release/pre-public audit docs.

### Fixed

- Open shell: starting a shell failed with "tmux did not answer" when the app's tmux server was not running yet (no socket). Now an absent server counts as no shell, so the shell starts.
- Project details: closing the output dialog of a session opened from its button reopened it at once (X and Esc had no effect). The session now opens once.

## [0.7.0] - 2026-12-06

### Added

- 029-open-a-shell-from-a-session-workspace-or-project: "Open shell" opens an in-app login shell in the directory of a session, workspace or project (session, else workspace, else project). One shell per object, kept in the app's tmux server; it ends with the archive or delete of its object and with "End sessions" on quit, and survives "Leave sessions in background". Shells are not sessions: no status, cost, notification or sehd entry. The shell shows in the open session either full-size (Replace, Cmd/Ctrl+Shift+T switches between session and shell) or beside the session terminal (Split, resizable 25–75 %, "Split view" toggle); layout, width and visibility are remembered per session.

## [0.6.0] - 2026-12-06

### Added

- 028-permanently-delete-an-archived-workspace: "Delete permanently…" on an archived workspace in the project Archive list. A confirmation shows its session counts; on confirm the workspace, its sessions, stored output, thumbnails, turns, links and cost history are removed from the app database. Files on disk are not touched.

## [0.5.0] - 2026-12-06

### Added

- default-harness (2026-12-06): One harness profile is the default (Settings > Harnesses > Set as default, shown as Default); a new project starts with it. Existing installs get Claude Code as the default. Database migration 13 adds the flag.

### Changed

- 025-ux-quick-wins-palette-status-counts-empty-states (2026-12-06): UX quick wins: palette, status counts, empty states, Esc closes layers, history search debounce, light theme retune
- 026-headless-ui-library-for-controls-dialogs-tables-and-icons (2026-12-06): Controls, dialogs, menus, tables, tabs, toasts and icons use React Aria Components and lucide-react through one set of wrappers in src/renderer/ui; state styling follows React Aria's data attributes; keyboard and screen-reader behaviour of menus, tabs, tables and segmented controls follows React Aria; icon glyphs changed to lucide shapes

## [0.4.0] - 2026-12-06

### Changed

- 024-layout-alignment-and-visual-hierarchy (2026-12-06): Layout, alignment and visual hierarchy: heading tokens, page header, Costs summary, data tables, Archive, Settings, sidebar archive mode, collapsed frame header, drop preview

## [0.3.0] - 2026-12-05

### Changed

- 023-visual-polish-and-component-consistency (2026-12-06): Visual polish: Dracula (dark) and Alucard (light) themes including terminal palettes and minimum terminal text contrast, one control and type scale, unified button and field states, depth and gradients, canvas line grid following pan and zoom; zoom range 25-150%, selection shown by fill only, menu shortcuts on the label line, blank cost slots on canvas frames and tiles without usage, frames close around their tiles on resize and at app start (saved frame geometry is rewritten), 16 px frame padding, aligned archive group row, one select chevron
- 022-global-search-in-the-command-palette (2026-12-05): Command palette finds workspaces and sessions globally (centres frame, archived sessions, status words, status badges) and a sidebar Search button opens it
- 020-canvas-and-sidebar-ux-fixes (2026-12-05): Zwijane ramki workspace, stały widok canvas po Settings, chordy w tooltipach, koszt w tooltipie statusu zamiast w sidebarze, toasty w prawym górnym rogu
- 019-archive-and-restore-projects-and-workspaces (2026-12-05): Archive and restore projects and workspaces: Archived tab with restore, archive dialogs, stored output viewer dialog, cost section updates.

## [0.2.0] - 2026-12-05

### Fixed

- 006-terminal-view-and-session-actions (2026-12-04): An opened running session's terminal takes focus, so typing works at once
- 011-status-display-aggregation-and-unread (2026-12-04): Project tree: workspace names stay readable and no text overlaps the cost; nodes show the session count, unread dot and attention number, with counters in the tooltip
- 009-claude-code-and-omp-status-adapters (2026-12-04): An omp subagent no longer sets the session idle or exited while the session still works
- 008-status-endpoint (2026-12-04): The session token no longer appears in process arguments (`ps`)
- 013-usage-collection-and-pricing (2026-12-04): omp usage comes from the tokens and cost omp reports, so sessions that are not on screen are counted too
- 006-terminal-view-and-session-actions (2026-12-04): The "Cmd+click to open" hint over a terminal link is visible again
- 015-cost-presentation (2026-12-04): Button to Settings > Prices under the cost summary when records have no price

### Changed

- 018-keyboard-shortcuts (2026-12-05): App keyboard shortcuts: command palette, shortcut list (Cmd/Ctrl+/), session and canvas chords, macOS app menu, Keyboard card in Settings; Cmd+W no longer closes the window; Cmd/Ctrl+1 no longer runs Fit all
- 017-visual-redesign-and-theme-switch (2026-12-05): Visual redesign with a System/Light/Dark theme (also passed to harness terminals), fewer visible controls with per-object menus, one-click new session and a Needs input button
- 007-background-run-and-app-exit (2026-12-04): The window reopens with its last size, position, maximised and full screen state
- 012-notifications-badge-and-tray (2026-12-04): Notifications, Dock badge and tray on macOS: per-status desktop notifications, attention count, tray menu with jumps to sessions, Settings > Notifications
- 007-background-run-and-app-exit (2026-12-04): Background run and app exit on macOS: app stays in the Dock without a window, Quit dialog to leave or end sessions, restore banners, keep-awake setting
- 016-agent-session-orchestration (2026-12-03): Agent session orchestration: `sehd` commands for child sessions, orchestrator wake on child turn ends, child limit setting
- 011-status-display-aggregation-and-unread (2026-12-03): Status display: session status on tiles and open view, aggregation per workspace and project, unread marks, announcements
- 010-cursor-status-adapter (2026-12-03): Cursor status adapter (WiP, Cursor hidden from harness choices): consented project hooks file, hook status mapping, needs-input detection from the pane
- 015-cost-presentation (2026-12-02): Cost presentation: cost slots in tree, frame, tiles and project details, breakdowns, Settings > Prices dialog with shipped price line
- 014-session-archive (2026-12-02): Session archive: soft-deleted sessions, workspaces and projects listed in project details with stored output viewer, hard project delete with Cursor hook cleanup
- 013-usage-collection-and-pricing (2026-12-01): Usage collection and pricing: usage records from Cursor stop, Claude Code statusline and omp estimate; versioned price table with overrides, 015 aggregates, reprice and remove-override actions, Settings > Prices
- 006-terminal-view-and-session-actions (2026-12-01): Terminal view and session actions: tiles with thumbnails, open terminal view, new/rename/end session, history search, copy/paste, links, screen reader toggle
- 009-claude-code-and-omp-status-adapters (2026-12-01): Claude Code and omp status adapters: hook-based status mapping, 10 s trust check, 60 s idle rule, settings/hook injection, status published to the renderer
- 008-status-endpoint (2026-12-01): Status endpoint: unix socket server with per-session tokens, event bus, request/response framing and the sehd-hook helper
- 005-tmux-session-backend (2026-12-01): tmux session backend: sessions table (migration v4), dedicated tmux server, start/end/rename, pane-died/session-closed/reconciliation exit detection, attach command and capture-pane
- 004-projects-and-workspaces (2026-12-01): Projects and workspaces: project tree, canvas of workspace frames, default harness inheritance
- 003-harness-profiles (2026-12-01): Harness profiles: built-in and user profiles, path and version detection, minimum-version checks, Settings > Harnesses
- 002-packaging-and-signing (2026-12-01): Packaging: macOS ad-hoc signed and Linux builds (Linux WiP), packed-app PTY smoke and CI checks
- 001-app-foundation (2026-12-01): App foundation: Electron main and React renderer, typed IPC bridge, SQLite with migrations, login-shell environment, single instance
