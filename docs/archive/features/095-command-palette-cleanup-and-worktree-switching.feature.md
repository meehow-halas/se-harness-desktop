---
id: 095-command-palette-cleanup-and-worktree-switching
title: Command palette cleanup and worktree switching
status: done
type: feature
depends: []
relates: [018-keyboard-shortcuts, 022-global-search-in-the-command-palette, 025-ux-quick-wins-palette-status-counts-empty-states, 061-feature-worktree-view-files-changes]
tracker:
ui: true
---

# Command palette cleanup and worktree switching

## Abstract

The command palette lists actions that nobody needs to run from it, shows unavailable actions, and with an empty query lists every workspace and project. This task trims it to what speeds up daily work and lets the user switch the worktree of the open session from the palette, which today is possible only in the side pane. It is for software engineers who move between sessions and worktrees many times a day.

## Requirements

**Removed actions**

- The palette no longer lists: Next session, Previous session, Next session needing input, Zoom in, Zoom out, Reset zoom to 100%, Back to canvas.
- "Quit SE Harness" is not listed on macOS. It stays on Linux, which has no menu bar.
- Only palette entries are removed. Shortcuts, the macOS menu, the shortcut list, buttons and tooltips keep working as before.

**Availability and Archive session**

- An action that cannot run now is not listed. The palette shows no disabled rows and no "Select a workspace first" text. (Today every disabled action gets that text, whatever the real reason.) The shortcut list keeps its "Select a workspace first" note on New session.
- "Archive session" is listed only for a typed query, last in its group, and still opens its confirmation.

**Empty query**

- Workspace and project rows are not listed; they appear once the user types.
- With a session open, group order is: Needs input; actions for the current session (New session, New session..., Open shell, Browse files, Browse artifacts, Show review notes, each only when available); Recent sessions (with "Show all sessions" as today); the other actions (Settings, Keyboard shortcuts, Quit on Linux).
- Without an open session, the order is: Needs input, Recent sessions, Actions.
- A typed query keeps today's matching and ranking.

**Worktrees group**

- Present only when a session is open, its view has a side pane (not a lost session) and its repository has at least two available worktrees. A missing worktree is not listed.
- Shown only for a typed query. A row matches by branch name (or the short head shown when detached) and by the worktree's folder name, not by the full path.
- The worktree that Files and Changes show now is marked as such.
- Activating a row (Enter or click) closes the palette and selects that worktree for the session's Files, Changes and side-pane Terminal. The session, its harness, its directory and its running shell are not changed (as in 061).
- After the choice: if the side pane is shown with Terminal, Files or Changes, it stays on that kind. If it is hidden (only the agent terminal is visible) or shows Worktrees or Artifacts, it shows Changes. Focus goes to the pane's content and the chosen worktree is announced.
- Choosing the session's own worktree returns all three views to the session directory.
- Reading the worktree list does not delay the other results. No repository or no git: no group. A failed read shows the palette's existing error with Retry and the other results stay usable.
- A worktree that disappeared after it was listed is handled as in 061 ("Worktree not available", back to the session directory).

**Kept**

- One field and one flat grouped list: no submenus, no prefixes.

**Out of scope:** actions for Changes, Worktrees or full/split mode; inserting comments; Restart harness; Resume; Commit and Push; workspace management; Settings tabs; terminal search; opening a file by name.

## Acceptance criteria

- On either platform, neither an empty nor a typed query lists Next session, Previous session, Next session needing input, Zoom in, Zoom out, Reset zoom to 100% or Back to canvas; their shortcuts and macOS menu items still work.
- "Quit SE Harness" is listed on Linux and absent on macOS.
- On the canvas, Show review notes is not listed; in an open session, Fit all is not listed; with no current workspace, New session and New session... are not listed. No row is disabled and no row reads "Select a workspace first".
- "Archive session" is absent with an empty query; typing "arch" in an open session lists it last in its group and Enter opens the confirmation. It is absent on the canvas.
- With an empty query no workspace or project row is listed; typing part of a name lists it as before.
- With a session open and an empty query the groups follow the order in Requirements; without one they are Needs input, Recent sessions, Actions.
- In a session of a repository with two or more worktrees, typing part of a branch and pressing Enter switches Files, Changes and the side-pane Terminal to that worktree, when no session, workspace or project matches the typed text as well or better; the session record and its running shell are unchanged.
- Starting with the side pane hidden, on Worktrees or on Artifacts, the choice opens Changes; starting on Terminal, Files or Changes it keeps that kind. Focus is in the pane.
- Choosing the session's own worktree removes the foreign-worktree note from Files and Changes.
- No Worktrees group: with an empty query, on the canvas, in a lost session, outside a repository, or with only one available worktree. A missing worktree is never a row.
- Typing a project name does not list worktrees only because their full path contains it.
- While the worktree list is being read, or after it failed, sessions and actions can be found and run.
- UX: with a session open and an empty query, the group of current-session actions is headed "This session" and the last group "Actions".
- UX: with an empty query the highlighted row follows the preselection order, the open session skipped while another session row exists; while sessions are loading or failed to load nothing is highlighted and Enter does nothing; Cmd/Ctrl+K then Enter never creates a session when a session exists.
- UX: a worktree row shows the branch (or "detached <short head>") and the folder name; the shown worktree has the chip "shown", the session's own one the chip "current", and both words are in the row's accessible name.
- UX: typing "shown" or "current" does not list a worktree because of its chip.
- UX: rows that appear after the palette opens do not move a highlight that is on an item.
- UX: while the worktree list is being read and nothing else matches, the palette shows loading rows and no "No results" text.
- UX: Retry after a failed worktree read reads the list again.
- UX: after a worktree is chosen, "Showing worktree <branch or short head>" is announced once.
- UX: the highlighted row is visible when the palette opens.
- UX: with a long branch and folder name both are truncated, the chips stay whole, and every worktree row shows its own folder.
- UX: a failed worktree read shows no message while the query is empty.
- UX: after a choice, focus is on the pane's content, or on the selected pane tab while there is no content; it is never lost to the page body.

