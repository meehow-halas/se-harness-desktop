---
id: 108-feature-show-tasks-of-a-seh-directory-with-several-projects
title: Recognise a seh directory with several projects
status: todo
type: feature
depends: [107-feature-task-actions-without-seh-skills, 113-feature-extract-task-running-and-session-takeover-from-projectsview]
relates: [114-feature-tasks-tab-for-the-projects-of-a-seh-directory, 109-feature-run-tasks-from-a-seh-directory-with-several-projects, 110-feature-changes-files-and-worktrees-for-the-chosen-seh-project, 099-feature-tasks-tab-for-seh-projects, 104-feature-choose-what-changes-compares-with, 106-feature-mark-changed-files-in-the-files-tree]
tracker:
ui: true
---

# Recognise a seh directory with several projects

## Abstract

seh can be installed in a directory of its own that serves one or more project repositories, listed in `seh.workspace.json`. The app does not know that layout: it takes the seh directory's config, shared by its projects since seh 4.0.0, for the config of an ordinary project, finds no config for a project repository whose config is in the seh directory, and offers git operations on the seh directory's own repository. This task makes the app recognise the layout, read each project's config, use the right base branch, and leave the seh directory's repository alone. Tasks 114 and 109 to 111 build the interface on it. It is for engineers who keep seh outside the project repository.

## Terms

- **seh directory**: the nearest directory, from the given one upwards, that holds `seh.workspace.json` (the registry) and counts by the rule of `locate` in `.seh/scripts/config.cjs`:
  - without a `.git` in it, it always counts, also with a broken registry;
  - with a `.git` in it, it counts when the registry has the `artifacts` key, and also when the registry is not valid JSON, because then it cannot be told;
  - a git repository whose registry is valid JSON without `artifacts` is an ordinary directory, and the search goes on above it.

  Whether it holds `.seh/` does not matter for this.
- **seh project**: one entry of the registry. It is not a project of the app's sidebar.
- **task directory**: where a seh project's own config and `docs/` are. With the registry's `artifacts` key it is `<artifacts.dir>/<name>` in the seh directory; without the key it is the project directory itself.
- **ordinary project**: one that no seh directory covers, or a repository below a seh directory that is not registered.

## Requirements

### Release

- Tasks 108, 114, 109 and 110 are released together; none of them reaches users alone. Without 114 and 110 this task would only take the repository of the seh directory out of Changes and Worktrees and give nothing in its place.

### Recognising the layout

- Both variants work: with the `artifacts` key (the seh directory is a git repository, project repositories hold only code) and without it (each project repository holds its own task files).
- A view belongs to a seh directory when its directory is the seh directory, a directory below it, or a task worktree of a registered project. A repository below it that is not registered is an ordinary project, as in seh. Which project a directory belongs to follows the rules of the installed `.seh/scripts/workspace.cjs` and `config.cjs`.
- A registry decides over a config: the shared `harness.config.json` of a seh directory never makes it, or a directory below it, look like an ordinary project.
- The app reads the registry and the configs with its own code. It runs no script of the project for it.
- A directory that no registry covers behaves exactly as today.
- The Tasks tab, "Browse tasks" and the palette's Tasks group do not change in this task, in any directory; task 114 moves them to the new reading.
- What is read follows the files: a changed registry or config counts from the next read, without a restart.

### Config of a project

- The app takes only these values from a config: the status names, the skill prefix, the base branch, whether the Designer is enabled, and the tracker (`agents.tracker`). Task 109 adds `agents.git`.
- With `artifacts` the config is made of four files, a later one wins:
  1. `<seh directory>/harness.config.json`, shared by the projects;
  2. `<task directory>/harness.config.project.json`;
  3. `<seh directory>/harness.config.local.json`, optional;
  4. `<task directory>/harness.config.project.local.json`, optional.
- Without `artifacts` it is the full `harness.config.json` of the project, with the `harness.config.local.json` of the seh directory applied.
- Whenever seh accepts the files, each of these values equals the one the installed `.seh/scripts/config.cjs` gives, in both variants. With `artifacts` that means:
  - a project's `"tracker": null` removes the shared tracker, another `kind` replaces it whole, the same or no `kind` merges with it;
  - status names and the Designer switch merge key by key, the project file over the shared one;
  - the prefix comes only from the shared file and the base branch only from the project file;
  - of these values the local files can set only the tracker's `user`, and only for a project that has a tracker.
