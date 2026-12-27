---
id: 108-feature-show-tasks-of-a-seh-directory-with-several-projects
title: Show tasks of a seh directory with several projects
status: todo
type: feature
depends: [107-feature-task-actions-without-seh-skills]
relates: [099-feature-tasks-tab-for-seh-projects, 100-feature-run-seh-skills-from-the-tasks-tab, 102-feature-search-seh-tasks-in-the-command-palette, 104-feature-choose-what-changes-compares-with, 106-feature-mark-changed-files-in-the-files-tree]
tracker:
ui: true
---

# Show tasks of a seh directory with several projects

## Abstract

seh can be installed in a directory of its own that serves one or more project repositories, listed in `seh.workspace.json`. The app does not know that layout. Since seh 4.0.0 such a directory can also hold a config shared by its projects, and the app then takes it for an ordinary project: a view on it or on a project's task directory shows an empty Tasks list, and a view on the project's repository finds no seh. This task makes the app recognise the layout, show the tasks of a chosen project, and leave the seh directory's own git repository alone. It is for engineers who keep seh outside the project repository.

## Terms

- **seh directory**: the directory that holds `seh.workspace.json` (the registry) and, when seh is installed, `.seh/`.
- **seh project**: one entry of the registry. It is not a project of the app's sidebar.
- **task directory**: where a seh project's own config and `docs/` are. With the registry's `artifacts` key it is `<artifacts.dir>/<name>` in the seh directory; without the key it is the project directory itself.

## Requirements

### Recognising the layout

- Both variants work: with the `artifacts` key (the seh directory may be a git repository, project repositories hold only code) and without it (each project repository holds its own task files).
- A view belongs to a seh directory when its directory is the seh directory, a directory below it, or a task worktree of a registered project. A repository below it that is not registered is an ordinary project, as in seh. Whether a directory is a seh directory, and which project a directory belongs to, follows the rules of the installed `.seh/scripts/workspace.cjs` and `config.cjs`.
- A registry decides over a config: the shared `harness.config.json` of a seh directory never makes it, or a directory below it, look like an ordinary project.
- The app reads the registry and the configs with its own code. It runs no script of the project for it.
- A directory that no registry covers behaves exactly as today.

### Tasks

- The Tasks tab, "Browse tasks" and the palette's Tasks group show the tasks of the chosen seh project, with that project's statuses and skill prefix.
- A task that has a worktree in the project's repository is marked **worktree**, also when the worktree holds no seh file. Its documents are then read from the task directory. Without the `artifacts` key they are read from the worktree, as today.
- Documents can be previewed only from the task folders of registered projects and their task worktrees.
- With the `artifacts` key, an archived task whose readable status is not `done` is unfinished: it is listed under its status, not under Archived.
- Run it, Do it and Check it are not offered in a seh directory yet, with or without seh present, and tracker content is not read there. **Insert prompt** works for a prompt file.

### Config of a project

- With `artifacts` the config is made of four files, a later one wins:
  1. `<seh directory>/harness.config.json`, shared by the projects;
  2. `<task directory>/harness.config.project.json`;
  3. `<seh directory>/harness.config.local.json`, optional;
  4. `<task directory>/harness.config.project.local.json`, optional.
- Without `artifacts` it is the full `harness.config.json` of the project, with the `harness.config.local.json` of the seh directory applied.
- The rules are those of the installed `.seh/scripts/config.cjs`, which differ in places between the variants. With `artifacts`:
  - objects merge key by key, other values replace, and a plain value over an object is an error;
  - a project's `"tracker": null` removes the shared tracker, another `kind` replaces it whole, the same or no `kind` merges with it;
  - a local tracker login gives no tracker to a project that has none;
  - when any file sets `agents.git`, the operations none of them sets are on;
  - a key in a file where it does not belong is an error.
