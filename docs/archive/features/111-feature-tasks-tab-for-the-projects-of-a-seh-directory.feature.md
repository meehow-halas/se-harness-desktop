---
id: 111-feature-tasks-tab-for-the-projects-of-a-seh-directory
title: Tasks tab for the projects of a seh directory
status: done
type: feature
depends: [107-feature-offer-run-it-and-do-it-for-a-task-with-an-open-change, 108-feature-extract-task-running-and-session-takeover-from-projectsview, 109-feature-task-actions-without-seh-skills, 110-feature-show-tasks-of-a-seh-directory-with-several-projects]
relates: [112-feature-run-tasks-from-a-seh-directory-with-several-projects, 113-feature-changes-files-and-worktrees-for-the-chosen-seh-project, 099-feature-tasks-tab-for-seh-projects, 100-feature-run-seh-skills-from-the-tasks-tab, 102-feature-search-seh-tasks-in-the-command-palette]
tracker:
ui: true
---

# Tasks tab for the projects of a seh directory

## Abstract

After task 110 the app recognises a seh directory and its projects, but a view on it still shows an empty Tasks list, and a view on a project's repository may find no tasks. This task shows the tasks of a chosen seh project in the Tasks tab and the command palette, lets the user choose the project, and shows where work is waiting. It is for engineers who keep seh outside the project repository.

Terms (seh directory, seh project, task directory, seh is present) are those of task 110.

## Requirements

### Release

- Tasks 110, 111, 112 and 113 are released together; none of them reaches users alone. Until 112 is built, the tab shows in a seh directory no Run it, Do it or Check it, no text about their absence, and neither the information line of task 109 nor **Copy install command**, so that no command without a project can be inserted and no line speaks of actions that are not there.

### Tasks

- The Tasks tab, "Browse tasks" and the palette's Tasks group show the tasks of the chosen seh project, with that project's statuses and skill prefix.
- A task that has a worktree in the project's repository is marked **worktree**, also when the worktree holds no seh file. Its documents are then read from the task directory. Without the `artifacts` key they are read from the worktree, as today.
- Documents can be previewed only from the task folders of registered projects and their task worktrees.
- With the `artifacts` key, an archived task whose readable status is not `done` is unfinished: it is listed under its status, not under Archived, and it is in the palette's Tasks group like any other unfinished task. Without the key both places treat archived tasks as today.
- Tracker content is not read in a seh directory yet (task 114). **Insert prompt** works for a prompt file.
- The mark and the text of an open change (task 107) are shown there too.
- The tasks of a project where seh is not present are listed too, in each of the three cases of task 109, with the statuses of task 110. They are always read from its task directory, never found by `docs/features` in its repository. With `artifacts`, a missing shared file beside `.seh/` and the project's file is no config error here. The information line of the case and **Copy install command** come with task 112.
- The exception of task 109 for directories under a `seh.workspace.json` ends: a seh directory and its projects follow this task, and a repository below it that is not registered follows task 109 like any ordinary project.
- A config error is shown with the file and the reason.

### Choosing the project

- With two or more registered projects, the Tasks tab has a selector. With one there is none.
- The choice belongs to a session and is kept after an app restart. A workspace or project pane has its own choice.
- A new session gets its choice when it is created, from the first that applies:
  1. the project its own directory lies in;
  2. the choice of the session that is open, when both are in the same seh directory;
  3. the last project chosen in that seh directory;
  4. the first project in the registry.
- A workspace or project pane without a choice of its own starts from rules 1, 3 and 4.
- Changing the project in one session changes no other existing session or pane.
- When the chosen project leaves the registry, the view falls back to rules 3 and 4.
- Selection, search and open groups of the list are kept per project.

### Work waiting in each project

- Each project in the selector carries a count of its most urgent tasks, for example "app · 2 in review": the number of its tasks in `in review`; when there are none, in `implemented`; when there are none, in `in progress`; else no count. The word is the project's own status name.
- Archived tasks count only when they are listed under that status. A task whose status is not known, such as one kept in a tracker and not read, is not counted. A project whose config or tasks cannot be read has no count, never a zero.
- The count goes by the status alone. A task in `in review` or `implemented` with an open change (task 107) is counted there although it waits to be built, because the logs of projects that are not chosen are not read. The guide says so.
- The counts of all projects follow the files while the Tasks tab is open, not only those of the chosen one.

### Problems in the registry

- An empty registry: the Tasks tab says that there are no projects and names the setup command by the rule of task 109, with the prefix from the shared config or the `.seh/PREFIX` of the seh directory. Sessions and Files work.
- An unreadable or invalid registry: the Tasks tab shows the reason and the same pointer.
- A registered directory that is missing or is not a repository: the tasks that can be read are shown, and the tab names the directory. Other projects are shown too.