- A value in a file where seh does not allow it is not used. Not every file seh refuses is an error in the app: about something the app does not read it says nothing, and seh reports it when a command runs.
- These are errors in the app: a file it needs that cannot be read or is not a JSON object; an old full `harness.config.json` in the task directory in place of the project file; and every tracker setting that seh refuses. With an error the project has no tracker, so nothing is read and no consent is asked, because consent is tied to the address.
- An error concerns one project when it is in that project's files or their places, and all projects when it is in a file of the seh directory. It is given with the file and the reason. A project's error does not touch the other projects.
- seh is present for a project (task 107) when the seh directory has `.seh/` and the project's config exists: with `artifacts` both the shared and the project file, without it the project's own file. Without that, statuses come from the project's config when that exists, else they are the defaults.
- With `artifacts`, a missing shared file is not a config error in the app. When `.seh/` and the project's file exist, seh is installed but not set up (task 107); the statuses the project's file sets count, the others are the defaults.

### Problems in the registry

- An empty registry gives no projects. An unreadable or invalid one gives the reason. The directory is a seh directory in both cases.
- When an entry's directory is missing or is not the top level of a git repository, the answer names the entry and which of the two it is, and still gives the other projects. seh refuses the whole registry in these two cases and for an empty one; the app does not, because the user needs to see what can be read. Every other registry seh refuses is invalid in the app too.

### Git of the seh directory

- The app does nothing with a repository whose top level is a seh directory, also while its registry cannot be read. In that directory, and in any directory below it that belongs to the same repository, branches, commits, worktrees, change marks and the dimming of ignored files behave as outside a repository.
- There Changes and the Worktrees tab show one short state in place of an empty list: git of this directory is left to seh and to the user. The app shows no files, counts or commands of that repository. Files says nothing. Task 110 then puts the chosen project's changes and worktrees in the place of this state.
- A directory that is outside any repository keeps today's text.
- Commit, push and commit-and-push there are refused in the main process, not only hidden.
- A project repository below the seh directory is a repository as usual.
- The base branch comes from the composed config of the project whose repository is shown. It is never applied to another repository.

### Another version of seh

- The declared seh version and its rules are those of task 112, with `.seh/VERSION` of the seh directory. The registry and the configs are read by the rules the app knows, whatever that version is.
- When such a reading is refused and the installed seh has another major version than declared, or an unknown one, the reason also names it, because the file may be valid for that seh. seh 3 with `artifacts`, for example, keeps a full config per project, which seh 4 refuses.
- The exclusion of the seh directory's repository holds for every version.

### Documentation

- `docs/guide/se-harness.md` describes the layout, the config files and that git of the seh directory is left to seh and the user, also with `artifacts.commit` off. `docs/guide/files.md` and `docs/guide/changes.md` are corrected where they differ.

### Out of scope

- Everything in the Tasks tab and the palette, and the choice of a project (task 114). Task actions, links to sessions and dependencies between projects (task 109). Project repositories in Changes, Files and Worktrees when the view is on the seh directory (task 110). Tracker reads (task 111).
- A former seh directory whose registry was removed: it is an ordinary directory, as in seh.
- Viewing or committing the seh files in the app, also a read-only view of their changes. Any git operation on the seh directory's repository.
- Checking a config for everything seh checks.

## Acceptance criteria

