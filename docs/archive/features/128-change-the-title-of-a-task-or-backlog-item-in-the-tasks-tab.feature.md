---
id: 128-change-the-title-of-a-task-or-backlog-item-in-the-tasks-tab
title: Change the title of a task or backlog item in the Tasks tab
status: done
type: feature
depends: []
relates: [099-feature-tasks-tab-for-seh-projects, 101-feature-tracker-only-task-content-in-the-tasks-tab, 111-feature-tasks-tab-for-the-projects-of-a-seh-directory, 115-feature-show-parked-backlog-items-in-the-tasks-tab, 117-show-task-numbers-titles-and-file-paths-in-the-tasks-tree]
tracker:
ui: true
---

# Change the title of a task or backlog item in the Tasks tab

## Abstract

A title that no longer fits can today be changed only by editing the file outside the Tasks tab. The preview of a task or backlog item gets a way to change it. The app writes the new title to the file, and the preview and the list show it at once. For engineers who manage tasks in the side pane.

## Requirements

Where

- The title is changed from the head of the preview, for a selected task and a selected backlog item. The list has no edit action.
- It works in session, workspace and project views, in a seh directory, with and without seh, and for every status, also archived.
- The file is the one the preview shows: a task's spec (from its worktree when the task is read from there), or the backlog item's file.
- Not available, with the reason shown: the spec is kept in the tracker (also with a local stub), there is no spec file, or the file cannot be read. A task opened only by its tracker key counts as kept in the tracker.

What is written

- Only the value of `title` in the front matter changes. A missing `title` line is added; a file without front matter gets one that holds only `title`.
- The first level-1 heading of the body also changes when its text equals the old title. Any other heading stays.
- Everything else stays byte for byte: other fields, a comment on the title line, line endings, byte order mark, file mode.
- A title is one line, trimmed and not empty; pasted line breaks become spaces. Any other text is allowed, is written as valid YAML and reads back exactly as typed.
- An unchanged title writes nothing.
- File names, the task key, `id`, branch, worktree, `depends` / `relates`, session names, the log and the tracker item do not change. The app makes no commit.

Safety

- The file is read again just before writing. If its title is no longer the one the edit started from, nothing is written and the user is told; the typed text is kept.
- Refused with a reason: front matter that is not closed, a title over several lines, a file that is not UTF-8 text or is over the preview size limit, a symbolic link, and a path that is not a listed spec or backlog item.
- A failed write leaves the old file whole and keeps the typed text.

After saving

- The preview head, the shown document and the list row show the new title without a manual refresh and without waiting for the file watcher. Other open views of the project follow as after any file change.
- The task or item stays selected, also when sorting by Name moves its row or the search no longer matches it.
- Selecting something else, or a refresh, during an edit never writes the title to another file.

Documentation

- `docs/guide/se-harness.md` describes the action, what it changes and when it is not available.

Out of scope

- Renaming files or keys, writing to a tracker, editing other fields, creating or deleting tasks and items.

## Acceptance criteria

1. Changing a task's title changes `title` in its spec; the preview head, the document and the list row show it without a refresh, also when no watcher event arrives.
2. The same holds for a backlog item, from the project's backlog and from the shared one of a seh directory.
3. For a task read from its worktree, the worktree's spec changes and the copy in the main checkout does not.
4. A heading equal to the old title changes with it, also when the front matter value is quoted; a different heading stays.
5. Apart from these lines the file is byte for byte the same, with LF and CRLF, a byte order mark and a comment on the title line.
6. Titles with `: `, ` #`, both quote kinds, a backslash, a leading `[`, `-` or `@`, only digits, `true` and non-ASCII letters are valid YAML strings and are shown exactly as typed.
7. A file without a `title` line and one without front matter get the title; the rest of the file stays.
8. An empty title cannot be saved; an unchanged one writes nothing.
9. When the title changed on disk after the edit started, nothing is written, the user is told and the typed text stays. A change elsewhere in the file is kept and the title is saved.
10. Each refused file of *Safety* is unchanged and the reason is shown. A path outside the listed specs and backlog items is refused by the main process, also a prompt or log.
11. A failed write leaves the old content and the typed text.
12. A task whose spec is in the tracker, one opened by key and one without a spec file cannot be edited and say why. No tracker command runs.
13. File names, key, branch, session links and the log are the same after a change, and git gets no new commit.
14. After saving, the same task or item is selected, also when sorting or a search moves or hides its row.
15. Selecting another task during an edit writes nothing to that task.
16. UX: The preview head of a task and of a backlog item has a "Change title" button reachable by keyboard; the list has no edit action.
17. UX: For a spec kept in the tracker or a missing spec file the button is focusable, does nothing, and its tooltip and accessible description give the reason. A refused or unreadable file opens the dialog with the reason and no field or Save.
18. UX: The dialog opens with the "Title" field focused and its text selected; Enter saves, Esc and Cancel write nothing.
19. UX: With a blank field Save is disabled; "Enter a title." shows once the user has edited the field to blank, not on opening.
20. UX: A failed, refused or stale save keeps the dialog open with the typed text and a banner announced as an alert; after a failure Save reads "Try again"; after a stale save the banner names the current title (or says it was removed) and a second Save writes the typed one.
21. UX: While saving, the dialog cannot be submitted twice or closed by Cancel, the close button, Esc or an outside click.
22. UX: After the dialog closes, focus is on "Change title" of the same file, else on the selected row, else in the search field, never on the body; "Title changed" is announced politely after each save that wrote.
23. UX: With sorting by Name the selected row is in view after a save.
24. UX: With a long title in a narrow pane the title is truncated and "Change title" stays on its line.