## Architectural decisions

- Flat list with groups, no submenu or prefix syntax (user decision): one habit, type and press Enter.
- Removed entries are the ones faster by shortcut or pointing at the current view; the shortcuts and menu stay the way to run them.
- Hide instead of disable: a palette is for running things, and the single disabled text was wrong for most actions.
- Worktree switching reuses 061's view selection and its main-process validation; no new IPC and no new worktree state. The palette only changes what is viewed, never the agent's directory.
- Changes is the fallback kind because the usual reason to jump to another worktree is to see what changed there.
- Deliberate changes to done tasks: 018 (palette action list, the "Select a workspace first" row in the palette, Quit in the palette on macOS) and 025 (empty-query groups: no Workspaces or Projects, session actions above Recent sessions).
- No new dependency. User guide (`docs/guide/keyboard-shortcuts.md`) matches the new palette content.

## UX/UI decisions

- Empty query, open session: the top group is headed "This session"; Settings, Keyboard shortcuts and Quit stay under "Actions". Without a session and for a typed query there is one "Actions" group.
- Preselection (empty query): first Needs input row that is not the open session, else first Recent sessions row that is not the open session, else the open session's row, else the first row. Group order is unchanged. While the sessions are being read, or when that read failed, an empty query highlights nothing and Enter does nothing; Down and Up start from the first and last row. When the sessions arrive the preselection applies, unless the user has already moved the highlight (arrow key or mouse), which then stays on the same item.
- The highlighted row is scrolled into view when the palette opens and whenever the highlight or the rows above it change.
- Worktrees group heading: "Worktrees". Row: branch as the name (detached: "detached <short head>"), folder name as the muted context; no chord, no icon.
- Marks use the chip of the Worktrees pane (`.chip`): "shown" on the worktree Files and Changes show, "current" (the pane's existing word) on the session's own worktree, both on one row when they are the same. Chip words are not matched by the query.
- The accessible name of a worktree row holds branch, folder and marks. A long branch or folder name is cut with an ellipsis: the folder takes at most 40% of the row, the chips never shrink, and a tooltip holds the full branch and folder. Worktree rows are not collapsed under a shared folder sub-heading; each shows its own folder.
- Typed query: ranking as today. Group order on a tie: Needs input, Sessions, Worktrees, Workspaces, Projects, Actions; Archived sessions always last. So a session that matches as well as a worktree, or better, is the one Enter opens: intended.
- Late rows (sessions, archived sessions, worktrees): the highlighted row stays the same item. While the worktree list is being read and nothing else matches, show the existing loading rows (`src/renderer/projects/CommandPalette.tsx:116-122`), not "No results".
- Failed worktree read: the existing message with Retry (`src/renderer/projects/CommandPalette.tsx:123-130`), only for a typed query, since the group is never shown without one; Retry reads the worktrees again too.
- After a choice the only announcement is "Showing worktree <branch>", for a detached worktree "Showing worktree <short head>" (as `src/renderer/worktrees/WorktreeSelect.tsx:95`); no extra "<pane> opened". The pane opens in the mode (split or full) that opening it uses today (`openShell` in `src/renderer/projects/ProjectsView.tsx`).
- Focus after a choice goes to the chosen worktree's content: the first Files row, the first changed file, or the shell terminal. While that is not there yet, or the view is empty or failed, focus is on the selected pane tab, and moves to the content when it appears only if focus is still on the tab (as Changes does, `src/renderer/changes/listFocus.ts:27-52`).
- Choosing the already shown worktree follows the same rules (pane, focus, announcement).
- All new text goes through `src/renderer/projects/strings.ts`.
