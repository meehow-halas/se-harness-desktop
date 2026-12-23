---
id: 102-feature-search-seh-tasks-in-the-command-palette
title: Search seh tasks in the command palette
status: todo
type: feature
depends: [095-command-palette-cleanup-and-worktree-switching, 099-feature-tasks-tab-for-seh-projects]
relates: [101-feature-tracker-only-task-content-in-the-tasks-tab]
tracker:
ui: true
---

# Search seh tasks in the command palette

## Abstract

With the Tasks tab (099) a task is still found by opening the tab first. This task lets the user type a task's number, key or title in the command palette and go straight to it. It is for software engineers who work with seh.

## Requirements

- A "Tasks" group, for a typed query only. A row matches by task key and title, and by the tracker key held locally.
- Scope: the seh project of the open session, else of the current workspace, else of the selected project (099's seh directory). Outside a seh directory, and in a session without a side pane, there is no group.
- Done and archived tasks are not listed; they stay findable in the tab. Tasks with an unknown or missing status, or a status kept in a tracker and not known to the app, are listed.
- One row per task; for a task with a worktree copy, title and status come from that copy, as in the tab.
- The group is below all other results and above "Archived sessions" only, whatever the match score.
- Enter or click closes the palette and opens the Tasks tab with the task selected and focus on its row; its status group is opened, and a tab search text that hides the task is cleared. In a session a second Enter inserts its prompt (099).
- A task that is gone by then: the tab shows "This task was removed."
- The list is read when the palette opens, also when the tab was never opened, and does not delay other results. Late rows do not move the highlight; while it is read and nothing else matches, the palette shows its loading rows; a failed read shows the existing error with Retry and the rest stays usable (as the Worktrees group, 095).
- The palette never calls a tracker or starts a seh script. Where 101 is built: remembered keys are listed too, with the title when the app already holds it.

**Out of scope:** Run it, Do it, Check it, "Insert prompt", refresh, tracker actions and consent.

## Acceptance criteria

- Typing a task number or a word of its title lists it under "Tasks"; an empty query lists no tasks.
- With a session "Run 099 ..." and task 099 both matching "099", the session is highlighted first; a task titled "Settings ..." stays below the Settings action.
- Done and archived tasks are not listed, with status strings that differ from the defaults.
- Enter shows the Tasks tab with that task selected and its row focused, also from a collapsed group and with a search text in the tab; in a session the next Enter inserts the prompt path.
- The scope follows session, then workspace, then project; no group outside a seh directory.
- With the tab never opened the tasks are found; while they are read, or after a failed read, sessions and actions can be run.
- Using the palette starts no script and changes no file.
- UX: a task row shows the title, then the muted key, then the chips.
- UX: with a long files basename, "status in Azure DevOps", "worktree" and a tracker key chip together, the title keeps at least 35% of the row width; the key is truncated before the status chip, and the status chip before the title goes below that width.
- UX: the tooltip holds the key, the title and the status chip text; without a title it has no empty part or double dash.
- UX: a task without a readable title shows the key alone.
- UX: each task row has exactly one status chip, including "no status", an unknown raw string and "status in <Jira|Azure DevOps>"; an unreadable spec shows "spec unreadable" instead; "worktree" and a differing tracker key have their own chips.
- UX: typing a status string that is in no key, title or tracker key lists no task.
- UX: task rows are ordered start of key, title or tracker key; then start of a word in them, "-" included; then other; equal ones by key, descending and numeric-aware.
- UX: the accessible name of a task row holds the title, the key and the full chip texts.
- UX: with one task folder unreadable, the other tasks are listed together with the error and Retry; with the config unreadable, no task is listed and the error and Retry show.
- UX: Retry reads both the task list and the worktree list again.
- UX: for an empty query neither a task loading row nor a task error is shown.
- UX: after picking a removed task the tab shows "This task was removed.", it is announced, and focus is inside the Tasks pane.
- UX: where 101 is built, a task with a tracker-kept status not held by the app shows "status not read", and a by-key task without local documents shows "by key".

## Architectural decisions

- Always last among live results. Why: ranking puts name-start matches first, so "099" would pick the task over its session, and a title could beat an action.
- Reuses 099's task reading. Why: one definition of a task, its status and its scope.
- No new dependency. No existing behaviour, config key or public contract is removed or changed incompatibly.

## UX/UI decisions

- Row: title, then the key muted, then the chips. When space runs out, the key truncates first, down to 6 characters; then the status chip, down to 8 characters; then the title, which always keeps at least 35% of the row width. The status chip is never wider than 22 characters; other chips do not truncate. This needs its own row layout: the Worktrees row squeezes the name first. Why: the title identifies the task, and a files basename still shows its number.
- Tooltip: "<key> — <title> — <status chip text>"; without a readable title "<key> — <status chip text>". Why: all three can be truncated.
- Chips: one status chip with the status string (unknown: the raw string; missing: "no status"; kept in a tracker: "status in <Jira|Azure DevOps>"); for an unreadable spec, "spec unreadable" is shown in its place. Then "worktree", and the tracker key when it differs from the key. No icon, chord or project name. Why: the palette has no status groups, and a matched tracker key must be visible.
- Status text is not matched: "todo" lists no task by itself. Why: the spec matches key, title and tracker key.
- Inside the group, by the first typed word: rows where the key, title or tracker key starts with it, then rows where a word of one of them starts with it (words are split on spaces, "/" and "-"), then the rest; ties by key, numeric-aware, descending, as in the tab. The "-" split is for task rows only. All matches are listed, no cap. Why: keys are hyphenated; done and archived tasks are left out, so the list stays short.
- Picking a row: no toast; the focused task row is read out. If the task is gone, "This task was removed." is shown and announced, and focus goes where the Tasks chord puts it without a selection.
- States: loading and failure reuse the Worktrees lines and Retry, shown only for a typed query; Retry reads the task list and the worktree list again. One unreadable task folder: tasks from the others are listed with the error line. Unreadable config: no task rows; the error line shows, and "No results for ..." stays under it when nothing else matches. Why: without statuses a done task could be listed.
- Where 101 is built: the status chip is what the tab's row holds: the status string or the tracker's unmapped name, "reading status…" while being read, "status not read" otherwise (this replaces "status in <Jira|Azure DevOps>"). Every task opened by key with no local documents also has "by key", with or without a title; without a title it shows the key alone.
- Accessibility and reuse: existing palette row, chips, loading rows and Retry; the option name is title, key and the full chip texts; chips are text; all text goes through `STRINGS`.
