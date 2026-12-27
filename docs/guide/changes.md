# Changes

The **Changes** panel in a session's side pane shows what changed in the git repository of the session's folder, as diffs. It never runs `git fetch`: remote branches are as they were after your last fetch. The repository of a [seh directory](se-harness.md#seh-directory-with-several-projects) is not shown: a short note says that its git is left to seh and to you.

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