- An error concerns one project when it is in that project's files or their places, and all projects when it is in a file of the seh directory. The tab names the file and the reason. A project's error does not touch the other projects.
- seh is present for a project (task 107) when the seh directory has `.seh/` and the project's config exists: with `artifacts` both the shared and the project file, without it the project's own file. A project without that is shown as task 107 shows one without seh: statuses from its config when that exists, else the defaults. Its tasks are always read from its task directory, never found by `docs/features` in its repository.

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

### Problems in the registry

- An empty registry: the Tasks tab says that there are no projects and names the `/<prefix>setit` command, with the prefix from the config or `.seh/PREFIX`; when neither can be read, it names the setup skill without inventing a prefix. Sessions and Files work.
- An unreadable or invalid registry: the Tasks tab shows the reason and the same pointer.
- A registered directory that is missing or is not a repository: the tasks that can be read are shown, and the tab names the directory. Other projects are shown too.

### Keeping current

- Without a restart or manual refresh the view follows: a project added to or removed from the registry, a change in any of the config files, also one created or removed, `.seh/` appearing or disappearing, changed task files, a new or removed task worktree, and a missing project directory that appears.
- The same holds when `/<prefix>moveit` moves a project's seh files into the seh directory or back, and when the registry gets its `artifacts` key. A project keeps its choice by name. While files are being moved the view may show a problem, but never the tasks of another project.

### Git of the seh directory

- The app does nothing with a repository whose top level is a seh directory, also while its registry cannot be read. In that directory, and in any directory below it that belongs to the same repository, Changes, branches, commits, worktrees, change marks and the dimming of ignored files behave as outside a repository, with no message about that repository.
- Commit, push and commit-and-push there are refused in the main process, not only hidden.
- A project repository below the seh directory is a repository as usual.
- The base branch comes from the composed config of the project whose repository is shown. It is never applied to another repository.

### Documentation

- `docs/guide/se-harness.md` describes the layout, the config files, the selector, how the choice is remembered, and that git of the seh directory is left to the user. The sentence that multi-project directories are not supported is removed, and the setup skill is named `/_setit`. `docs/guide/files.md` and `docs/guide/changes.md` are corrected where they differ.

### Out of scope

- Task actions, links to sessions and dependencies between projects (task 109); project repositories in Changes, Files and Worktrees when the view is on the seh directory (task 110); tracker reads (task 111).
- A former seh directory whose registry was removed: it is an ordinary directory, as in seh.
- One merged list of all projects. Tasks that belong to no project. Any git operation on, or detection notice about, the seh directory's repository.

## Acceptance criteria

