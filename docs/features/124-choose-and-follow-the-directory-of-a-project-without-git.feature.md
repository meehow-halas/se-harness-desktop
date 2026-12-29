---
id: 124-choose-and-follow-the-directory-of-a-project-without-git
title: Choose and follow the directory of a project without git
status: todo
type: feature
depends: [123-support-seh-directories-and-projects-without-git]
relates: [061-feature-worktree-view-files-changes, 113-feature-changes-files-and-worktrees-for-the-chosen-seh-project]
tracker:
ui: true
---

# Choose and follow the directory of a project without git

## Abstract

After task 123 a project without git in a seh directory works in Tasks, Changes and Worktrees, but its directory cannot be chosen in the Terminal, and Files of a session started in the seh directory still opens on that directory. seh runs only in a session started there, so this is the usual case. The app opens Files on the chosen project's directory, offers that directory in the Terminal, and shows a repository that comes or goes in every open view, for engineers who work on projects without git.

## Requirements

- In a session's Files of a project without git, the session folder and the project's directory are both one choice away whenever they differ. Files opens on the session folder when it lies in the project, else on the project's directory.
- Files never changes the directory it shows because a repository appeared or disappeared, except when the chosen worktree itself is gone.
- The Terminal of a seh directory offers the directory of a project without git, as it offers the main worktree of a project with git.
- With nested projects the nearest registered project that holds the session's folder is the current one, with or without git.
- A repository that appears in or disappears from a registered project or the root is shown in the open Changes, Worktrees, Files and Terminal without the user reopening, refreshing or choosing anything.
- A chosen worktree that goes away with its repository returns the view to its starting place and says so. Focus never falls to the document body.
- Text the user typed is never lost by such a change, and a running shell keeps running.
- Views of projects with git, and Files of a workspace or project, start and behave as before, apart from which of nested projects is the current one in the Terminal.

## Acceptance criteria

1. In a session's Files of a project without git, a select offers "Project directory — <path>" and "Session directory — <path>" whenever the two directories differ, whatever their relation. When they are the same there is no select.
2. Files starts on the session folder when the shown project is the nearest registered project that holds it, else on the project's directory. So from the seh root, from outside and from a nested project, choosing the project shows its directory.
3. Opening a file in Files from another part of the app (Changes, a review note, a path in the terminal) shows that file also when it lies in the session folder and Files shows the project's directory: Files switches to "Session directory", which the select then shows.
4. The Terminal's Worktree select has one selectable entry for each project without git. Choosing it starts the shell in that project's directory, or in the session folder when it is the current entry (the session folder lies in that project). A directory that is no registered project and no listed worktree is still refused.
5. `git init` in a project without git, and removal of its `.git`, change the open Changes, Worktrees, Files and the Terminal's select without a user action, whichever project is shown and whether or not the Tasks tab is open. The same holds for the root with `artifacts`. The directory Files shows, its open folders, the shown document and the search text stay, also when the user never chose that directory.
6. A shell that runs in a project's directory keeps running when that project gets or loses its repository, and stays the shown shell: the entry changes between "Project directory" and the main worktree, the choice does not.
7. While nothing changes, no view reads its worktree list again because of this task.
8. The existing tests for Files, the Terminal and worktrees of projects with git pass; only one that expects the first of nested projects in registry order to be the current one may change. Files of a workspace or project starts where it did.
9. `docs/guide/files.md` and `terminal.md` describe both choices.
10. UX: the Terminal shows "Project directory — <path>" for such a project, with "(current)" only on the entry of the nearest registered project, with or without git, that holds the session's folder. With several projects the closed select and its tooltip read "<project>: Project directory — <path>". The words are the same for a screen reader.
11. UX: while a "Project directory" entry that is not current is chosen, the Terminal shows the bar "Viewing the <project> directory, not this session's directory" with "Back to session directory". After `git init` it is the existing bar of the main worktree. With an unreadable registry the bar reads "Viewing <path>, not this session's directory". Files shows no bar for either of its two entries.
12. UX: choosing "Project directory" announces "Showing the <project> directory"; choosing "Session directory", going back to it and the switch of criterion 3 announce "Showing the session directory". Worktree entries keep "Showing worktree <branch>". The start of Files on a project announces nothing beyond "Showing seh project <name>".
13. UX: when `.git` is removed while a worktree other than the project's directory is chosen (of the shown project in Changes and Files, of the chosen worktree's project in the Terminal), the view returns to its starting place and shows "Worktree not available", also where the select is then hidden: it stands in the select's place. The chosen main worktree becomes "Project directory" without an alert, and a chosen project directory becomes the main worktree after `git init`.
14. UX: when focus is on a control that goes away with a repository, it moves to the view's Worktree or Directory select if that is still shown, else to the project select, else to the side pane's selected tab. Focus elsewhere does not move.
15. UX: a change of the shown project's repository is announced once, in the polite status of the shown view. Removed: Changes and Worktrees say their sentence of task 123, Files and the Terminal "<project> has no git repository". Added: every view says "<project> now has a git repository". With "Worktree not available" there is no second announcement. Changes of other projects and of the root alone are not announced. No toast.
16. UX: "Worktree not available" goes away with the next choice, a switch of project, pane or session, and when the project has a repository again.
17. UX: "Session directory", or "Project directory" where that is not the start, stays chosen in Files through switches of pane and session. A project switch and an app restart return to the start of criterion 2. The choice changes nothing in Changes, Worktrees or the Terminal.
18. UX: in Files of a project without git the select's visible label, accessible name and placeholder are "Directory". Lists that hold worktrees keep "Worktree", also in the Terminal.

