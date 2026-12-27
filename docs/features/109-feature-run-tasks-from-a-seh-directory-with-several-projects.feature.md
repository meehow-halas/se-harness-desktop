---
id: 109-feature-run-tasks-from-a-seh-directory-with-several-projects
title: Run tasks from a seh directory with several projects
status: todo
type: feature
depends: [108-feature-show-tasks-of-a-seh-directory-with-several-projects, 107-feature-task-actions-without-seh-skills]
relates: [016-agent-session-orchestration, 100-feature-run-seh-skills-from-the-tasks-tab, 102-feature-search-seh-tasks-in-the-command-palette]
tracker:
ui: true
---

# Run tasks from a seh directory with several projects

## Abstract

After task 108 the Tasks tab lists the tasks of a seh project but cannot start work on them. This task adds the task actions with commands that name the project, and makes session names, session links and dependencies work across projects. It is for engineers who run tasks of several repositories from one seh directory.

Terms (seh directory, seh project, task directory, seh is present) are those of task 108.

## Requirements

### Actions

- Run it, Do it and Check it are offered in a seh directory by the same status rules as in an ordinary project. The command carries `<project>/<key>`, also when the registry has one project. Any seh command the app inserts without a task key names the project.
- A new session started from a task starts in the seh directory, whatever directory its workspace has. The workspaces offered are those whose directory belongs to the same seh directory.
- In an open session that does not run in the seh directory itself, the actions are disabled with the reason, because seh works only from there.
- When the registry is invalid or a registered directory is missing, the actions of all projects are disabled and the reason names the directory: seh refuses its scripts for every project then.
- With the `artifacts` key, an unfinished archived task offers the actions of its status.
- The rules above about commands are for projects where seh is present.

### Without seh

- For a project where seh is not present the actions insert the plain prompts of task 107, with its rules for reasons, modes and missing files.
- The first line names the task as `<project>/<key>`, for example `Implement task app/001-login.` It is followed by `Work in <directory>.`, the project's directory or the task's worktree, because the task files and the code are in different places.
- Every path follows the rule of task 107: relative when it is inside the directory the agent runs in, else absolute. From the seh directory that gives `projects/app/docs/features/001-login.feature.md` and `Work in app.`
- A new session starts in the seh directory, as for commands. In an open session the actions work wherever it runs, because no skill has to be found.
- They are disabled when the project's own directory is missing. An invalid entry of another project does not disable them.

### Sessions and tasks

- A submitted command names and links its session when it is written `<project>/<key>`, inserted or typed by hand. A bare key counts when exactly one registered project holds it. The first line of a plain prompt counts by the same rules, for a project where seh is not present. An inserted reference to a prompt file counts for the project whose task directory or worktree holds the file.
- When the registry has several projects, the session name holds the project, for example `Run app/001 Login`.
- Links survive `/<prefix>moveit`: a session linked while the project's files were in its repository counts for the same task after they moved to the seh directory, and the other way round.
- The same basename in two projects is two tasks everywhere: list rows, selection, palette, starting state, session links and the **Sessions** count.

### The session's project

- A session started from a task gets that task's project. This goes before the starting rules of task 108.
- A session started by an agent gets the project of the task its prompt names, else its parent's project.
- When a prompt submitted in a running session names a task of another project, the session's project changes to it, unless the user chose the project by hand in that session.
- The choice affects only what the app shows. It is never sent to the agent.

### Dependencies

- A `depends` entry `<project>/<key>` is read in that project; an entry without a project is in the task's own.
- An entry that is not done disables Run it and Do it, as today, and is named with its project. An entry of an unknown project, or one whose status cannot be read, disables nothing and is named as not checked.
- With the `artifacts` key seh also needs the dependency's pull request merged, unless git or `pr` is off in that project. The app does not check it: for such a `done` dependency it says that the merge was not checked, and disables nothing.
- With the `artifacts` key, an archived task whose readable status is not `done` does not satisfy a dependency.

### Documentation

- `docs/guide/se-harness.md` describes the commands with a project, where sessions start, session names, the plain prompts there, and what is checked of a dependency.

### Out of scope

- Tracker reads and dependency statuses kept in a tracker (task 111). Changing how seh chooses a project. The offered actions after a change request (task 112).

## Acceptance criteria