1. For valid registries with and without `artifacts`, and for each kind of invalid entry the script refuses, the app's reading gives the same projects and directories, or refuses the same registry, as the installed `.seh/scripts/workspace.cjs`. The test runs the real script. A repository below the seh directory that is not registered behaves as an ordinary project.
2. A view on the seh directory, on a project directory, on a task directory and on a task worktree of the project each finds the same seh directory and project, in both variants where the place exists.
3. With `artifacts`, the list holds the tasks of `projects/<name>/docs`, and a custom `artifacts.dir` is respected. Statuses that differ from the defaults and between projects, set in the shared file, a project file or both, are used for the right project, and so is the prefix.
4. With `artifacts`, a task with a worktree that holds no seh file is marked worktree and its documents open. A worktree without a matching task adds no row.
5. An archived task with status `in review` is listed under `in review` with `artifacts`; an archived `done` task is under Archived; in an ordinary project the archived `in review` task stays under Archived.
6. A document path outside the task folders of registered projects is refused by the main process, including a path in a project that was removed from the registry.
7. With two projects the selector switches the list; with one there is no selector.
8. After a restart a session shows its last chosen project. A session created while session X is open starts with X's project; changing X afterwards does not change it; a session whose directory lies in a project starts with that project.
9. When the chosen project is removed from the registry while the view is open, the view shows the last chosen registered project, else the first.
10. An empty registry, broken JSON and an entry whose directory is missing each show their own text. In the last case the tasks of all projects whose files are readable are listed.
11. Adding a project to the registry, changing a status in the task directory, creating a task worktree, and creating a missing project directory each update an open Tasks tab without a refresh.
12. In a seh directory that is a repository with changes, Changes, Worktrees, branches and marks are as outside a repository, also from `projects/<name>`; files it ignores are not dimmed; commit and push requests sent straight to the main process change nothing.
13. A session in a project directory still shows that repository in Changes, with the base branch of that project's config, also when the config is in the task directory.
14. In a seh directory no script of the project is started by opening Tasks, the palette or Files.
15. In a seh directory of the 4.0.0 form (shared root config, one task in `projects/app`), a view on the root, on `projects/app` and on the `app` repository each lists that task. None of them shows the empty list of an ordinary project.
16. For the same sets of config files, in both variants, the app's composed config equals the one of the installed `.seh/scripts/config.cjs`, or both refuse it. The sets cover each of the four files setting one key, a removed, replaced and extended tracker, a local tracker login with and without a tracker, a partial `agents.git`, a misplaced key, a plain value over an object, an old full config in the task directory, and a local file in a project. The test uses the installed module's `compose` and `load`.
17. With `app`'s project file broken, `app` shows the error with the file name while the tasks, statuses and base branch of `web` are unchanged. With the shared file broken, both show it. Repairing the file clears the error without a refresh.
18. A change in each of the four config files updates an open Tasks tab without a refresh.
19. With `.seh/` missing, or with a project's config missing, that project's tasks are listed with the default statuses, or with those of its config when only `.seh/` is missing.
20. While a view is open, moving a project's files from its repository to `projects/<name>` with the registry changed to `artifacts`, and back, ends with the same tasks shown from the new place, for the same chosen project, without a restart.
21. An ordinary project has the same list, documents, actions, tracker reading, Changes and Files as before; the existing tests for them pass unchanged.

- UX: with two or more projects the Tasks tab shows a select labelled "seh project" above the search; its accessible name is the same, and it is operable with the keyboard alone.
- UX: with two or more projects the select stays in the list column, keeps focus and is not mounted anew while the chosen project is loading, has no tasks, is unreadable, fails to read, or has a config or directory error.
- UX: after a choice, no row or document of the previous project is shown, and "Showing tasks of <name>" is announced once the new tasks are shown.
- UX: removing the chosen project with the Tasks tab open shows the toast naming the old and the shown project, also when one project remains; removing the last one shows the empty-registry state and no toast.
- UX: an empty and an invalid registry each show the text of **UX/UI decisions**, naming the setup command with the known prefix, or "the seh setup skill" without one.
- UX: a config error names the file by its path from the seh directory when it concerns the chosen project; a missing or non-repository directory is named, with which of the two it is, whatever project is chosen.
- UX: a selected unfinished task in a seh directory shows the "not available in a seh directory yet" line and no other "No actions" line and no line about plain prompts, with and without `.seh/`; a finished task shows none.
- UX: with two or more projects the palette's Tasks heading names the chosen project; with one it is "Tasks".
- UX: with a long project name at the narrowest pane width, the select does not overflow the list column.
- UX: in a seh directory with a tracker there is no consent banner and no tracker read control; a document kept in the tracker says so with the item link, and Insert prompt for it is disabled with the reason "Prompt is kept in <tracker>".
- UX: with a long project name the whole name can be read from the select's tooltip and the palette heading's tooltip.

## Architectural decisions

- One locator in the main process answers, for any directory: seh directory, project, task directory, code directory and git common directory. All callers use it, so the variants are told apart in one place. In an ordinary project the answers are one directory.
- The app does not run `workspace.cjs` or `config.cjs`, because it runs no project script without consent. The contract tests guard against drift when `.seh/` is updated.
- The registry is looked for before the config, because the shared file has the same name as the config of an ordinary project.
- Config errors are kept per project, so the list, the selector and the base branch of the others go on working.
- The seh directory's repository is excluded where the app asks "which repository is this", not in each view. Callers that ask git directly (ignored files, task worktrees) follow the same rule.
- The choice is held outside the Tasks tab, because task 110 uses the same choice for Changes, Files and Worktrees. It is stored like the comparison choice of 104 and removed with the session.
- A session's starting project is fixed at creation, so a later change elsewhere cannot move it.
- Interface text must not use "workspace" for a seh directory (in the app it is a frame on the canvas), and must keep a seh project apart from a project of the sidebar.
- No database migration and no new dependency. No existing behaviour, config or contract is removed or changed incompatibly.