## Gates

- G1 command: Tests with real files prove that a changed title is written to the right file, leaves all other bytes unchanged apart from a matching heading, reads back exactly, and that a stale or refused edit writes nothing.

## Architectural decisions

- File names stay. The basename is the task key: prompt, log, branch, worktree, `depends` and session links use it, and sessions of a backlog item are linked by path. The list already shows titles.
- This is the one write of the Tasks tab to project files, an exception to the read-only rule of task 099. The main process accepts only a listed spec or backlog item, and only a title.
- The title text is replaced in place, not by parsing and serialising the YAML, so the user's formatting and comments stay.
- The file is replaced as a whole, so a reader or a crash never sees half of it.
- No edit for a spec kept in the tracker: a title changed only in the local stub would differ from the item, and the app does not write to trackers.
- A matching heading follows the title because the seh template repeats the title there.

## UX/UI decisions

- Entry: an icon button "Change title" (`edit` icon, tooltip) right after the title in the preview head, for a task and a backlog item. No list action, menu entry or shortcut. The title truncates with its tooltip and the button stays on the same line right after it, before the worktree label of a task.
- Unavailable: the button stays visible, soft-disabled, only where no file read is needed to know it; the reason is its tooltip and accessible description: "The title is kept in <tracker>" or "There is no spec file". The head gets no extra line.
- Editor: a dialog "Change title", opened at once; the file is read then. While reading: a status line "Reading the file…", no field, Save disabled, focus on Cancel. Then one field "Title", focused with its text selected, holding the file's `title` (empty when the file has none, never a fallback title). Hint: "Changes <full file path>. File names stay." Cancel on the left, Save on the right; Enter saves; Esc cancels. A dialog, not an inline edit: it is the app's rename pattern, errors have a fixed place and the narrow side pane does not move.
- Refused or unreadable file (at opening): the dialog shows the error banner, no field and no Save; Cancel and close work.
- Validation: a blank field has Save disabled; "Enter a title." shows only after the user has edited the field. Pasted line breaks show as spaces. Saving an unchanged title closes the dialog, writes nothing and announces nothing.
- Saving: Save reads "Saving…"; Cancel, close, Esc and outside click do nothing; after a failure Save reads "Try again".
- Errors: an error banner in the dialog, "Could not change the title. <reason>"; typed text stays. Reasons: "The front matter is not closed.", "The title spans more than one line.", "The file is not UTF-8 text.", "The file is too large.", "The file is a symbolic link.", "The file is no longer listed."; for a failed read or write, the system's reason.
- Changed on disk: "The title was changed to "<current>" outside this dialog. Nothing was saved. Save again to replace it."; with no title left on disk: "The title was removed outside this dialog. Nothing was saved. Save again to add it." Save keeps reading "Save"; the next press starts from the file as read now.
- Success: the dialog closes; the panel's polite status says "Title changed", every time. No toast (knowing exception to ux-conventions: the result is visible).
- Focus after closing: "Change title" if the preview still shows the same file, else the selected list row, else the search field.
- List: a selected row moved by sorting by Name is scrolled into view. A row the search no longer matches is hidden; the search is not cleared and the preview stays.
- The dialog belongs to the file it was opened for: it stays open when that preview goes away, a refresh neither retargets it nor replaces the typed text. If the Tasks tab itself goes away, it closes and writes nothing.
