---
id: 099-feature-tasks-tab-for-seh-projects
title: Tasks tab for seh projects
status: done
type: feature
depends: [095-command-palette-cleanup-and-worktree-switching]
relates: [031-browse-project-workspace-and-session-files-in-the-side-pane, 032-preview-files-in-the-side-pane, 059-feature-session-review-notes-files, 061-feature-worktree-view-files-changes, 079-feature-focus-aware-side-pane-shortcuts, 083-feature-browse-artifacts-from-project-and-workspace-menus-and-palette]
tracker:
ui: true
---

# Tasks tab for seh projects

## Abstract

Projects that use SE Harness (seh) keep each task as a spec, a prompt and a log in three directories. Today users hunt for these files in the Files tab and drag the prompt onto a session. This task adds a "Tasks" tab to the side pane that lists the tasks with their status, shows their documents, and inserts a task's prompt into the session. It is for software engineers who work with seh.

It is the first of three tasks. Running seh skills from the tab (with modes and automatic session naming) and reading content or status kept only in Jira / Azure DevOps are later tasks.

## Requirements

**Where it appears**
- A "Tasks" tab in the side pane of session, workspace and project views.
- Shown only for a seh directory: `harness.config.json` is in the directory of that view or in a directory above it, up to the root of its git repository; the nearest one counts. Outside a git repository only the directory itself counts. Session, workspace and project are each checked on their own directory. A multi-project seh workspace root (`seh.workspace.json`) is out of scope.
- In a subdirectory of a seh project the tab shows the whole project's tasks: config and task directories are those of the directory that holds `harness.config.json`.
- When seh is set up later, the tab appears by itself, without an app restart.
- A side pane layout that names Tasks (taken over by a new session, 091, or restored from storage) shows Terminal where the directory is not a seh directory, with no error and no message.

**Keyboard shortcut**
- Cmd+Shift+X on macOS, Ctrl+Shift+X on Linux, with the same behaviour as the Files and Artifacts chords: in a session view (show, move focus, hide, per the focus region), in a project or workspace pane, and on the canvas with a project or workspace selected.
- Outside a seh directory the chord opens nothing and a short message says why.
- The chord is in the shortcut list, the macOS menu, the tab tooltip and `docs/guide/keyboard-shortcuts.md`.

**Command palette**
- The command palette has a "Browse tasks" action, like "Browse files" and "Browse artifacts": its target is the open session, else the current workspace, else the selected project, and it is listed only when that target is in a seh directory.
- It shows Tasks there with focus as the chord gives it, and never hides the pane. The palette row shows no chord, like "Browse files" and "Browse artifacts".
- With an open session it is in the "This session" group (095), after "Browse artifacts", for an empty query too; without one it is in "Actions".

**Task list**
- One entry per task found in `docs/features`, `docs/prompt` and `docs/feature-log` (same basename), with key, title and status.
- Grouped by status in the order todo, in progress, implemented, in review, done, using the strings from `agents.statuses` (`harness.config.json` merged with `harness.config.local.json`). A task whose status matches none of them, or has none, is still listed and marked so.
- Archived tasks (`docs/archive`) are in a separate group, collapsed by default.
- Search by key and title.
- When a task has its own seh git worktree, its files and status come from that worktree, and the entry says so.
- The list and the shown document follow changes on disk without a manual refresh.

**Task details**
- Views: Spec, Prompt, Log, and Tests when `docs/tests/<key>.test.md` exists. Preview behaves as in the Files tab, including review notes in a session.
- A missing document is shown as missing.

**Insert prompt**
- With a session open, one action inserts the path of the task's prompt file into the harness input, the same way "Insert path into session" does: no Enter, focus moves to the harness. The path points at the copy the tab shows.
- Without an open session the action is not offered. Without a prompt file it is disabled and says why.

**Jira / Azure DevOps (hybrid)**
- A task bound to a tracker item shows the item key and a link that opens it in the browser.
- A document or status that lives only in the tracker is shown as kept there, never as missing or empty. The app does not call the tracker.

**Read-only**
- The tab changes no task file, status or config.

## Acceptance criteria