## UX/UI decisions

- **Selector.** With two or more projects, a labelled select "seh project" is the first line of the list column, above the search, in the look of the Worktree select (`Select` of `ui/Forms`; `src/renderer/worktrees/WorktreeSelect.tsx:101`). The label keeps it apart from a project of the sidebar. Options are the registry names in registry order; a long name is cut with an ellipsis in the trigger. A name cut in the trigger is shown whole in a tooltip; the option list shows whole names.
- **Layout with the selector.** With two or more projects the panel keeps its two columns in every project state, and the select is never mounted anew. Loading, a failed read, an unreadable project and an empty list are said in the list column under the select, with their Retry or Refresh button; the search stays, and the document column is empty. With one project the full-panel states are as today (`State`, `src/renderer/tasks/TasksPanel.tsx:109`). Until the registry is read for the first time the full-panel loading state is shown.
- **Switching.** Focus stays on the select. At once the previous project's rows and document are cleared, the search field shows the new project's search, and the list column says "Loading tasks…". When the tasks are shown, the selected task of that project is shown too and a polite status says "Showing tasks of <name>"; after a failed read the error is announced instead. Tab order: select, search, Refresh, banner buttons, list.
- **Fallback.** When the chosen project leaves a readable registry while the Tasks tab is open, a toast says "<old> is no longer a seh project here. Showing <new>.", also when the select disappears with it. With no project left the empty-registry state is shown without a toast. A closed tab or a restart switches silently. While the registry is unreadable or invalid the choice is kept and nothing falls back.
- **Registry problems.** A full-panel state like today's (`State`). Empty: "No projects in seh.workspace.json. Run /<prefix>setit to add one." Unreadable or invalid: "Can't read seh.workspace.json. <reason> Run /<prefix>setit to fix it." Without a known prefix, "Run the seh setup skill" replaces "Run /<prefix>setit". The empty state has a Refresh button, the unreadable or invalid state a Retry button. <reason> is the app's own sentence about what is wrong and ends with a period.
- **Project problems.** The existing error banners with Retry above the list. A config error, "Can't read <file>. <reason>", is shown when it concerns the chosen project. A directory problem, "<directory>: Directory not found" or "<directory>: Not a git repository", is shown for every such registered directory whatever project is chosen. <file> and <directory> are paths from the seh directory.
- **No actions.** Every unfinished task shows one line in place of the action buttons: "Run it, Do it and Check it are not available in a seh directory yet." It replaces every "No actions: …" line. A finished task says nothing, as today. The line of task 107 about plain prompts is not shown there, also without seh.
- **Tracker.** No consent banner, "Show <tracker> item", "Open <KEY>" row, reading menu or tracker failure banner. The item link stays. A document kept in the tracker says "The <kind> is kept in <tracker>." with the link and no Retry. A task with a tracker status has the "status not read" chip, never "reading status…". **Insert prompt** works as today for a prompt file; for a prompt kept in the tracker it is disabled with the reason "Prompt is kept in <tracker>", also from the row menu and Enter.
- **Palette.** "Browse tasks" is offered in a seh directory also with an empty or invalid registry, so the reason can be reached. The Tasks group lists the chosen project; with two or more projects its heading is "Tasks · <name>", also the group's accessible name. A long name is cut in the heading, with the whole name in a tooltip. Rows get no new chip.
- **Wording.** Interface text does not call a seh directory a "workspace"; only the file name `seh.workspace.json` holds the word. All new text is in `STRINGS`.