### Keeping current

- Without a restart or manual refresh the view follows: a project added to or removed from the registry, a change in any of the config files, also one created or removed, `.seh/` appearing or disappearing, changed task files, a new or removed task worktree, and a missing project directory that appears.
- The same holds when `/<prefix>moveit` moves a project's seh files into the seh directory or back, and when the registry gets its `artifacts` key. A project keeps its choice by name. While files are being moved the view may show a problem, but never the tasks of another project.

### Another version of seh

- The line of task 107 about a newer or unknown seh version is shown by the `.seh/VERSION` of the seh directory, once, whatever project is chosen. The list and the selector work as with a known version.

### Documentation

- `docs/guide/se-harness.md` describes the selector, its counts and how the choice is remembered. The sentence that multi-project directories are not supported is removed, and the setup skill is named `/_setit`.

### Out of scope

- Task actions, links to sessions and dependencies between projects (task 112). The project choice in Changes, Files and Worktrees (task 113). Tracker reads (task 114).
- One merged list of all projects. Tasks that belong to no project. Counts outside the selector.

## Acceptance criteria

1. With `artifacts`, the list holds the tasks of `projects/<name>/docs`, and a custom `artifacts.dir` is respected. Statuses that differ from the defaults and between projects, set in the shared file, a project file or both, are used for the right project, and so is the prefix.
2. With `artifacts`, a task with a worktree that holds no seh file is marked worktree and its documents open. A worktree without a matching task adds no row.
3. An archived task with status `in review` is listed under `in review` with `artifacts`; an archived `done` task is under Archived; in an ordinary project the archived `in review` task stays under Archived. The palette lists the first and neither of the other two.
4. A document path outside the task folders of registered projects is refused by the main process, including a path in a project that was removed from the registry.
5. With two projects the selector switches the list; with one there is no selector.
6. After a restart a session shows its last chosen project. A session created while session X is open starts with X's project; changing X afterwards does not change it; a session whose directory lies in a project starts with that project.
7. When the chosen project is removed from the registry while the view is open, the view shows the last chosen registered project, else the first.
8. An empty registry, broken JSON and an entry whose directory is missing each show their own text. In the last case the tasks of all projects whose files are readable are listed.
9. Adding a project to the registry, changing a status in the task directory, creating a task worktree, and creating a missing project directory each update an open Tasks tab without a refresh.
10. In a seh directory no script of the project is started by opening Tasks, the palette or Files.
11. In a seh directory of the 4.0.0 form (shared root config, one task in `projects/app`), a view on the root, on `projects/app` and on the `app` repository each lists that task. None of them shows the empty list of an ordinary project.
12. With `app`'s project file broken, `app` shows the error with the file name while the tasks and statuses of `web` are unchanged. With the shared file broken, both show it. Repairing the file clears the error without a refresh.
13. A change in each of the four config files updates an open Tasks tab without a refresh.
14. With `.seh/` missing, or with a project's config missing, that project's tasks are listed with the default statuses, or with those of its config when only `.seh/` is missing. With `artifacts` and only the shared file missing, every project with its own file lists its tasks, with no config error. In none of these cases is there an information line or **Copy install command** before task 112.
15. While a view is open, moving a project's files from its repository to `projects/<name>` with the registry changed to `artifacts`, and back, ends with the same tasks shown from the new place, for the same chosen project, without a restart.
16. With `app` holding two tasks `in review` and one `implemented`, `web` one `in progress`, and `docs` only `todo` and `done` tasks, the selector gives 2 with the in-review name of `app`, 1 with the in-progress name of `web`, and nothing for `docs`. Other status strings of a project are used in its count. With `app` chosen, a status changed in `web` changes the count of `web` without a refresh. An open change in the log of one of the two `in review` tasks leaves the count at 2.
17. A project with a broken config, and one whose tasks all have an unread tracker status, has no count.
18. With a newer major `.seh/VERSION` in the seh directory the line of task 107 is shown once, for each chosen project, and the list is the same.
19. An ordinary project has the same list, documents, actions, tracker reading and palette as before, except that several error banners above the list are one; the existing tests for the rest pass unchanged.
20. A repository below a seh directory that is not registered shows tasks, the information line and plain prompts as task 109 does in any ordinary project.