1. For valid registries with and without `artifacts`, and for each kind of registry the script refuses except the three cases below, the app's reading gives the same projects and directories, or refuses the same registry, as the installed `.seh/scripts/workspace.cjs`. The test runs the real script. The three cases are tested apart, without the script: with one directory missing, and with one that is not the top level of a repository, the app gives the other projects and names the entry and the case; with `"projects": {}` it gives no projects and no error. A repository below the seh directory that is not registered behaves as an ordinary project.
2. A view on the seh directory, on a project directory, on a task directory and on a task worktree of the project each finds the same seh directory and project, in both variants where the place exists.
3. In a seh directory that is a repository with changes, Changes, Worktrees, branches and marks are as outside a repository, except for the state of criterion 5, also from `projects/<name>`; files it ignores are not dimmed; commit and push requests sent straight to the main process change nothing.
4. A session in a project directory still shows that repository in Changes, with the base branch of that project's config, also when the config is in the task directory.
5. In a seh directory that is a repository, and in `projects/<name>` below it, Changes and Worktrees show the state that leaves its git to seh and the user, with `artifacts.commit` on and off and with an unreadable registry. A project repository below it, an ordinary project and a directory outside any repository do not show it.
6. For the same sets of config files that seh accepts, in both variants, the status names, prefix, base branch, Designer switch and tracker of the app equal those of the installed `.seh/scripts/config.cjs`; the test uses its `compose` and `load`. The sets cover each value in each file that may hold it, a removed, replaced and extended tracker, and a local tracker login with and without a tracker. Each tracker setting seh refuses, among them a plain value over the tracker and a local tracker key other than `user`, is an error in the app and leaves the project without a tracker. A misplaced key the app does not read is no error, and a base branch in the shared file is not used.
7. With `app`'s project file broken, the base branch of `web` is still the one of its config, and the error names the file. With the shared file broken, both projects have the error.
8. With `.seh/VERSION` of a newer major version a valid registry is read as with the declared one, and a refused registry or config gives a reason that also names the installed seh; the same with `3.7.0`. With the declared version the reason does not mention it. With a missing or unreadable file it says that the version is unknown. Commit to the seh directory's repository is refused in each case.
9. With `artifacts`, `.seh/` and the project files but no shared file, each project is reported as installed but not set up, with no config error, with the statuses its file sets and the defaults for the others. When the shared file appears, seh is present from the next read.
10. An ordinary project has the same Changes, Worktrees, Files and base branch as before, and the Tasks tab is unchanged everywhere; the existing tests pass unchanged.
11. A git repository whose registry has no `artifacts` key is an ordinary directory: Changes shows its repository, and a view in it finds a seh directory above it when there is one. The same registry in a directory that is no repository makes a seh directory. A registry that is not valid JSON makes a seh directory in both. With and without `.seh/` the answers are the same.
- UX: in the seh directory's repository Changes and Worktrees show the text of **UX/UI decisions** as a status, with no control of that repository; a directory outside any repository shows today's text. Once task 110 is built, a view with a chosen seh project shows that project there instead, with the "Git of the seh directory" line of task 110 in Changes.

## Architectural decisions

- One locator in the main process answers, for any directory: seh directory, project, task directory, code directory and git common directory. All callers use it, so the variants are told apart in one place. In an ordinary project the answers are one directory.
- The app does not run `workspace.cjs` or `config.cjs`, because it runs no project script without consent. The contract tests guard against drift when `.seh/` is updated. They cover the values the app reads: a copy of all of seh's checks would have to follow every seh release and tell the user nothing seh does not say itself. The tracker is the exception, because consent is given for its address.
- The registry is looked for before the config, because the shared file has the same name as the config of an ordinary project.
- A missing shared file is an unfinished setup, not a broken config, although `config.cjs` refuses it: the user needs the setup skill, not a repair. A shared file that exists and cannot be read stays an error.
- Config errors are kept per project, so the base branch, and later the list and the selector, of the others go on working.
- The seh directory's repository is excluded where the app asks "which repository is this", not in each view. Callers that ask git directly (ignored files, task worktrees) follow the same rule.
- The exclusion is said in the place where the user looks for the changes. A silent empty list looks like "nothing changed", while the seh files may be waiting for a commit by hand (`artifacts.commit: false`).
- The state has one text for every value of `artifacts.commit`, so it stays true while the registry cannot be read.
- Interface text must not use "workspace" for a seh directory (in the app it is a frame on the canvas).
- Split from the Tasks tab (task 114), so the reading and the git exclusion can be built and reviewed without the interface.
- No database migration and no new dependency. No config key and no stored data is removed.
- **Incompatible changes**, all in a seh directory: Changes and Worktrees no longer show a repository whose top level is the seh directory, ignored files there are no longer dimmed, and commit and push there are refused. The base branch of a project with `artifacts` comes from its composed config, where there was none. Ordinary projects do not change.

## UX/UI decisions

- **Git of the seh directory.** Changes and Worktrees show, in place of their content and in the look of today's no-repository state: "Git of this seh directory is left to seh and to you. Project repositories have their own changes and worktrees." The Changes toolbar, the Worktree selects, counts, commit and Refresh of that repository are not shown. It is plain status text: no alert, no error colour, no button. Task 110 replaces this state when the view has a chosen seh project: Changes and Worktrees then show that project, and Changes keeps the "Git of the seh directory" line of task 110.
- **Elsewhere.** Files and Terminal say nothing and look as outside a repository.
- **Text.** New text is in `STRINGS`; a seh directory is not called a "workspace".
