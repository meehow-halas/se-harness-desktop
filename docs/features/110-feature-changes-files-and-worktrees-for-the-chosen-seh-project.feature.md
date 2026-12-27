---
id: 110-feature-changes-files-and-worktrees-for-the-chosen-seh-project
title: Changes, Files and Worktrees for the chosen seh project
status: todo
type: feature
depends: [108-feature-show-tasks-of-a-seh-directory-with-several-projects, 114-feature-tasks-tab-for-the-projects-of-a-seh-directory, 109-feature-run-tasks-from-a-seh-directory-with-several-projects]
relates: [050-feature-session-changes-tab, 058-feature-session-review-notes-changes, 061-feature-worktree-view-files-changes, 095-command-palette-cleanup-and-worktree-switching, 104-feature-choose-what-changes-compares-with, 106-feature-mark-changed-files-in-the-files-tree]
tracker:
ui: true
---

# Changes, Files and Worktrees for the chosen seh project

## Abstract

A session in a seh directory works on repositories below it, but Changes and Worktrees look only at the session's own directory and are empty there. This task makes them, and the marks in Files, follow the seh project chosen in task 114. It is for engineers reviewing what an agent changed in one of several repositories.

Terms (seh directory, seh project, task directory) are those of task 108.

## Requirements

### Project

- Changes, Files and Worktrees use the same project choice as Tasks. With several projects it can be seen and changed in each of them; with one there is no selector.
- The Terminal of a session has the same project choice, because its Worktree select lists that project's worktrees. A project change leaves the shown shell running and in view until the user chooses another worktree.
- The effect of a project change in the Terminal is visible at once: the app says that the running shell stayed where it is, with its directory, and that a worktree of the chosen project opens a terminal there. This stays readable as long as the shell runs outside the chosen project's directory and worktrees, not only for a moment.
- After a project change, Changes and Files return to the project's starting place. For Changes it is the session's own directory when that lies in the project's directory or in one of its worktrees, else the project's directory. For Files it is the directory given under Files.
- A new session takes over the project by the rules of task 114, and no chosen worktree, as today.

### Changes

- Changes shows the repository of the chosen project, or a chosen worktree of it, with comparison, branches, commits, commit and push as today. The base branch is the one of that project's composed config.
- In the project choice of Changes each project carries the number of files with uncommitted changes in its starting place, so the user sees where there is something to review. No number is shown for zero, for a project that cannot be read, and while it is being counted for the first time; during a later count the previous number stays.
- The numbers are read when Changes opens, when the window gets focus, when the project select is opened, after a project change and after a commit; the number of the shown project follows its list. Counting changes nothing in a repository and does not delay the list of the shown project.
- When the view's own directory belongs to the repository of the seh directory, Changes keeps saying, beside the chosen project's changes, that git of the seh directory is left to seh and to the user (task 108). Without it nobody would look for the task files' changes elsewhere.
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
- With another seh version (task 112) these tabs work by the rules the app knows and say nothing of their own. A registry the app refuses gives the reason of task 108.
- When the chosen project's directory is missing, Changes and Worktrees say which directory is missing.

### Documentation

- `docs/guide/changes.md`, `docs/guide/files.md`, `docs/guide/terminal.md` and `docs/guide/se-harness.md` describe the project choice in these tabs, the numbers in Changes, and what a project change does to a running shell.

### Out of scope

- Any git operation on the seh directory's repository. A combined view of changes in several projects. Numbers for other worktrees than the starting place.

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
15. The project can be changed in a session's Terminal, and its Worktree select then lists the new project's worktrees. The shown shell keeps running and stays in view, also when it is in a worktree of the previous project, until another worktree is chosen. After the choice the app names the directory the shell stayed in, and stops saying so once the shell shown is in the chosen project.
16. With three uncommitted files in `app`, none in `web` and `docs` missing, the choice in Changes gives 3 for `app` and no number for the other two. A file changed in `web` is counted when the select is next opened, also while `app` is shown. A file changed only in a task worktree of `web` is not counted.
17. In a session in the seh directory that is a repository, Changes shows the project's changes and says that git of the seh directory is left to seh and the user. In a session in a project repository, and where the seh directory is no repository, it does not say so.
18. A project change made by the app after a submitted prompt (task 109), while a commit of the previous project runs, leaves that commit in its project; Changes and Files then show the new project.

