---
id: 104-feature-choose-what-changes-compares-with
title: Choose what Changes compares with
status: done
type: feature
depends: []
relates: [050-feature-session-changes-tab, 058-feature-session-review-notes-changes, 060-feature-session-review-notes-gaps, 061-feature-worktree-view-files-changes, 062-feature-session-view-state-files-changes]
tracker:
ui: true
---

# Choose what Changes compares with

## Abstract

The Changes tab always compares the working tree with HEAD and does not say so, and after a commit its list is empty. This task shows what the changes are compared with and lets the user choose: uncommitted changes, everything since the branch left its base, another branch as the base, or one commit. It is for engineers reviewing everything an agent did on a branch, committed or not.

## Requirements

### Reference

The user gave the Changes pane of Claude Code desktop as a model that may be improved on. Its screenshots show:

- One header trigger, "main → dev" (base, arrow, current branch), that opens a menu.
- Menu: "All changes" (checked, "vs main"); "Compare against" (current base, opens a list); "Commits" (a count, opens a list).
- "Compare against" list: a "Search branches" field, the default branch first and marked "default", the current base checked.
- "Commits" list: a "Search commits" field, then subject and short id per row, newest first.

They do not show what picking a commit displays, or any entry for uncommitted changes. Other elements in them ("Large diff" chip, list icon, file icons, row menus) are not part of this task.

### Choosing

- The Changes header has two separate controls: the Worktree select, as today, and under it the comparison trigger. Worktree picks what is viewed (the folder and its branch); the comparison picks what it is compared with.
- The trigger always names the current comparison, for example `vs origin/dev`, and opens the menu. It does not repeat the current branch, which the Worktree select shows.
- Menu choices:
  - **Uncommitted** (default): working tree against HEAD, as today.
  - **All changes**: everything since the branch left its base, with the base named.
  - **Compare against**: a searchable list of the local and remote-tracking branches, the default base first and marked. Picking one makes it the base and shows All changes.
  - **Commits**: a searchable list of the commits in HEAD that the base does not have, newest first, with subject and short id, and their count in the menu. Picking one shows that commit's own changes.
- The choice is kept per session and worktree, survives an app restart, and is removed when the session is permanently deleted. A new session starts with Uncommitted.
- If the chosen branch no longer exists or the chosen commit is no longer in the list, the view returns to Uncommitted and says so.

### Worktree

- Changing the worktree recomputes everything for the new folder: files, default base, commit list and number of uncommitted files.
- Each worktree returns to its own last comparison. Opened for the first time, it shows Uncommitted.
- Commit and Push act in the selected worktree, as today.
- When the selected worktree disappears, the view returns to the session's folder, as today, and to the comparison remembered for that folder.

### What is compared

- All changes compares the working tree with the merge-base of HEAD and the base: commits since the fork point plus staged, unstaged and untracked changes, and not newer commits of the base.
- The default base is the first of these that exists in the repository: `agents.baseBranch` of the seh project (local config override included), the branch `origin/HEAD` points to, `main`, `master`. For a name that exists both locally and on `origin`, `origin/<name>` is used. When none exists, the choices that need a base say why they are unavailable until the user picks a branch.
- A commit is compared with its first parent; the repository's first commit with nothing. Uncommitted changes are not part of it.
- The file list covers added, modified, deleted, renamed, untracked, binary and conflicted files where they apply. Each path appears once, with line counts and diff from the same comparison.
- If a comparison is not possible (no common history, no commits yet), the pane says why and the menu stays usable.
- The empty state names the current comparison.
- No automatic `git fetch`.
- A branch or commit received from the renderer is used only if it is in the list the repository gives.
- The refresh intervals, the 512 KB diff limit, the 20-file Expand all cap and the one-git-call-at-a-time rule per folder stay.

### Actions, notes and Files