1. For task `001-login` of project `app`, each action and mode inserts `/<prefix><skill> app/001-login`, with the `Mode:` line as today, using that project's prefix. In an ordinary project the command has no project.
2. A session started from a task in a workspace set to the project directory starts in the seh directory. A workspace outside the seh directory is not offered.
3. In an open session that runs in a project directory the actions are disabled with a reason; in one that runs in the seh directory they are enabled.
4. With one registered directory missing, the actions of every project are disabled and name it; when the directory appears they are enabled without a restart.
5. With `artifacts`, an archived `in review` task offers Check it. Its use as a dependency is unmet.
6. `/_runit app/001-login` typed by hand names and links the session. A bare key held by one project does too; a bare key held by two projects links nothing.
7. With `001-login` in `app` and in `web`, selecting, starting, opening from the palette and the Sessions count of one never act on the other. The names of their sessions differ.
8. Links made before this task in a project directory are still counted there.
9. A session started from a `web` task while a session on `app` is open shows `web`. A child session started by an agent with `/_runit web/001-x` shows `web`; one started with a prompt that names no task shows its parent's project.
10. Submitting a `web` task's command in a session on `app` switches it to `web`; after a manual choice in that session it does not.
11. A dependency `web/001-x` in a task of `app` is unmet while that `web` task is not done and met afterwards, whatever `app` holds under the same key. `other/001` with no such project is named as not checked and disables nothing.
12. With `artifacts`, a done dependency shows that its merge was not checked, and shows nothing when git or `pr` is off in its project. Without `artifacts` nothing is shown.
13. In a seh directory without `.seh/`, and for one project without a config beside one that has it, the actions insert the plain prompt. Read from the seh directory, each path in it leads to an existing file of that project, and `Work in` names its repository, or the worktree of a task that has one. In a session that runs in the project directory the actions are enabled and the paths lead to the same files.
14. Submitting a plain prompt for `web/001-login` names and links the session to that task while `app` has the same key.
15. A session linked to `001-login` of `app` before its files move to `projects/app` is still counted for the task afterwards, and is not counted for `001-login` of `web`.
16. Actions, names, links and dependencies in an ordinary project are unchanged; the existing tests pass.

- UX: in a seh directory a task with actions shows no "not available in a seh directory yet" line; the plain-prompt line of 107 is shown exactly when the chosen project has no seh.
- UX: with a registered directory missing or not a repository, the disabled actions show "<directory>: Directory not found" or "<directory>: Not a git repository", one line per directory, reachable by keyboard and tied to the buttons as their description; "Insert prompt" stays enabled.
- UX: in an open session that runs outside the seh directory itself, the actions of a project with seh show "seh works only from <name>. Open a session there."
- UX: in a seh directory with no usable workspace the reason names the seh directory, not a seh project; in an ordinary project the text is unchanged.
- UX: when a submitted prompt switches the project with the Tasks tab open, "Showing tasks of <name>" is announced, no toast appears, the task last selected in that project is shown, an open menu closes, and focus is never lost to the document body.
- UX: in a seh directory, unmet and unchecked dependencies are named with their project, and an unchecked merge shows "Merge not checked: <project>/<key>".
- UX: enabling or disabling actions without a refresh does not move focus or change the selected task.

## Architectural decisions

- A task's identity in the app is the pair of its task directory and key. The stored links already use the directory of the config, so old links stay valid and no migration is needed. Links are looked up by the task directory and the project directory, the two places a move switches between.
- Commands are always qualified in a seh directory. A bare key would work only while one project holds it, and the command would change meaning when a second project gets the same key.
- Sessions start in the seh directory because seh recognises the layout only there.
- Plain prompts keep the session in the seh directory, so both the task files and the code are below it, and name the code directory in words instead of relying on where the agent starts.
- The merge of a dependency is not checked because it needs the network and a project script. seh checks it again when the command runs.
- No new dependency. No existing behaviour, config or contract is removed or changed incompatibly.

## UX/UI decisions

- **Actions.** In a seh directory the buttons, mode menu and workspace menu of 100 and 107 replace the line "Run it, Do it and Check it are not available in a seh directory yet." of 108; its UX criterion about that line no longer applies. The line of 107, "No seh in this project: actions insert a plain prompt.", is shown when the chosen project has no seh. The "No actions: …" lines that 108 temporarily replaced come back.
- **Disabled reasons.** The existing reason lines under the buttons, with soft-disabled buttons; "Insert prompt" is not affected. When several apply, the first wins: session ended, directory problem, session elsewhere, then today's order.
  - Directory problem: the words of 108, "<directory>: Directory not found" or "<directory>: Not a git repository", with the path from the seh directory, one line per directory.
  - Session elsewhere: "seh works only from <seh directory name>. Open a session there." Only for a project with seh; plain-prompt actions stay enabled there.
- **Not inserted.** In a seh directory the "not inserted" messages of 107 name `<project>/<key>`, because two projects can hold the same key.
- **No workspace.** In a seh directory the texts are "No workspace belongs to this seh directory" and "Can't read the workspaces of this seh directory", because the workspaces belong to the directory, not to one seh project.
- **New session.** The workspace menu is unchanged. No text is added about the session starting in the seh directory.
- **Automatic project switch.** When a submitted prompt changes the session's project and the Tasks tab is open, the select changes and it behaves as a manual switch (loading, "Showing tasks of <name>"), with no toast. Focus does not move, unless it was on content of the previous project; then it goes to the select. The task last selected in the new project is shown (the remembered selection of 108), and an open menu closes.
- **Dependencies.** In a seh directory every entry in "Needs … to be done" and "Couldn't check …" is named `<project>/<key>`. An unchecked merge is a muted line after them, "Merge not checked: <project>/<key>, …", not tied to a button as a reason, on the same tasks that show "Couldn't check".
- **Names.** The project comes first in the session name ("Run app/001 Login"), so it survives truncation in the sidebar. A later change in the number of projects does not rename sessions.
- **Wording.** All new text is in `STRINGS`; ordinary projects keep today's texts.
