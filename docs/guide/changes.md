# Changes

The **Changes** panel in a session's side pane shows what changed in the git repository of the session's folder, as diffs. It never runs `git fetch`: remote branches are as they were after your last fetch. The repository of a [seh directory](se-harness.md#seh-directory-with-several-projects) is never shown.

## In a seh directory

Changes shows the repository of one registered project, chosen as in [Tasks](se-harness.md#tasks-of-a-seh-directory). With two or more projects the **seh project** select stands first; choosing there changes the project of Tasks, Files and Worktrees too.

- A project starts at your session's folder when that lies in the project's directory or one of its worktrees, else at the project's directory. Another project starts again at its own.
- In the select each project carries the number of files with uncommitted changes in its starting place, such as **web · 3 changed**. Zero, and a project that cannot be read, show no number. Worktrees are not counted. The numbers are read when Changes opens, when the window gets focus, when you open the select, after a project change and after a commit.
- The comparison, expanded files, review notes, the commit message and a commit in progress belong to their project. A commit or push that ends while another project is shown says so in a message.
- A note written in Files on a file in another project's directory belongs to that project: it is listed when that project is shown, and a message says so.
- When your session's folder belongs to the seh directory's own repository, a line says that its git is left to seh and to you.
- A [project without git](se-harness.md#projects-without-git) shows one line that says it has no git repository; in a seh directory without git the line also suggests `git init`. There is no list, search or commit form; review notes and a typed commit message are kept.
- With an empty or unreadable registry Changes says why.

## Choose what to compare

The first row picks the **Worktree**. The button under it names the comparison and opens the choices:

| Choice | Shows |
|--------|-------|
| **Uncommitted** (default) | The working tree against the last commit |
| **All changes** | Everything since the branch left its base: commits, uncommitted edits and new files. Commits added to the base later are not shown |
| **Compare against** | A list of branches. The picked one becomes the base, and All changes opens against it |
| **Commits** | The commits the base does not have. The picked one shows only its own changes |

- The default base is `agents.baseBranch` from `harness.config.json` (for a project of a [seh directory](se-harness.md#seh-directory-with-several-projects), from its composed config), else the remote's default branch, else `main` or `master`. The branch on `origin` is preferred to the local one. With none of them, pick a base under **Compare against**.
- The choice is remembered for each worktree of a session, also after a restart.
- When a chosen branch or commit no longer exists, a message names it and says what the panel uses now: **Uncommitted**, or the default base if the branch was only the picked base.
- Next to the button are the number of files and the total of added and removed lines. Files without a line count, such as binary ones, are not in the total; its tooltip says how many.

With the keyboard: Up and Down move, Right or Enter opens a list, typing searches it. Esc clears a typed search, then goes back one level, then closes.

## Commit and push

**Commit**, **Push** and **Commit + Push** are in the panel's options menu. They act on the selected worktree, whatever the comparison:

- Commit takes all uncommitted files. In another comparison the form says how many there are.
- Push needs a remote, an upstream branch and commits the upstream does not have. It works also when nothing is uncommitted.
- In a seh directory with several projects the form names the project: **Target: web · main in /path**.

## Review notes

Select lines in a diff to write a note for the agent. The line numbers of removed lines in **All changes**, and of any line in a commit, differ from the file on disk, so the note names its comparison: `src/a.ts:4 (vs origin/dev)` or `src/a.ts:4 (commit 1a2b3c4)`. Such a note is marked in the diff only in the same comparison.

**Show in Files** always opens the file as it is now.

Back to the [guide index](index.md).

## Sources

- src/shared/changes.ts
- src/main/changes/comparison.ts
- src/main/changes/gitChanges.ts
- src/renderer/changes/ChangesPanel.tsx
- src/renderer/changes/ComparePicker.tsx
- src/renderer/changes/compareText.ts
- src/renderer/changes/comparisonStore.ts
- src/renderer/ui/Picker.tsx
- src/shared/reviewNotes.ts
