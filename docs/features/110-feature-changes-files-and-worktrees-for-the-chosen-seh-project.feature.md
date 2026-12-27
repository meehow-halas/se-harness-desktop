---
id: 110-feature-changes-files-and-worktrees-for-the-chosen-seh-project
title: Changes, Files and Worktrees for the chosen seh project
status: todo
type: feature
depends: [108-feature-show-tasks-of-a-seh-directory-with-several-projects]
relates: [109-feature-run-tasks-from-a-seh-directory-with-several-projects, 050-feature-session-changes-tab, 058-feature-session-review-notes-changes, 061-feature-worktree-view-files-changes, 095-command-palette-cleanup-and-worktree-switching, 104-feature-choose-what-changes-compares-with, 106-feature-mark-changed-files-in-the-files-tree]
tracker:
ui: true
---

# Changes, Files and Worktrees for the chosen seh project

## Abstract

A session in a seh directory works on repositories below it, but Changes and Worktrees look only at the session's own directory and are empty there. This task makes them, and the marks in Files, follow the seh project chosen in task 108. It is for engineers reviewing what an agent changed in one of several repositories.

Terms (seh directory, seh project, task directory) are those of task 108.

## Requirements

### Project

- Changes, Files and Worktrees use the same project choice as Tasks. With several projects it can be seen and changed in each of them; with one there is no selector.
- The Terminal of a session has the same project choice, because its Worktree select lists that project's worktrees. A project change leaves the shown shell running and in view until the user chooses another worktree.
- After a project change, Changes and Files return to the project's starting place. For Changes it is the session's own directory when that lies in the project's directory or in one of its worktrees, else the project's directory. For Files it is the directory given under Files.
- A new session takes over the project by the rules of task 108, and no chosen worktree, as today.

### Changes

- Changes shows the repository of the chosen project, or a chosen worktree of it, with comparison, branches, commits, commit and push as today. The base branch is the one of that project's composed config.
- Commit and push act on the project and worktree shown when the user confirmed them.

### Worktrees

- The Worktrees tab, the Worktree selects and the palette's Worktrees group list the worktrees of the chosen project. Opening one opens its terminal there, as today.

### Files

- Without a chosen worktree, Files shows the view's own directory when the chosen project's directory lies inside it, so in a seh directory the whole of it with its projects. It shows the view's own directory also when that lies in the chosen project's directory or in one of its worktrees. Otherwise, for example in a session in `app` with `web` chosen, it shows the chosen project's directory.
- Change marks come only from the chosen project's repository and stand on the files of that project. Files of other projects have no marks.
- With a chosen worktree, Files shows that worktree's files and marks.
- Files ignored by a project's repository are dimmed as usual. The project directories themselves are not dimmed because the seh directory ignores them.
- **Show in Files** from Changes opens the file under its project.

### Kept state

- The comparison, expanded files and review notes of one project never appear in another, also when both have a file with the same relative path.
- A review note inserted into a session gives a path the agent can use from the session's directory.

### Safety and problems

- The main process accepts only registered projects and the worktrees their repository lists. Anything else is refused before any git command runs.
- A problem in one project's config or directory changes nothing in these tabs for the others. Without a readable base branch the tabs behave as in a project without a config.
- When the chosen project's directory is missing, Changes and Worktrees say which directory is missing.

### Documentation

- `docs/guide/changes.md`, `docs/guide/files.md`, `docs/guide/terminal.md` and `docs/guide/se-harness.md` describe the project choice in these tabs.

### Out of scope

- Any git operation on the seh directory's repository. A combined view of changes in several projects.

## Acceptance criteria