- Commit and Commit + Push depend on uncommitted changes only, whatever the comparison. Outside Uncommitted, the commit form states how many files will be committed.
- Push is enabled when the branch has commits its upstream lacks, whatever the comparison and also with a clean working tree. Its other blocking reasons stay. With nothing to push, its reason says so.
- Review notes work in every comparison. A reference whose line numbers do not come from the working tree or HEAD remembers its comparison, and names it in the note's reference and in the inserted text. These are removed lines in All changes and every line in a commit. Its marker shows only in the same comparison.
- References made in a commit are not checked against the file on disk. Opening one outside that commit's view shows the file without jumping to a line.
- In a commit, Show in Files opens the current file. When it no longer exists, the user is told.
- Notes stored before this change, and notes made in Uncommitted, read as today.

### Out of scope

Comparing with the upstream or the session start, changes since a commit, ranges of commits, separate staged and unstaged views, fetching.

## Acceptance criteria

- With no stored choice, the trigger names Uncommitted, and the list, counts and diffs are the same as before this change.
- The header shows the Worktree select and the comparison trigger as two controls. The Worktree select in Files is unchanged.
- On a branch with one committed, one unstaged and one untracked file, All changes lists all three, and each diff is against the fork point.
- A commit added to the base after the fork does not appear in the list or the diffs.
- Default base: a configured `agents.baseBranch` wins over `origin/HEAD`; `origin/<name>` wins over the local `<name>`; a configured branch that does not exist falls through to the next candidate; with no candidate the reason is shown and a branch can still be picked.
- Picking a branch in Compare against shows All changes against that branch's merge-base, and the trigger names it.
- Searching narrows the branch list, and the commit list by subject or id.
- All changes shows a committed rename as one renamed file with its old path, a committed deletion as deleted, and a binary file as the binary placeholder.
- The commit list and count hold exactly the commits in HEAD that the base lacks.
- Picking a commit shows only its own changes: not a later commit's, and not uncommitted ones. A merge commit is shown against its first parent, and the repository's first commit as all added.
- Switching between two worktrees on different branches shows, for each, its own files, default base, commit list and count of uncommitted files.
- With All changes chosen in worktree A and worktree B never opened, switching to B shows Uncommitted, and switching back to A shows All changes against the same base.
- Commit and Push run from a branch or commit comparison change only the selected worktree's branch.
- When the selected worktree is removed, the view shows the session's folder with the comparison last chosen for that folder, and the existing message.
- With only committed changes, All changes lists files while Commit and Commit + Push are disabled as having nothing to commit.
- When uncommitted edits undo a committed change, the file is absent from All changes and Commit is still enabled.
- On a clean tree with one unpushed commit, Push is enabled and pushes it. With no unpushed commits it is disabled with a reason, also when there are uncommitted changes.
- The choice is restored after an app restart. Another session keeps its own choice.
- Permanently deleting a session removes its stored choices for every worktree.
- When the chosen branch is deleted or the chosen commit is dropped by a history rewrite, the next refresh shows Uncommitted and a message.
- Changing the comparison or the worktree never shows a diff from the previous one under the new choice.
- A note on removed lines made against `origin/dev` names `origin/dev` in the inserted text and has no marker in Uncommitted. A note stored before this change loads and reads as before.
- A note made in a commit names the commit in the inserted text, has no marker in other comparisons, and is not marked "code changed" when the file on disk differs.
- A value that is not in the repository's lists, including one that starts with `-`, is rejected and no diff runs with it.
- No comparison runs `git fetch`.
- UX: header row 1 holds only the labelled Worktree select; row 2 holds the comparison trigger, `N files`, the `+N −M` total and the options button at the right edge, with no visible Compare label.
- UX: the total is the sum of the listed files' line counts; with a binary file its tooltip says how many files are not included, and with no counted file there is no total.
- UX: at a 320 px pane row 2 stays on one line: the trigger truncates, then the total is hidden and stays available on the count; the count and options button stay whole.
- UX: the trigger reads `Uncommitted`, `vs <base>` or `Commit <short id>: <subject>`; a long value is truncated and available in full as a tooltip.
- UX: Compare against and Commits open inside the same popover, with a back button and a focused search field.
- UX: the menu marks the active choice with a check; the default branch has a `default` chip and the current base a check.
- UX: a disabled All changes or Commits item shows its reason as visible text.
- UX: each list shows a loading state, a no-match text and an error with Try again.
- UX: the whole choice can be made with the keyboard, including the back button and Try again; Escape steps back one level, then closes and returns focus to the trigger.
- UX: each empty state reads as listed in UX/UI decisions and names the comparison.
- UX: empty Uncommitted on a branch with commits since the base shows Show all changes, which switches to All changes.
- UX: a vanished choice or picked base shows an announced inline notice naming it, with the text for what was shown, and it stays until the next choice.
- UX: outside Uncommitted the commit form states the number of uncommitted files to be committed.
- UX: after a choice, the comparison and the file count are announced to assistive technology.
- UX: on a branch with no commits Uncommitted lists the files as before, and All changes, Compare against and Commits are disabled with `This branch has no commits yet.`
- UX: Show in Files on a gone file shows the Files message that it no longer exists, also with no review notes.
- UX: a picked base is still the base for All changes and Commits after Uncommitted or a commit was chosen.
- UX: while base or counts are loading or failed, level 1 shows no zero count and no `No commits since` reason.
- UX: with no repository or no git, row 2 and its options button are hidden; the trigger is disabled until the first read.
- UX: a note composer open during a comparison change keeps its draft and records the comparison of its selection.
- UX: jumping to a removed-line reference of another comparison opens the file without going to a line.

