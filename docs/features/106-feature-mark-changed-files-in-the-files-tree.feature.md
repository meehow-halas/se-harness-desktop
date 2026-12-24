---
id: 106-feature-mark-changed-files-in-the-files-tree
title: Mark changed files in the Files tree
status: todo
type: feature
depends: []
relates: [031-browse-project-workspace-and-session-files-in-the-side-pane, 050-feature-session-changes-tab, 061-feature-worktree-view-files-changes, 062-feature-session-view-state-files-changes, 104-feature-choose-what-changes-compares-with]
tracker:
ui: true
---

# Mark changed files in the Files tree

## Abstract

The Files tree shows every file the same way, so the user must switch to Changes to learn what was modified. This task marks the changed files in the tree with the same letter chips as Changes, and shows on each folder how many changes it holds. It is for engineers browsing the files an agent worked on.

## Requirements

### Which files

- In a session, the marked files are the ones the Changes tab lists for that session and worktree, with the same letters, in the comparison chosen there (default: Uncommitted).
- A workspace or project Files panel has no comparison choice: it always shows uncommitted changes.
- When the chosen branch or commit no longer exists, Files marks by the same replacement Changes would use. Files does not save the replacement and shows no notice: Changes still does both when it is next opened.
- When the comparison has no list (no commits yet, no base, no common history), nothing is marked.
- The Files root can be a subfolder of the repository, or reached through a symbolic link. Marks land on the right rows in both cases; changes outside the root are neither shown nor counted.

### File rows

- A changed file's row has the square letter chip used in Changes: M, A, R, U or C. A renamed file is marked at its new path only.
- A deleted file has no row and none is added. If a file the comparison lists as deleted does exist on disk (for example deleted in the shown commit and added again later), its row has the D chip.
- The tooltip gives the status and the comparison, for example `Modified (vs origin/dev)`. The file name stays available as a tooltip.

### Folder rows

- A folder row, expanded or collapsed, has a chip with the number of changes inside it at any depth. A folder with none has no chip.
- The number includes deleted files and files hidden by the hidden-files setting, so it agrees with Changes. The tooltip gives the deleted ones separately and names the comparison, for example `3 changed, 1 deleted`: 4 changes, the chip shows 4.
- A change git reports for the folder itself (a submodule, or an untracked nested repository) counts as one change of that folder.

### Refresh

- Marks refresh at the pace of Changes: every 2 s, every 6 s when the window is not focused, on window focus, and not while the window is hidden. The panel's Refresh button refreshes them too.
- Nothing is read when no Files panel is open. Reads for one panel never overlap.
- The tree never waits for the marks: it loads, expands and previews as today, and the marks appear when they are ready. Marks of another scope, worktree or comparison are never shown.
- A refresh changes no selection, focus, expansion, scroll position or preview.

### No marks

- With no repository, no git, or a git error, the tree has no marks and shows no message about it. A mark from an earlier read does not stay after a failed one.

### Accessibility

- A marked row's accessible name includes its status (file) or its number of changes (folder), next to the existing "symbolic link" and "ignored by git" parts. Periodic refreshes announce nothing.

### Documentation

- `docs/guide/files.md` describes the marks, which comparison they follow, and the folder number.

### Out of scope

- A filter showing only changed files, and a jump from a Files row to its diff in Changes.

## Acceptance criteria