- A directory that is not a seh directory has no Tasks tab; a seh directory has it in session, workspace and project views.
- A session in `my-project/frontend` with the config in `my-project` has the tab with the tasks of `my-project`; a config above the git repository root, or above a directory outside git, is not used.
- Creating `harness.config.json` while the view is open adds the tab without a restart.
- A new session in a non-seh directory opened from a session with Tasks selected, and a stored layout naming Tasks, show Terminal with no error or message.
- Cmd+Shift+X (Linux Ctrl+Shift+X) opens, focuses and hides Tasks as Cmd+Shift+F does for Files, and no character reaches the harness; in a directory without seh it shows the message and opens nothing.
- The shortcut list, the macOS menu and the guide show the chord.
- Tasks appear grouped under the project's own status strings, including non-default ones; a status changed on disk moves the entry without reopening the tab.
- A status overridden in `harness.config.local.json` is the one used.
- A task with only a spec is listed; Prompt and Log are shown as missing and insert is disabled with a reason.
- Archived tasks appear only in the collapsed archive group.
- Search narrows the list by key or by a word of the title.
- A task with a seh worktree shows the worktree's content and status, and insert gives the worktree path.
- Insert puts the quoted prompt path and a trailing space in the harness input and sends nothing.
- A bound task shows its key and link; with `status` or `spec` stored in the tracker it says so.
- Loading, no tasks, and unreadable files or config each have their own state.
- Using the tab leaves the repository unchanged.
- The palette lists "Browse tasks" when its target is in a seh directory (a subdirectory of a seh project too) and not otherwise; in an open session it is under "This session".
- Running it opens Tasks on that target with focus as the chord gives it; with Tasks already shown it stays shown.
- UX: Tasks is the last tab, and the other tabs keep their order.
- UX: the document is left of the list, and the splitter works by pointer and arrow keys.
- UX: `done` and "Archived" start collapsed; each group header shows its count; search opens groups that hold a match and clearing restores them.
- UX: a task from a worktree and a bound task show a text chip; a task with an unknown or missing status is in "No matching status" with a chip that says why.
- UX: the whole list, group open/close, view switch and insert work by keyboard with a visible focus indicator.
- UX: "Insert prompt" is absent without a session, and disabled with the visible text "No prompt file" when the file is missing.
- UX: a missing document and a tracker-stored document show different messages; the tracker one has a link.
- UX: loading, no tasks, no search match, unreadable folders and unreadable config each show their own message; the error states offer "Retry".
- UX: with no task selected the document column shows "Select a task to see its documents".
- UX: with Tests chosen, selecting a task without a test file shows Spec.
- UX: one unreadable file leaves the list in place and shows its error with "Retry" only in that document view.
- UX: in project and workspace views no row menu opens.
- UX: up and down reach group headers, and Enter on a header opens or closes the group.
- UX: a change on disk keeps selection, focus, scroll and open groups.
- UX: the chord in a directory without seh shows the toast and opens nothing.

## Architectural decisions

- A side pane kind next to Files and Artifacts, reusing the file preview, review notes and path insertion. Why: one behaviour for the same actions.
- One new action in the shared shortcut table. Why: matching, the menu and the shortcut list read that table.
- X for the chord. Why: a ticked checkbox "[x]" reads as a task; the letter is free in the app on both platforms, while T, K and S are taken.
- The app reads task files and config itself and runs no `.seh/scripts`. Why: listing must be fast, read-only and free of project code execution.
- The config is looked up from the view directory to the git repository root. Why: sessions often start in a subdirectory of a project; stopping at the repository root keeps another project's config out.
- Status is read-only in the app. Why: seh status changes are guarded by `set-status` and owned by its roles.
- The prompt is inserted as a path, not as file content. Why: same result as dragging the file today.
- No new dependency. No existing behaviour, config key or public contract is removed or changed incompatibly.

## UX/UI decisions