1. In a session in the seh directory with `app` chosen, Changes lists the changes of `app` only; after choosing `web`, those of `web` only. Diff, comparison, branches and commits come from the same repository.
2. With different base branches in the two project configs, each project is compared with its own. With the config of `app` broken, `web` still is.
3. A commit made with `web` shown is in `web`, and `app` and the seh directory's repository have no new commit and an unchanged index. The same holds for a worktree of `web`. Push updates only that project's remote.
4. A commit confirmed for `app` goes to `app` also when the choice changes before it finishes.
5. Worktrees, the Worktree selects and the palette group list `app`'s worktrees for `app`, in both variants of the layout. Opening one starts a terminal in it.
6. Files in the seh directory shows both projects. With `app` chosen, a changed file under `app/` is marked and counted on its folders, also when `artifacts.dir` or the project directory has several levels; a changed file of `web`, and of the seh directory itself, is not marked.
7. A chosen worktree shows its own files and marks, and changing the project returns Files and Changes to the new project's starting place.
8. As the project or worktree of a request, an unregistered name, any path that is not a worktree of the chosen project, and the seh directory itself are each refused by the main process, for reading, commit, push and opening a worktree terminal.
9. `src/index.ts` changed in both projects: comparison, expansion and notes of one are not shown in the other, and a note from `app` inserted in the seh directory names `app/src/index.ts`.
10. A new session has the project of the open one and no chosen worktree.
11. With the chosen project's directory missing, Changes and Worktrees name it; when it appears, they work without a restart.
12. In a session whose directory lies in a project, that project's Changes start in the session's own directory, also when that is a task worktree.
13. In an ordinary project the three tabs, stored comparisons and stored notes are as before; the existing tests pass.
14. In a session in `app`, choosing `web` makes Files show the directory of `web` with its marks, and **Show in Files** from Changes opens the file there. Choosing `app` again shows the session's own directory, also when that is a subdirectory or a task worktree of `app`.
15. The project can be changed in a session's Terminal, and its Worktree select then lists the new project's worktrees. The shown shell keeps running and stays in view, also when it is in a worktree of the previous project, until another worktree is chosen.

- UX: with two or more projects, Changes, Files, Worktrees and a session's Terminal each show a select labelled "seh project" as their first line, operable with the keyboard alone; with one project none does.
- UX: after a choice focus is on the select, "Showing seh project <name>" is announced, and no row, mark, note or commit form of the previous project is shown.
- UX: where the session folder is not inside any worktree of the chosen project, the Terminal's Worktree select, and Files' while it shows the session folder, offer "Session directory", selected when no worktree is chosen; where it is inside one, neither offers it; while Files shows the project's directory it offers no "Session directory" and selects the entry of that directory.
- UX: after a project change in the Terminal with the shell in a worktree of the previous project, the Worktree select shows that project, branch and path as selected, no "Worktree not available" alert appears, and reopening the pane shows the same shell.
- UX: with two or more projects the commit and push form shows "Target: <project> · <branch> in <path>".
- UX: a commit or push that ends after a project change shows a toast with the text of **UX/UI decisions**, also for a commit that was not pushed.
- UX: a missing or non-repository project directory is named in Changes and Worktrees and beside the Worktree select of Files and Terminal; the "seh project" select stays usable.
- UX: with two or more projects the palette's Worktrees heading is "Worktrees · <name>", also as the group's accessible name, with the whole name in a tooltip, and the rows have no project chip; with one it is "Worktrees".
- UX: at the narrowest pane width with a long project name, no header row overflows and the header selects share a left edge.
- UX: choosing the entry of the starting place in Changes or Files shows no bar; another entry shows it, and where the starting place is the project's directory the bar and its button name the project's directory, not the session directory.
- UX: after a switch the app makes, focus that was on content of the previous project is on the "seh project" select, never on the document body.
- UX: a commit message and an open note field typed for one project are not shown for another and are there on return.
- UX: with an empty or invalid registry, Changes and Worktrees show the text of task 108 with its button, and Files and Terminal show no "seh project" and no Worktree select.

## Architectural decisions

- The window sends a project name, never a directory. The main process turns it into a directory through the registry, in the same place that validates worktrees today, so all tabs and terminals share one check.
- State that is kept per worktree today is kept per project and worktree. An ordinary project keeps its present keys, so nothing stored is lost.
- Marks are read in the project's repository and placed relative to the Files root, because one tree now holds several repositories.
- No new dependency and no migration. No existing behaviour, config or contract is removed or changed incompatibly.