- UX: with two or more projects, Changes, Files, Worktrees and a session's Terminal each show a select labelled "seh project" first in their header, operable with the keyboard alone; with one project none does.
- UX: after a choice focus is on the select, "Showing seh project <name>" is announced, and no Changes or Worktrees row, change mark, note or commit form of the previous project is shown; Files keeps its rows where the shown directory stays the same.
- UX: where the session folder is not inside any worktree of the chosen project, the Terminal's Worktree select, and Files' while it shows the session folder, offer "Session directory", selected when no worktree is chosen; where it is inside one, neither offers it; while Files shows the project's directory it offers no "Session directory" and selects the entry of that directory.
- UX: after a project change in the Terminal with the shell in a worktree of the previous project, the Worktree select shows that project, branch and path as selected, no "Worktree not available" alert appears, and reopening the pane shows the same shell.
- UX: with two or more projects the commit and push form shows "Target: <project> · <branch> in <path>".
- UX: a commit or push that ends while its project is not shown shows a toast with the text of **UX/UI decisions**, also for a commit that was not pushed.
- UX: a missing or non-repository project directory is named in Changes and Worktrees and beside the Worktree select of Files and Terminal; the "seh project" select stays usable.
- UX: with two or more projects the palette's Worktrees heading is "Worktrees · <name>", also as the group's accessible name, with the whole name in a tooltip, and the rows have no project chip; with one it is "Worktrees".
- UX: with a long project name no header row overflows at any pane width; at the narrowest width the selects are stacked and share a left edge, and in a wide pane they share one line. Focus stays on a select while the pane is resized.
- UX: choosing the entry of the starting place in Changes or Files shows no bar; another entry shows it, and where the starting place is the project's directory the bar and its button name the project's directory, not the session directory.
- UX: after a switch the app makes, focus that was on content of the previous project is on the "seh project" select, never on the document body.
- UX: a commit message and an open note field typed for one project are not shown for another and are there on return.
- UX: with an empty or invalid registry, Changes and Worktrees show the text of task 114 with its button, and Files and Terminal show no "seh project" and no Worktree select.
- UX: in Changes a counted project reads "<name> · <n> changed"; Files, Worktrees and Terminal show no number.
- UX: while the shell is outside the chosen project after a project change, one bar names its directory and the next step, also after the pane is reopened; no second worktree bar is shown.
- UX: in the seh directory's repository Changes shows the muted line beside the project's changes, and with an empty or invalid registry the text of task 108 under the registry text.
- UX: returning to a project whose commit or push runs shows the form busy; after a failure elsewhere its message and error are there, after a success they are gone.
- UX: Refresh is shown in Files and Worktrees in every project state.
- UX: with the project's directory missing, the shell bar asks for no worktree and the git line names no project's changes.
- UX: the hold notice of task 109 is shown under the selects in all four views.

## Architectural decisions

- The window sends a project name, never a directory. The main process turns it into a directory through the registry, in the same place that validates worktrees today, so all tabs and terminals share one check.
- State that is kept per worktree today is kept per project and worktree. An ordinary project keeps its present keys, so nothing stored is lost.
- Marks are read in the project's repository and placed relative to the Files root, because one tree now holds several repositories.
- The numbers count the starting place only, one read per project, because that is what choosing the project shows; adding up worktrees would give a number no list matches.
- After task 109, because the switches the app makes come from there and these tabs must handle them.
- No new dependency and no migration. No existing behaviour, config or contract is removed or changed incompatibly.

## UX/UI decisions