- With one modified, one staged new, one renamed, one untracked and one conflicted file, their rows show M, A, R, U and C, the same letters Changes shows.
- After choosing All changes against a base in Changes, a file changed only in a commit of the branch is marked in that session's Files; with Uncommitted it is not. Another session, and another worktree of the same session, keep their own comparison.
- With a single commit chosen in Changes, exactly the files of that commit are marked, and the working tree's other changes are not.
- A workspace or project Files panel marks uncommitted changes only, whatever a session chose.
- With a stored comparison whose branch is gone, Files marks uncommitted changes, the stored choice is unchanged, and opening Changes afterwards still shows its notice.
- A folder with 3 modified files and 1 deleted file at different depths shows 4, its tooltip says 3 changed and 1 deleted, and its parent counts them too. A folder whose name is a prefix of another (`src`, `src-old`) does not count the other's changes.
- With the Files root in a subfolder of the repository, and with a root reached through a symbolic link, the right rows are marked and changes outside the root are not counted. Paths with spaces and non-ASCII characters are marked.
- A commit made outside the app removes the marks from Uncommitted within the refresh interval, with no folder expanded or collapsed.
- After the Files panel is closed, no further reads are made.
- Outside a repository, and when git fails, including after marks were shown, the tree has no marks and no message, and it still lists, expands and previews files.
- The read for the marks returns no line counts and does not open the content of untracked files.
- Selection, focus, expansion and preview are the same before and after a refresh that changes the marks.
- The accessible name of a marked file row holds its status, and that of a marked folder row its number of changes.
- The rows of the Tasks tab and of Artifacts look and behave as before.
- UX: a changed file row shows a square letter chip, and a folder with changes a pill chip with the number, both at the right edge of the row.
- UX: with a long name in a narrow pane and at a deep level, the name is truncated, the chip is whole and the row height equals that of an unmarked row.
- UX: when the indentation makes a row wider than the pane, the chip is still visible at the pane's right edge, both before and after the tree is scrolled horizontally.
- UX: chips have the same colours for every letter, names are not coloured, and on a hovered or selected row the chip has the fill `--color-chip-bg-on-row` and the text `--color-fg`.
- UX: hovering a file chip shows `<status> (<comparison>)`, hovering a folder chip `<n> changed, <m> deleted (<comparison>)` without zero parts, and hovering the name shows the file name.
- UX: the accessible name ends with the lowercase status (file) or `1 change` / `<n> changes` (folder), after "symbolic link" and "ignored by git".
- UX: a chip adds no focus stop, and clicking it does what clicking the row does.
- UX: while marks are read, and when there are none, the tree shows no spinner, placeholder or message for them.

## Architectural decisions

- A separate light read in `src/main/changes/`, not the full Changes read: that one counts lines and reads every untracked file, which is too much to repeat for a tree that needs only a path and a letter.
- The light read and the Changes read share the listing and comparison rules, so the two tabs cannot disagree on which files changed or on their letters.
- Paths are made relative to the real path of the Files root in the main process, because git reports a resolved top-level and only the main process can resolve links.
- The reads go through the existing per-folder git queue, so they do not run alongside a commit from the app.
- Polling, not the folder watchers: watchers cover only expanded folders and do not notice a commit.
- The comparison is read from the existing store of 104 and never written by Files, so Changes stays its only owner and its notice is not lost.
- Folder numbers are computed from the whole list, not from the loaded rows, because collapsed folders are not read.
- No new dependency, setting or stored data. No existing behaviour, config or contract is removed or changed incompatibly.

## UX/UI decisions

- Chips sit at the right edge of the Files tree row (an automatic start margin, because the name does not grow), so they form one column to scan and do not move names when they appear. The name truncates first; the chip is never cut. Row height and indentation do not change.
- The chip is always visible at the panel's right edge, also in a narrow pane with a deeply nested file and when the tree is scrolled horizontally. Where the row is wider than the pane, the chip stays over the end of the row's visible content, with its own opaque fill.
- File: the square letter chip (`.chip .chip--square`) as in Changes. Folder: the pill chip (`.chip`) with the full number, no cap. The shape tells a letter from a count.
- Chips are neutral, as in Changes: no colour per status, no coloured names, no new tokens. On a hovered or selected tree row they take the lighter chip fill with full-strength text. An ignored row keeps its muted name and has the same chip.
- The lighter-fill rule is scoped by a class that only Files tree rows have, because Tasks and Artifacts share both `.files-row` and `.files-tree`.
- The chip is not a control: no focus stop and no own click. A click, double-click, drag or context menu on it acts on the row.
- File chip tooltip: `<status> (<comparison>)`, with the status words of Changes and the comparison words of its Compare trigger: `Modified (Uncommitted)`, `Added (vs origin/dev)`, `Renamed (Commit a1b2c3d: <subject>)`. The comparison is the one actually shown, also after a replacement.
- Folder chip tooltip: `3 changed, 1 deleted (vs origin/dev)`. A zero part is left out. "changed" counts every letter except D.
- The rest of the row keeps the file name as its tooltip.
- Accessible name: the status or count is the last suffix, in the style of the existing ones: `a.ts, ignored by git, modified`; `src, 4 changes`; `lib, 1 change`. The chip itself is hidden from assistive technology, so nothing is read twice.
- No loading, empty or error presentation: no spinner, placeholder or "no changes" text. Marks stay while a refresh of the same comparison runs, and go at once when the scope, worktree or comparison changes.
- Loading, error and empty rows of the tree have no chip.
- New user-visible text goes through `STRINGS`.