## Gates

- G1 command: Files and the Terminal open and start in the right directory for a project without git, from the seh root, from inside the project and with nested projects (criteria 1-4)
- G2 command: open views follow a repository that comes or goes, with choice, typed text, shell and focus as described (criteria 5-7, 13-17)

## Architectural decisions

- The signal that updates the Tasks tab also tells the other views to read again. No second watcher and no polling of worktree lists: the watch already covers the registry and every entry's directory.
- The main process accepts a project's directory as a place only when the registry names it and it has no repository of its own. The window sends a name or a path; the path is checked as a worktree's is.
- The starting place is taken when Files is first shown for a session and at a project switch, and then kept as the shown place. It is not worked out again from whether the project has git, so the tree does not jump while an agent runs `git init`.
- The choice of Files between the two directories is kept apart from the worktree that Files, Changes and Worktrees share.
- This task and 123 are released together.
- The default place changes only for projects without git and only where Files has a select. A project with git keeps "Session directory" as the default; changing that is a decision of its own.
- No incompatible change to stored choices.

## UX/UI decisions

- Entries name the place, not what it lacks: "Project directory — <path>" beside the existing "Session directory — <path>". "no repository" as the name of a choice said nothing about where it leads.
- In Files of a project without git the tree follows the project select: one choice, not two. This replaces variant A of task 123, where the session directory was the default.
- One rule for the select instead of three cases: two different directories, two entries. The user always sees which one is shown and can go back.
- "Project directory" is listed first; the entry that is shown is selected, and "(default)" is no text of the app. After `git init` the list is that of a project with git; a session directory it would not offer stays in it while it is shown.
- Files has no bar for these two entries: the select is always there and names the place.
- With one directory there is nothing to choose, so Files has no select. In the Terminal the entry stays, because the list holds the places of all projects.
- The current Terminal entry stands for the session directory, as a current worktree does; with the session folder in a subfolder of the project it starts the shell in the session folder. `terminal.md` says so.
- Views change in place. An alert is used only when a choice of the user is taken away ("Worktree not available").
- New texts go into `STRINGS`; reuse `src/renderer/worktrees/WorktreeSelect.tsx`, `ForeignWorktreeBar` and `Select` with `closed` (ux-conventions).