## Architectural decisions

- Two controls, not one `origin/dev → my-branch` trigger with worktrees in its menu: Files has the same Worktree select, so both tabs stay consistent. The cost is one extra header row.
- Merge-base, not the branch tip: All changes answers "what did this branch change", and the tip would mix in other people's work.
- In Uncommitted and All changes the new side is the working tree, so line numbers match the files on disk. A commit is the one exception, so its notes carry the commit instead of being matched to the disk.
- Uncommitted stays the default and gets its own menu entry, unlike the reference: it is today's behaviour and what Commit acts on.
- The configured seh base comes before `origin/HEAD`, because task branches start from it; in this repository they differ (`dev` and `main`).
- `origin/<name>` before local `<name>`: a local base branch is often behind. The trigger shows the full name, because without a fetch the result is only as fresh as the last fetch.
- Uncommitted state is reported separately from the listed files, because the list no longer equals what a commit would contain.
- The choice is stored in the existing `ui_state` store, not in the in-memory view state of 062, because it must survive a restart.
- `agents.baseBranch` is read through the existing seh config reader, so there is one merge rule for the local override.
- No new dependency.
- Changed existing behaviour: Push no longer depends on uncommitted changes.

## UX/UI decisions

### Header
- Row 1: the `Worktree` label and the Worktree select, full width, nothing else.
- Row 2, the list's toolbar: the comparison trigger at the left; the file count, the total of added and removed lines and the options button (Commit, Push, Commit + Push, Expand all, Collapse all) toward the right, the button at the edge. It has no visible `Compare` label.
- The trigger looks like the Worktree select (compact, chevron) but is only as wide as its text, truncates with an ellipsis and has the full value as tooltip. The foreign-worktree note stays under both rows.
- The count reads `N files` (`1 file`, `0 files`); its tooltip and accessible text keep `N changed files`.
- The total reads `+N −M`, muted like the per-file counts, for the files listed in the current comparison; its accessible text is `N lines added, M removed`. Files without a line count (binary, or not counted) add nothing, and the tooltip then says `N files without a line count are not included.` With no counted file the total is left out.
- Row 2 never wraps. In a narrow pane (320 px) the trigger truncates first, down to about 12 characters; then the total is hidden and moves into the count's tooltip and accessible text. The count and the options button are never truncated.
- Trigger text: `Uncommitted`, `vs <base>`, `Commit <short id>: <subject>`.

