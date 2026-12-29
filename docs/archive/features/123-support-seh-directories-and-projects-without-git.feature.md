---
id: 123-support-seh-directories-and-projects-without-git
title: Support seh directories and projects without git
status: done
type: feature
depends: []
relates: [107-feature-offer-run-it-and-do-it-for-a-task-with-an-open-change, 110-feature-show-tasks-of-a-seh-directory-with-several-projects, 111-feature-tasks-tab-for-the-projects-of-a-seh-directory, 112-feature-run-tasks-from-a-seh-directory-with-several-projects, 113-feature-changes-files-and-worktrees-for-the-chosen-seh-project, 124-choose-and-follow-the-directory-of-a-project-without-git]
tracker:
ui: true
---

# Support seh directories and projects without git

## Abstract

Since seh 5.1.0 neither the root of a seh directory nor a project in it needs a git repository. The app still applies the rules of seh 4: a seh directory with `artifacts` and no git shows "Can't read seh.workspace.json", and one project without git turns the task actions off in every project. The app takes over the rules of seh 5.1.0, so that seh directories and their projects work with and without git, for engineers who use seh in either way. It also says what working without git means before a task is started. Choosing such a project's directory in Files and the Terminal, and following a repository that comes or goes in every open view, is task 124.

## Requirements

- The app reads `seh.workspace.json` by the rules of seh 5.1.0:
  - With `artifacts` the root may have no git repository.
  - `artifacts.commit` and `artifacts.push` are ignored, whatever their value.
  - A project directory may be in no repository, or only in the root's own one. This is a **project without git**, not a problem.
  - The root itself as a project makes the registry unreadable, as in seh.