- UX: with two or more projects the Tasks tab shows a select labelled "seh project" above the search; its accessible name is the same, and it is operable with the keyboard alone.
- UX: with two or more projects the select stays in the list column, keeps focus and is not mounted anew while the chosen project is loading, has no tasks, is unreadable, fails to read, or has a config or directory error.
- UX: after a choice, no row or document of the previous project is shown, and "Showing tasks of <name>" is announced once the new tasks are shown.
- UX: removing the chosen project with the Tasks tab open shows the toast naming the old and the shown project, also when one project remains; removing the last one shows the empty-registry state and no toast; with several views of the seh directory open, one toast is shown.
- UX: an empty and an invalid registry each show the text of **UX/UI decisions**, naming the setup command with the known prefix, or "the seh setup skill" without one.
- UX: a config error names the file by its path from the seh directory when it concerns the chosen project; a missing or non-repository directory is named, with which of the two it is, whatever project is chosen.
- UX: with two or more projects the palette's Tasks heading names the chosen project; with one it is "Tasks".
- UX: with a long project name at the narrowest pane width, the select does not overflow the list column.
- UX: with the list column narrower than 240 px the "seh project" label stands above the select, else left of it; the select keeps focus while the pane is resized.
- UX: in a seh directory with a tracker there is no consent banner and no tracker read control; a document kept in the tracker says so with the item link, and Insert prompt for it is disabled with the reason "Prompt is kept in <tracker>".
- UX: with a long project name the whole name can be read from the select's tooltip and the palette heading's tooltip.
- UX: each selector option gives its name and count, visually and to a screen reader; at the narrowest pane width with a long project name and a long status name nothing overflows, and the whole text is in a tooltip.
- UX: a list row and a palette row of a task with an open change carry the "changed" chip, in the place given in **UX/UI decisions**, as part of the row's accessible name.
- UX: when the registry drops to one project, loses its last project or becomes invalid, and when a Retry or Refresh button goes away, focus is on the control given in **UX/UI decisions**, never on the document body.
- UX: the closed "seh project" trigger is read with its label, the project name and the count; in the open list a long name and count are shown whole.
- UX: an empty chosen project names its own `docs/features` from the seh directory; a project whose tasks cannot be read shows its problem and no "No tasks yet".
- UX: before task 112 a task with an open change shows the chip, "Changes to build" and **Show log**, and no explanation or "log was not read" line.
- UX: the list column shows its lines and banners in the order of **UX/UI decisions**.
- UX: with two or more problems of a project the list column shows one error banner with one line for each and one Retry; at the smallest window the list keeps 4 rows or the column scrolls, and every line can be read with the keyboard.

## Architectural decisions

- The snapshot names the seh project it belongs to, so a late answer for the previous project cannot be shown under the new one.
- The choice is held outside the Tasks tab, because task 113 uses the same choice for Changes, Files and Worktrees. It is stored like the comparison choice of 104 and removed with the session.
- A session's starting project is fixed at creation, so a later change elsewhere cannot move it.
- Interface text must not use "workspace" for a seh directory (in the app it is a frame on the canvas), and must keep a seh project apart from a project of the sidebar.
- The counts come from the statuses alone: no log, prompt or tracker is read for a project that is not chosen. An open change therefore cannot be told apart in them; the list of the chosen project marks it.
- One count per project, of the step closest to done, because the selector answers "where am I needed", not "how much is there".
- Released with 110, 112 and 113: a list without actions, or Tasks for one project beside empty Changes, would be true for one release only. The information line of task 109 speaks of what the actions insert, so it is built with them in 112.
- No database migration and no new dependency. No config key and no stored data is removed.
- **Incompatible changes**, all but the last in a seh directory: a view on it, on a task directory or on a registered project's repository shows the tasks of the chosen seh project instead of those found by the nearest config. The tracker is not read there and its consent question and read controls are gone until task 114. In ordinary projects only the error banners above the list change: several become one with one Retry.

## UX/UI decisions