### Menu
- One popover, two levels. `Compare against` and `Commits` replace its content with their list instead of opening a side flyout: the side pane is narrow and at the window edge.
- A picked base stays the base for All changes, Commits and Show all changes until another is picked, also while Uncommitted or a commit is shown. It is kept and removed with the choice.
- Level 1: `Uncommitted` (detail: `Working tree vs HEAD · N files`), `All changes` (detail: `vs <base>`), separator, `Compare against` (detail: the base, chevron), `Commits` (count, chevron). A check icon marks the active one; with a commit shown it is on `Commits`.
- A list level has a back button with the list name, a search field that takes focus, and the list, which scrolls at the height of the app's other list popovers and stays inside the window.
- Branch rows: name; a `default` chip on the default base, listed first; a check on the current base.
- Commit rows: subject, short id muted at the right edge; tooltip with both in full; a check on the shown commit.
- Unavailable choices stay visible and disabled with the reason as a visible detail line: `No default branch. Pick one under Compare against.` (All changes and Commits; the `Compare against` detail reads `Not set`); `No commits since <base>` for Commits at a known zero; `This branch has no commits yet.` for All changes, Compare against and Commits.
- Level 1 opens without waiting for data. An unknown base reads `Loading…`, an unknown file or commit count is left out and is never shown as zero. After a failed read the detail reads `Could not read.`, and the list level shows the error with `Try again`.
- File counts use the singular and `no files`: `· 1 file`, `· no files`.
- A list shows loading, no match (`No branches match`, `No commits match`) and error with `Try again`.

### States
- Changing the comparison removes the old list and shows `Loading changes…`. Expanded paths that are still listed stay expanded and reload their diffs.
- Empty: `No uncommitted changes. The working tree matches HEAD.` / `No changes since <base>.` / `This commit changes no files.`
- Empty Uncommitted on a branch with commits since the base also offers a `Show all changes` button: the common case after an agent commits.
- Not comparable: `Can't compare with <base>. No common history.` / `This branch has no commits yet.` (a kept All changes choice) / `No default branch. Pick one under Compare against.` (a kept All changes choice; the trigger reads `All changes`), with both header controls usable.
- A branch with no commits: Uncommitted lists its files as today, and Show all changes is not offered.
- Row 2 while loading and on failure: the trigger is disabled until the first read; after a read error it stays usable, with no count or total, above the existing error. With no repository or no git, row 2 is hidden with its options button, because none of its items works then; with no repository row 1 is hidden too, as the Worktree select is today.
- Vanished choice or picked base: an inline notice under the header, announced. `<name>` is the full branch name or `Commit <short id>`. When All changes or a commit was shown: `<name> is no longer available. Showing Uncommitted.` When Uncommitted was shown and the picked base is gone: `<name> is no longer available. The base is <default> again.`, or `<name> is no longer available. Pick a base under Compare against.` with no default. A vanished base returns to the default.
- The vanished notice stays until the next choice for that session and worktree, also after a worktree switch or hiding the pane; not after an app restart.
- Order under the header: the worktree notices, then the vanished-choice notice.

### Actions and notes
- Outside Uncommitted the commit form says above the message `N uncommitted files will be committed.` (`1 uncommitted file will be committed.`).
- Disabled reason for Push with nothing to push: `Nothing to push`.
- A note reference that carries its comparison reads `<path>:<lines> (vs <base>)` or `<path>:<lines> (commit <short id>)`, in the composer, the notes list and the inserted text.
- Show in Files for a file that is gone switches to Files as for any file; the tree stays as it was and Files shows its existing message `This file is outside this session's folder or no longer exists.`
- An open note composer stays open with its draft when the comparison changes, in place; the note keeps the comparison in which its lines were selected.
- Jumping to a removed-line reference of All changes while another comparison is shown opens the file without going to a line, as for a commit reference. The comparison does not change.

### Keyboard and accessibility
- Tab order in the header: Worktree select, comparison trigger, options button.
- The trigger is a button named `Compare: <value>` with `aria-haspopup="dialog"` and `aria-expanded`. The popover is a dialog named `Compare`: level 1 is a menu in it, a list level a search field with a listbox. Focus stays inside while it is open.
- Level 1: opening focuses the active choice, or Uncommitted when that item is disabled. Up/Down move, Enter or Space chooses, Right or Enter opens a list.
- List level: focus starts in the search field, where Up/Down move through results and Enter picks and closes. Tab goes through the back button, the search field and `Try again` when shown; Enter or Space presses the focused button. Escape clears a non-empty search, then returns to level 1 with focus on the item that opened the list; on level 1 it closes and returns focus to the trigger.
- The active choice is exposed as checked or selected, not by the icon alone. After a choice the comparison and file count are announced.
- Strings go through `STRINGS.changes`; colours and sizes come from tokens; menu and list highlights reuse the app's item radius and padding.