- **Selector.** With two or more projects, the labelled select "seh project" of task 114 is first in the header of Changes, Files (session and workspace or project pane), Worktrees and a session's Terminal. Where there is a Worktree select, both share one line when the pane is wide enough for both (about 560 px), else the Worktree select is below. Resizing moves them without mounting either anew; reading and tab order stay. Same component, look, ellipsis and tooltip. Stacked header selects share one label column, wide enough for "seh project", in Changes, Files and Terminal. The panel below is remounted on a switch; the select keeps its focus through it. In Changes only, a project with a number reads "<name> · <n> changed", with the accessible name "<name>, <n> changed files" ("1 changed file"); layout, cutting and tooltip are those of the counts of task 114. Numbers are read when Changes opens, when the window gets focus, when the project select is opened, after a project change and after a commit; there is no Refresh button for them. No number is shown while it is counted for the first time, the previous one stays during a later count, and a changed number is not announced.
- **Switching.** Focus stays on the selector. "Showing seh project <name>" is announced when the new data is shown; after a failed read the error is announced instead. Changes, Files and Worktrees show their loading state until then, never the previous project's Changes or Worktrees rows, marks, notes or commit form. In Files, when the shown directory stays the same, its tree, expansion, selection and preview stay, and only marks and notes change; when it changes, the tree is replaced. Before the registry is first read there is no project select; each view shows its loading state, and a running shell stays. In the Terminal only the Worktree select waits for the new list; the shell stays. Tab order: seh project, Worktree, then as today. A switch the app makes (task 109) does the same and moves no focus, except when focus is on content or a control of the previous project that is removed or disabled: then it goes to the selector, never to the document body.
- **Worktree select.** It lists the chosen project's worktrees. In Changes, with none chosen, the entry of the project's starting place is selected. In Terminal, when the session folder is not inside any worktree of the chosen project, the first option is "Session directory — <path>", selected while the shell runs there. Files has the same option only while it shows the session folder. When it is inside one, that entry stands for the session folder, as today. While Files shows the project's directory instead, there is no such option and the entry of that directory is selected. In all three, only an entry that contains the session folder is marked "(current)".
- **Viewing another worktree.** In Changes and Files, "no worktree chosen" is the selected entry of the bullet above; choosing it again is no choice and shows no bar. The bar shows only for another entry. Where the starting place is the session folder, its text and button are today's. Where it is the project's directory, they are "Viewing worktree <branch>, not the <project> directory" and "Back to <project> directory". In the Terminal the starting place is always the session folder.
- **Commit target.** With two or more projects the form's line is "Target: <project> · <branch> in <path>"; with one it is as today.
- **Outcome after a switch.** A commit or push that ends while its project is not shown shows a toast: "<project>: Committed.", "<project>: Pushed.", "<project>: Committed and pushed.", "<project>: Git failed. <message>", or, when Commit + Push committed and the push failed, "<project>: Committed, but not pushed. <message>".
- **Unsent text.** A commit message with its open form, and an open note field with its text, are kept for their project and worktree while the app runs and return with them.
- **Missing or unusable project.** Changes and Worktrees show "<directory>: Directory not found" or "<directory>: Not a git repository" (path from the seh directory) in place of their content, not the session-folder wording. The selector stays. In the Worktrees tab the Refresh button stays beside it and reads again. In Files and Terminal the same text stands by the Worktree select, which still offers "Session directory" and a kept option where they apply, and is disabled when it has neither. The shell stays. Files shows its folder-not-found state when the missing directory is the one it would show, and files without marks for a directory that is not a repository.
- **No usable registry.** With an empty or invalid registry, Changes and Worktrees show the full-panel state of task 114 with its Refresh or Retry button. Files and Terminal show no "seh project" select and no Worktree select; Files shows the session folder without marks, a running shell stays, and the bar of a shell in another worktree still leads back.
- **Notes.** The note list, counts, open note field and insertion cover only the chosen project; artifact notes are unchanged. Nothing about other projects' notes is shown, and they return with their project.
- **Palette.** With two or more projects the Worktrees group heading is "Worktrees · <name>", also the group's accessible name, as "Tasks · <name>" of task 114. A long name is cut in the heading, with the whole name in a tooltip. Rows get no new chip.
- **Terminal.** After a project change with the shell in a worktree of the previous project, the Worktree select keeps that worktree as a selected extra option, "<project>: <branch> — <path>", above the new project's worktrees. It is not reported as not available. Hiding the pane or changing the tab and coming back shows the same shell. If that worktree is removed, today's "Worktree not available" alert shows and the terminal returns to the session folder. Once another option is chosen the extra one goes. Switching back to the project that holds the kept worktree shows it as its normal selected entry, and the extra option goes.
- **Shell outside the project.** After a project change, by hand or by the app, while the shown shell runs outside the chosen project's directory and worktrees, a bar under the selects reads "The shell stayed in <path>. Choose a worktree of <project> to open a terminal there." It replaces the worktree bar, keeps its **Back to session directory** button when a worktree is chosen, cannot be dismissed and is there again when the pane is reopened. "The shell stayed in <path>." is added to the announcement of the switch. The bar goes once the shell shown is in the chosen project. Before any project change there is no such bar. When the chosen project's directory is missing or it has no worktree to choose, the bar reads "The shell stayed in <path>." only. When the user chooses "Session directory" and it lies outside the chosen project, it reads "The shell is in <path>. Choose a worktree of <project> to open a terminal there." The bar does not survive an app restart; a shell started after it has no bar until the next project change.
- **Git of the seh directory.** Where the view's directory belongs to the seh directory's repository, Changes shows a muted line under the header: "Git of the seh directory is left to seh and to you. These are the changes of <project>." It is static, not an alert, and is shown nowhere else. With an empty or invalid registry the text of task 108 is shown there instead, under the registry text. While the project's changes cannot be shown (loading, missing, not a repository or unreadable), the line is its first sentence only.
- **Running commit or push.** The running state, the open form, its message and its error are kept per project and worktree while the app runs. Returning while it runs shows the form busy as today, so it cannot be sent twice. One that ends while its project is not shown gives the toast; success closes the form and clears the message, failure keeps both and the form shows the error on return. One that ends while its project is shown behaves as today, with no toast.
- **Headers.** In the Files pane of a workspace or project the select shares one line with Refresh. In a session's Files, Refresh stays at the right end of the last header line, also when no Worktree select is shown. In Worktrees the select, the count and Refresh share one line, the select taking the free width; the count is empty while the directory is missing or not a repository.
- **Order.** The selects; the notice of task 109; the Compare toolbar in Changes; the git line; the worktree or shell bar; other banners; the content. Tab order follows it.
- **Hold notice.** The notice and **Show <project>** of task 109 are under the selects in Changes, Files, Worktrees and the Terminal too.
- **Text.** All new text is in `STRINGS`; a seh directory is not called a "workspace".