- A directory that seh still refuses (missing, inside another repository that is not the root's, or with a `.git` that git cannot use) is reported for that project and the other projects are still shown. seh itself refuses to run in every project until it is fixed, so the seh actions stay off in all of them and say so. The message says what is wrong and how to fix it; having no git is no longer a reason.
- Tasks of a project without git work as those of any project: list, documents, counts, tracker, dependencies, sessions and actions. It turns off no action in any project, except its own while `agents.baseBranch` is set there, which seh refuses.
- Before a task of a project without git is started, the app says that the agent edits the directory directly, and warns when another session already works on an unfinished task there.
- When the git program is missing, the app says that once, not as a problem of each project.
- A view or session whose directory lies in a project without git belongs to that project. With nested projects the nearest one counts; an unregistered repository inside such a project stays an ordinary project.
- In a project without git, Changes, Worktrees and the project select say calmly that it has no git repository. It is not shown as an error. Files has no change marks and starts where it does today. The Terminal names the project without an error; its directory becomes a choice there in task 124.
- The app runs no git operation for a project without git: it never shows, counts, marks or compares the files or branches of a repository around it, also when `agents.baseBranch` is set.
- A repository that appears in or disappears from a project, the root or a directory between them is seen at the next read, without an app restart.
- The app states and uses seh 5.1.0 as the version it mirrors.
- Configs with `agents.artifactsGit` or `agents.gates`, or with a left-over `agents.testCommand`, and specs with a `## Gates` section are read and shown without an error.
- Seh directories and projects with git behave as before.

## Acceptance criteria

1. A seh directory with `artifacts` whose root is no repository and whose project is one shows that project's tasks with working actions, and no "Can't read seh.workspace.json".
2. For the same registry the app and the installed `.seh/scripts/workspace.cjs projects` give the same projects, directories, git common directories and artifacts directories. This holds for a root with and without git, each with a project with git, a project without git and both together, with and without `artifacts` where seh counts the root as a seh directory. `artifacts.commit` and `artifacts.push` of any value, also not boolean, change nothing.
3. Registries that seh refuses as a whole are refused by the app too, now also one that lists the root as a project. Exception, as today: an empty list, and a directory that is missing or not usable, which is reported for its project while the others are shown.
4. A project directory inside a repository other than the root's, and one with an unusable `.git`, are named above the task list with the actual problem, not "Not a git repository". While one is there, the seh actions of every project are off with the reason of criterion 17; a project without seh is stopped only by its own missing directory, as today.
5. With one project with git and one without, no directory problem is shown and Run it, Do it and Check it are available in both, with `agents.baseBranch` empty in the one without.
6. A directory inside a project without git gives that project in Tasks, for a new session and when a prompt is linked to a task. The nearest of nested projects wins; an unregistered repository inside it is an ordinary project.
7. For a project without git, in a root with git and in one without: Changes and Worktrees show the no-git state, not an error; the project select shows no change count; Files shows the directory it shows today, without marks, Worktree select or notice; the command palette has no Worktrees group for it.
8. In a root with git, uncommitted files and task-named branches of the root's repository never appear for a project without git: not in Changes, Worktrees, counts or marks, and not as "Merge not checked". Commit and push are refused there.
9. The Terminal lists a project without git with a text that is no error, and starts no shell for it from the select. A session in such a project still gets its shell in the session folder.
10. After `git init` in a project without git the next read shows it as a project with git, and removing its `.git` turns it back, both without an app restart; an open Tasks tab updates by itself. The same holds for `git init` and removal of `.git` in a root with `artifacts`, and for a repository that appears or disappears in a directory between the root and the project.
11. With seh 5.1.0 installed no newer-version notice is shown; a newer major version still shows it. The existing test that compares the installed seh with the mirrored version passes.
12. The composed config of a project is the same as from the installed `.seh/scripts/config.cjs` for the values the app uses when the files hold `agents.artifactsGit`, `agents.gates` and a left-over `agents.testCommand`. A task whose spec has `## Gates` shows that section in the spec view and keeps its status and actions.
13. The existing tests for seh directories and projects with git pass; only those that expect a rule changed in seh 5 are changed.
14. `docs/guide/se-harness.md`, `changes.md`, `files.md` and `terminal.md` describe seh directories and projects without git as this task leaves them, no longer say that a project must be a repository or name `artifacts.commit`, and name seh 5.1.0.
15. In a project without git whose composed config sets `agents.baseBranch`, Run it, Do it and Check it are off with the reason of criterion 20. They are available after the value is emptied or a repository is made there. With a plain prompt (no seh) they stay available. Plan it on a parked item stays available in both: planning needs no repository.
16. With the git program missing, one message says so, whatever the number of projects. No project is said to have an unusable `.git`. The seh actions are off for that reason when a registered directory has a `.git`, because seh refuses then.
17. UX: the directory problems read as below, in the task list, Changes, Worktrees and Files. The Terminal's entry holds the first sentence only.
    - "<path>: Directory not found. Create it or correct the path in seh.workspace.json."
    - "<path>: Inside another git repository (<its path>). Run git init in <path> or correct the path in seh.workspace.json."
    - "<path>: Git can't read this repository. <git's reason>. Fix or remove its .git." Without a reason from git the second sentence is left out.
    - The line of the disabled seh actions reads "seh can't run in any project until <path> is fixed. See the message above the task list.", with more problems "until <path> and 1 more directory are fixed" or "until <path> and <n> more directories are fixed".
18. UX: under the actions of an unfinished task of a project without git stands "No git repository: the agent edits <path> directly, and Changes can't show what it did.", with seh and with plain prompts. It is shown only while Run it or Do it can be used, so never beside a reason that disables both. It is tied to these two with `aria-describedby`, not to Check it, and disables nothing.
19. UX: when another session works on an unfinished task of the same project without git, a warning is shown for Run it and Do it, also with seh: ""<session>" (task <key>) also works in <path>. Both can overwrite each other's files.", with more sessions ""<session>" (task <key>) and <n> more sessions also work in <path>. They can overwrite each other's files." (singular "1 more session"). Projects with git keep today's texts and rules.
20. UX: the reason for criterion 15 reads "<project> has no git repository, but its agents.baseBranch is set. Run <setup command> in a harness in the seh directory to clear it, or run git init in <path>." When the command is not known: "Run the seh setup skill in a harness …". In a root with git the part about git init is left out, as in criterion 21.
21. UX: Changes shows "<project> has no git repository of its own, so there are no changes to show. To see them here, run git init in <path>." as a muted line, with no toolbar, search, commit form, Worktree select, error banner or Retry. In a root with git only the first sentence is shown: the root's repository may already hold the project's files.
22. UX: Worktrees shows "<project> has no git repository of its own, so it has no worktrees.", with no count and with Refresh.
23. UX: every seh project select shows "no git repository" on that project's option, in the closed select and its tooltip; a screen reader reads the same words. In the closed select the mark is never cut: the project name is cut first, and in Tasks the task count is left out there. The option and the tooltip have the count and the mark. Long options wrap in every project select, as in Tasks.
24. UX: choosing such a project in the select of Changes or Worktrees keeps focus on the select and announces "Showing seh project <name>" and then the sentence of that view, once. The visible line has no live role of its own.
25. UX: when `.git` is removed while Changes is open, the bar of waiting review notes and an open note field stay visible with their text. The commit form comes back open with its typed message when the repository returns.
26. UX: a registry that lists its own root shows "Can't read seh.workspace.json. Entry <name> ("<value>") is the seh directory itself, which can't be a project." followed by the existing setup sentence.
27. UX: the Terminal's entry for a project without git reads "<project>: no git repository", with one project and with several, and cannot be chosen (until task 124). When the list has no current entry, the closed select shows "Session directory — <path>" as today.
28. UX: with the git program missing, one line above the task list and the reason of the disabled actions read "git is not installed, so seh can't run. Install git.". Changes and Worktrees keep their texts for it.

## Gates

- G1 command: the app and the scripts of the installed seh 5.1.0 agree on registries and composed configs, with and without git in the root and in the project (criteria 2, 3, 11, 12)
- G2 command: Tasks, Changes and Worktrees work for a project without git, the actions say what applies there, and nothing of the root's repository appears for it (criteria 1, 5-10, 15-20)
- G3 source: the rules to match, `.seh/scripts/workspace.cjs`, `.seh/scripts/config.cjs`, `.seh/references/harness.config.md`

## Architectural decisions

- The registry reader says for each project whether it has a repository of its own, and every part of the app asks that. Asking git in the directory is wrong: it answers for the repository around it.
- Whether a project has git comes from its directory, not from `agents.baseBranch`. A repository with an empty `agents.baseBranch` keeps Changes and Worktrees: these show the user's repository, not seh's work.
- As before, the app is milder than seh for one unusable directory: seh refuses the whole registry, the app shows the other projects. Their seh actions stay off, because seh would refuse the command.
- seh runs the tasks of a project without git one by one in its directory, but separate sessions do not know of each other. The app therefore gives the warning it already has for projects without seh; it blocks nothing.
- A git that is missing, or that does not answer, is never read as "this project has no git": a directory with a `.git` stays one with git.
- 123 and 124 are implemented and reviewed apart, but released together: no version is published from `main` with only this one. Until then choosing a project without git leaves the tree of Files on the seh directory.
- Gate states and the settings in `agents.gates` and `agents.artifactsGit` get no display of their own and are not validated by the app: seh checks them when a command runs.
- With an installed seh older than 5.1.0 a project without git is shown the same way; seh itself refuses the command. No own notice for it.
- No incompatible change to the app's settings or data. Changed behaviour: a registry that lists its own root as a project is refused, and "Not a git repository" is no longer a problem that stops actions.

## UX/UI decisions

- A project without git is a normal state, not a problem: no error banner, no error styling, no Retry, no toast.
- One term everywhere, seen and spoken: "no git repository". "no git" is not used: it reads as git not installed.
- `<path>` in every text of this task is relative to the seh directory with a slash at the end (`api/`): absolute paths take several lines in a narrow pane. `<its path>` is relative too when it lies in the seh directory, else absolute.
- Tasks says what working without git means where the user starts a task: the line of criterion 18. The list and the documents get no extra text or mark. Order under the action row, one paragraph each: an open change or an unread log, the no-git line, the reasons why actions are off, the shared-checkout warning, then what was not checked.
- The shared-checkout warning keeps its rules and its detail in the workspace menu. Its text names the directory, because "checkout" means nothing without git.
- Every seh project select marks a project without git on its option: where Changes shows the change count, and in Tasks after the task count ("3 todo · no git repository", spoken "3 todo, no git repository"; no count: the mark alone). The closed select shows "<name> · no git repository" without the count, so the mark fits in a narrow pane.
- Changes shows one muted line that names the project and, where it is safe, the next step. The project select stays. The project is named because one project has no select. "of its own" stays true when the root's repository surrounds it. After a project switch the sentence follows "Showing seh project <name>" in one announcement.
- Worktrees shows its one line, with no count and no list. Refresh stays. It names no next step: a project does not need worktrees.
- Files shows no change marks, no Worktree select and no notice.
- Terminal: until task 124 such a project has one entry that cannot be chosen, without "unavailable" and without error wording.
- The line "Git of the seh directory is left to seh and to you." is shown only when the root has a repository and so has the shown project, or in the unreadable-registry state of a root with a repository. Elsewhere it is false or stands in the way.
- Directory problems say the cause and the fix once, above the list. The line of the disabled actions stays short, says that every project is affected and points there. git's reason is its first line without "fatal: ". "Not a git repository" is no longer used for a seh project.
- A missing git program is said once per view, in place of the directory problems it would cause.
- `agents.baseBranch` set without a repository is a reason of the actions (soft-disabled, tied with `aria-describedby`), not an error of the project. It comes after the reasons for an ended session, a directory problem and a missing workspace, and before dependencies.
- New texts go into `STRINGS`; reuse `Select` with `detail`, `spoken` and `closed` (`src/renderer/ui/Forms.tsx:202`), `Banner`, the reason lines of `src/renderer/tasks/TaskActions.tsx` and the muted state lines (`src/renderer/changes/ChangesPanel.tsx:1254`, `src/renderer/worktrees/WorktreesPanel.tsx:192`) (ux-conventions).