- **Selector.** With two or more projects, a labelled select "seh project" is the first line of the list column, above the search, in the look of the Worktree select, with its visible label inline, left of the trigger (`Select` of `ui/Forms`; `src/renderer/worktrees/WorktreeSelect.tsx:101`). The label keeps it apart from a project of the sidebar. When the list column is narrower than 240 px, the label stands above the trigger, left-aligned, and the trigger takes the full width; resizing mounts nothing anew. Options are the registry names in registry order; a long name is cut with an ellipsis in the trigger. Each option and the trigger show the name and, when the project has one, its count: "app · 2 in review", with that project's status name. A project without a count shows its name only, with no placeholder. The accessible name of an option is "<name>, <n> <status>". When space runs out the name is cut first; the count takes at most half of the line and is cut after that. A cut trigger has the whole text in a tooltip. Options stay in registry order. A count that changes is not announced. `SelectOption` gets an optional detail with a visible text and a spoken text; the option and the closed trigger show the label, "·" and the visible text, and are read as "<name>, <spoken text>". The closed trigger is read with "seh project" and that value. Selects without a detail are unchanged. In the open option list names and details wrap instead of being cut.
- **Layout with the selector.** With two or more projects the panel keeps its two columns in every project state, and the select is never mounted anew. Loading, a failed read, an unreadable project and an empty list are said in the list column under the select, a failed read and an unreadable project with a Retry button; an empty list has no button, the toolbar has Refresh; the search stays, and the document column is empty. With one project the full-panel states are as today (`State`, `src/renderer/tasks/TasksPanel.tsx:109`). Until the registry is read for the first time the full-panel loading state is shown.
- **Focus.** When the app removes the control that has focus, or the content that holds it, focus moves to the "seh project" select; without one, to the selected task's row, else the search field; in a full-panel state, to its button. An open menu or option list of a removed control closes. Focus never lands on the document body, and focus elsewhere does not move. A target that another task names for a control replaces this rule for that control (tasks 107, 109, 112, 114).
- **Empty and unreadable project.** When the chosen project's tasks were read and there are none, the list column says "No tasks yet. Specs in <task directory>/docs/features appear here.", with the path from the seh directory; a directory banner does not hide it. When they cannot be read, only the banner is shown: the config or directory problem, else "<path>: <reason>" with Retry.
- **Order in the list column.** Select; search and Refresh; seh version line; consent banner; tracker failure banner; one project-problem banner; then loading, empty, "No tasks match" or the list. Tab order follows it. Tasks 112 and 114 add their lines at their places.
- **Open change before task 112.** A task with an open change shows the "changed" chip, "Changes to build" and **Show log** of task 107, the last two under the action row. The explanation line and the "log was not read" line describe action buttons and appear only with them (task 112). A log kept in the tracker is not read, so it gives no chip and no list.
- **Switching.** Focus stays on the select. At once the previous project's rows and document are cleared, the search field shows the new project's search, and the list column says "Loading tasks…". When the tasks are shown, the selected task of that project is shown too and a polite status says "Showing tasks of <name>"; after a failed read the error is announced instead.
- **Fallback.** When the chosen project leaves a readable registry while the Tasks tab is open, a toast says "<old> is no longer a seh project here. Showing <new>.", also when the select disappears with it. With no project left the empty-registry state is shown without a toast. A closed tab or a restart switches silently. While the registry is unreadable or invalid the choice is kept and nothing falls back. There is one toast for each removed project of a seh directory, however many views showed it, and only when at least one of them has the Tasks tab open.
- **Registry problems.** A full-panel state like today's (`State`). Empty: "No projects in seh.workspace.json. Run /<prefix>setit in a harness in the seh directory to add one." Unreadable or invalid: "Can't read seh.workspace.json. <reason> Run /<prefix>setit in a harness in the seh directory to fix it." Without a known prefix, "Run the seh setup skill" replaces "Run /<prefix>setit". The empty state has a Refresh button, the unreadable or invalid state a Retry button. <reason> is the app's own sentence about what is wrong and ends with a period.
- **Project problems.** All current problems (config error, folder errors, directory problems in registry order, read failure) are lines of one error banner with one Retry, in an ordinary project too; with one problem it looks as today. The lines scroll beyond 6 caption lines and are then a tab stop. A directory line that stays across a switch is not announced again. The list keeps at least 4 rows; below that the list column scrolls. A config error, "Can't read <file>. <reason>", is shown when it concerns the chosen project. A directory problem, "<directory>: Directory not found" or "<directory>: Not a git repository", is shown for every such registered directory whatever project is chosen. <file> and <directory> are paths from the seh directory.
- **Tracker.** No consent banner, "Show <tracker> item", "Open <KEY>" row, reading menu or tracker failure banner. The item link stays. A document kept in the tracker says "The <kind> is kept in <tracker>." with the link and no Retry. A task with a tracker status has the "status not read" chip, never "reading status…". **Insert prompt** works as today for a prompt file; for a prompt kept in the tracker it is disabled with the reason "Prompt is kept in <tracker>", also from the row menu and Enter.
- **Palette.** "Browse tasks" is offered in a seh directory also with an empty or invalid registry, so the reason can be reached. The Tasks group lists the chosen project; with two or more projects its heading is "Tasks · <name>", also the group's accessible name. A long name is cut in the heading, with the whole name in a tooltip. Rows get no chip for the project. A task with an open change carries the neutral text chip "changed" of task 107, as in an ordinary project: in the list the first chip after the title, in the palette after the status chip.
- **Wording.** Interface text does not call a seh directory a "workspace"; only the file name `seh.workspace.json` holds the word. All new text is in `STRINGS`.