## UX/UI decisions

- **Selector.** With two or more projects, the labelled select "seh project" of task 108 is the first line of Changes, Files (session and workspace or project pane), Worktrees and a session's Terminal, above the Worktree select where there is one. Same component, look, ellipsis and tooltip. The header selects share one label column, wide enough for "seh project", in Changes, Files and Terminal. The panel below is remounted on a switch; the select keeps its focus through it.
- **Switching.** Focus stays on the selector. "Showing seh project <name>" is announced when the new data is shown; after a failed read the error is announced instead. Changes, Files and Worktrees show their loading state until then, never the previous project's rows, marks, notes or commit form. In the Terminal only the Worktree select waits for the new list; the shell stays. Tab order: seh project, Worktree, then as today. A switch the app makes (task 109) does the same and moves no focus, except when focus is on content or a control of the previous project that is removed or disabled: then it goes to the selector, never to the document body.
- **Worktree select.** It lists the chosen project's worktrees. In Changes, with none chosen, the entry of the project's starting place is selected. In Terminal, when the session folder is not inside any worktree of the chosen project, the first option is "Session directory — <path>", selected while the shell runs there. Files has the same option only while it shows the session folder. When it is inside one, that entry stands for the session folder, as today. While Files shows the project's directory instead, there is no such option and the entry of that directory is selected. In all three, only an entry that contains the session folder is marked "(current)".
- **Viewing another worktree.** In Changes and Files, "no worktree chosen" is the selected entry of the bullet above; choosing it again is no choice and shows no bar. The bar shows only for another entry. Where the starting place is the session folder, its text and button are today's. Where it is the project's directory, they are "Viewing worktree <branch>, not the <project> directory" and "Back to <project> directory". In the Terminal the starting place is always the session folder.
- **Commit target.** With two or more projects the form's line is "Target: <project> · <branch> in <path>"; with one it is as today.
- **Outcome after a switch.** A commit or push that ends after the project changed shows a toast: "<project>: Committed.", "<project>: Pushed.", "<project>: Committed and pushed.", "<project>: Git failed. <message>", or, when Commit + Push committed and the push failed, "<project>: Committed, but not pushed. <message>".
- **Unsent text.** A commit message with its open form, and an open note field with its text, are kept for their project and worktree while the app runs and return with them.
- **Missing or unusable project.** Changes and Worktrees show "<directory>: Directory not found" or "<directory>: Not a git repository" (path from the seh directory) in place of their content, not the session-folder wording. The selector stays. In the Worktrees tab the Refresh button stays beside it and reads again. In Files and Terminal the same text stands by the Worktree select, which still offers "Session directory" and a kept option where they apply, and is disabled when it has neither. The shell stays. Files shows its folder-not-found state when the missing directory is the one it would show, and files without marks for a directory that is not a repository.
- **No usable registry.** With an empty or invalid registry, Changes and Worktrees show the full-panel state of task 108 with its Refresh or Retry button. Files and Terminal show no "seh project" select and no Worktree select; Files shows the session folder without marks, a running shell stays, and the bar of a shell in another worktree still leads back.
- **Notes.** The note list, counts, open note field and insertion cover only the chosen project; artifact notes are unchanged. Nothing about other projects' notes is shown, and they return with their project.
- **Palette.** With two or more projects the Worktrees group heading is "Worktrees · <name>", also the group's accessible name, as "Tasks · <name>" of task 108. A long name is cut in the heading, with the whole name in a tooltip. Rows get no new chip.
- **Terminal.** After a project change with the shell in a worktree of the previous project, the Worktree select keeps that worktree as a selected extra option, "<project>: <branch> — <path>", above the new project's worktrees. It is not reported as not available, and the bar stays as today. Hiding the pane or changing the tab and coming back shows the same shell. If that worktree is removed, today's "Worktree not available" alert shows and the terminal returns to the session folder. Once another option is chosen the extra one goes.
- **Text.** All new text is in `STRINGS`; a seh directory is not called a "workspace".