- Tab: "Tasks", last in the strip (session: after Artifacts; project/workspace: Terminal, Files, Artifacts, Tasks). Existing tabs do not move. Hide button "Hide tasks". No new context-menu entry; the command palette has "Browse tasks".
- Layout: the Files/Artifacts split with the same splitter and saved width: document on the left, search and task list on the right.
- List: one collapsible group per status in the spec order, header with status string and count. Empty groups are hidden. "No matching status" group after done. "Archived" last. `done` and "Archived" start collapsed; the open/closed choice, selected task, document view, search text and scroll are kept per view while the app runs.
- Row: key, then title on the same line, truncated with a tooltip holding both; a task with no readable local title shows the key alone. Chips only when needed: "worktree", the tracker item key (omitted when it equals the task key), and in the unmatched group the raw status or "no status". Matched groups do not repeat the status. "Archived" rows carry a chip with their status, "no status" or "status in <Jira|Azure DevOps>". Order: numeric-aware order of the key, descending.
- Search: field labelled "Search tasks", case-insensitive on key and title. While it has text, groups without matches are hidden, the others are open (archive included) and can be closed, and header counts show matches; clearing restores the earlier open state and counts. No match: "No tasks match" in the list column; the document stays. Escape clears the field.
- Document header: key and title (key alone without a title), then "from worktree <branch>" when so, the tracker link "Open <item key>" (external browser) and the insert button, then the view switch Spec | Prompt | Log | Tests. Title and branch truncate with a tooltip; the rest wraps to a new line. The view switch is a tab strip; the previewer header under it is as in Files. Spec is the default; the chosen view is kept when another task is selected. Tests appears only when the file exists: with Tests chosen, a task without it shows Spec and the next task that has it shows Tests again; a test file deleted while shown switches to Spec.
- Nothing selected: the document column shows "Select a task to see its documents". No task is selected on first open. Focus alone, the chord included, selects nothing; a click or an arrow key onto a task row does. "This task was removed." stays until another task is selected. A selected task hidden by search or a closed group stays shown.
- A missing document keeps its view in the switch and shows "No <spec|prompt|log> file for this task". Tracker-stored: "The <spec|prompt|log> is kept in <Jira|Azure DevOps>" with the link. Tracker-stored status: the task sits in the unmatched group with the chip "status in <Jira|Azure DevOps>".
- Insert: a secondary button "Insert prompt" in the document header, session view only. Disabled without a prompt file, with the visible text "No prompt file" next to it. The row context menu holds the same item, disabled with that hint in the same case. Project and workspace views have no row menu. Same result and announcement as "Insert path into session".
- Review notes (session view): the notes bar spans the pane under the split, as in Files. A note on a shown task file opens that task and view; any other note opens where it does from Artifacts (Files tab).
- Keyboard: the list is one Tab stop; Up/Down/Home/End move over group headers and task rows. Landing on a task shows it; landing on a header leaves the document unchanged. On a header, Enter opens or closes the group, Right opens it and then moves to its first task, Left closes it. On a task row, Left moves to its header and Enter inserts the prompt (session, file present). Shift+F10 opens the row menu (session view). The chord focuses the selected row, else the first group header or row, else the search field.
- States, whole pane (no split, search or notes change): "Loading tasks…"; "No tasks yet. Specs in docs/features appear here." with "Refresh"; no task folder readable: the reason with "Retry". Above the list, with the rest usable: one task folder unreadable: its path, the reason and "Retry", tasks from the others stay; config unreadable: "Can't read harness.config.json. <reason>" with "Retry" and a flat list without groups. One unreadable file: the task stays listed (an unreadable spec gives the key as title, the unmatched group and the chip "spec unreadable"); only its view shows "Can't read the <spec|prompt|log|tests> file. <reason>" with "Retry". A missing folder counts as empty, not unreadable.
- Toolbar: one row above the list, in the list column: the search field, then an icon button "Refresh tasks" at the right edge.
- Live updates keep selection, focus, scroll and open groups; a status change moves the row without moving focus elsewhere. A removed selected task shows "This task was removed."
- No seh directory: the chord shows the toast "No harness.config.json in this directory, so there are no tasks." If the file disappears while Tasks is shown, the pane switches to Terminal with the same toast.
- Accessibility and reuse: list is a tree with named groups; chips are text, not color alone; all text goes through `STRINGS`; existing tabs, split, search field, chips, banners and toasts are used.
