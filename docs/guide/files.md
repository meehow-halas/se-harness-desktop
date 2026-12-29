# Files

The **Files** panel shows the folder tree of a session, a workspace or a project. It only reads: it never creates, renames or deletes anything.

## Open the panel

- In a session, switch the side pane to **Files** with its Files shortcut (the pane's hint shows it).
- In a workspace or project, open **Files** from its menu. The tree starts at that scope's folder.

## Browse

- Expand a folder with the chevron or a double-click; Arrow keys move through the rows, Left collapses or moves to the parent.
- Select a row with a click; Shift and Cmd/Ctrl extend the selection.
- Selecting a file shows it in the previewer. Selecting a folder leaves the previewer as it is.
- Expanded folders refresh when their contents change on disk.

## In a seh directory

Files of a session, workspace or project follows the chosen seh project; with two or more projects the **seh project** select stands first.

- The tree shows your folder when it contains the project's directory, so in the seh directory you see all projects, and when it lies in that project or one of its worktrees. Otherwise it shows the project's directory.
- Marks come only from the chosen project's repository; files of other projects have none. Project directories are not dimmed because the seh directory ignores them.
- The **Worktree** select lists that project's worktrees, with **Session directory** when your folder is in none of them.
- A [project without git](se-harness.md#projects-without-git) has no marks and no **Worktree** select.
- In a session's Files of such a project, the tree starts on your folder when this project is the nearest registered one that holds it, else on the project's directory. When the two directories differ, the **Directory** select offers **Project directory** and **Session directory**. Your choice stays until you switch the project or restart the app, and changes nothing in Changes, Worktrees or the Terminal.
- In such a project, opening a file of your folder from Changes or a review note switches to **Session directory** when the project's directory does not hold it.
- `git init` in a project, or removing its `.git`, changes the select and not the directory the tree shows. When a chosen worktree goes with its repository, Files returns to its start and says **Worktree not available**.

## Change marks

In a git repository the tree marks what changed.

- A changed file has the same letter as in [Changes](changes.md): **M** modified, **A** added, **D** deleted, **R** renamed (at its new path), **U** untracked, **C** conflict.
- A folder shows the number of changes inside it at any depth, whether it is expanded or not. Deleted files and files hidden by the hidden-files setting count too, so the number agrees with Changes. A deleted file has no row of its own; if it exists on disk again, its row shows **D**.
- A session's Files follows the comparison chosen in Changes for the same worktree: uncommitted changes by default, all changes against a base, or one commit. A workspace or project Files always shows uncommitted changes. If the chosen branch or commit is gone, Files marks by the replacement Changes would use.
- Hover a mark to see the status, or how many files are changed and deleted, and the comparison.
- The marks refresh as often as Changes does, and with **Refresh**.
- Outside a repository, without git, or when git fails, there are no marks. The repository of a [seh directory](se-harness.md#seh-directory-with-several-projects) counts as outside a repository; the marks there are those of the chosen project.

## Item menu

Right-click a row, or press **Shift+F10** (or the ContextMenu key) with a row focused, to open its menu. The menu works in every Files panel.

- **Open in terminal** is always the first item. It shows the Terminal of the same scope in the row's folder: the folder itself for a folder row, the folder that contains the file for a file row. See [Terminal](terminal.md#open-in-terminal).
- **Insert path into session** appears only in a session's Files panel, after **Open in terminal**. It puts a reference to the row's file or folder into the session input, without sending it. Enter does the same for the focused row, and dragging a row onto the session input does too. See [How a file is inserted](#how-a-file-is-inserted).

The menu closes with Esc or a click outside it, and focus returns to the row.

## How a file is inserted

The same text is inserted by **Insert path into session**, a drag from Files, a drop from Finder or a Linux file manager, a paste of copied files, and **Insert prompt** in [Tasks](se-harness.md).

In Claude Code and omp sessions it is an `@` reference. The harness attaches the file, or the listing of a folder, when you send the prompt.

| Where the file is | Inserted text |
|---|---|
| In the directory the harness works in now | `@src/a.ts` |
| Anywhere else, or when that directory is not known yet | `@/Users/me/other/b.ts` |
| A name with a space or another character the harness would misread | `@"docs/my notes.md"` |

- The directory is the one the harness itself last reported. It follows a `cd` in Claude Code and `/move` in omp. The worktree chosen in Files, Changes or Tasks decides which file is meant, not how the reference is written.
- After a start, a resume, **Restart harness** or an app restart the directory is not known until the harness reports again, so references are absolute until then.
- A name that no reference can hold, for example one with `#`, or with a quote and a space, is inserted as an absolute path without `@`, in shell quotes where needed.
- A name that starts with `~` or `agent-` in the harness's directory gets the absolute reference, because the harness would read the short one as a home directory or an agent.
- Right after `/move` in omp, the new directory is known only at omp's next event, for example your next prompt. Until then a reference can still be based on the old directory.

**Plain path.** Hold **Option** (macOS) or **Ctrl** (Linux) when you drop files to insert their absolute paths without `@`, in shell quotes where needed, so nothing is attached. Only the key at the moment of the drop counts. This works for a drag from Files and from a file manager.

Cursor and custom harness sessions always get the plain path.

## Limits

- The menu acts on the row you right-clicked or focused, not on the whole selection.
- Empty space in the tree and the loading, error and empty rows have no item menu.

## Sources

- src/main/changes/gitChanges.ts
- src/renderer/files/FilesPanel.tsx
- src/renderer/files/filesModel.ts
- src/renderer/files/useChangeMarks.ts
