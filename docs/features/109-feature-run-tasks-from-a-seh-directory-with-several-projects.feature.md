---
id: 109-feature-run-tasks-from-a-seh-directory-with-several-projects
title: Run tasks from a seh directory with several projects
status: todo
type: feature
depends: [108-feature-show-tasks-of-a-seh-directory-with-several-projects, 114-feature-tasks-tab-for-the-projects-of-a-seh-directory, 107-feature-task-actions-without-seh-skills, 113-feature-extract-task-running-and-session-takeover-from-projectsview]
relates: [016-agent-session-orchestration, 100-feature-run-seh-skills-from-the-tasks-tab, 102-feature-search-seh-tasks-in-the-command-palette, 112-feature-offer-run-it-and-do-it-for-a-task-with-an-open-change]
tracker:
ui: true
---

# Run tasks from a seh directory with several projects

## Abstract

After task 114 the Tasks tab lists the tasks of a seh project but cannot start work on them. This task adds the task actions with commands that name the project, and makes session names, session links and dependencies work across projects. It is for engineers who run tasks of several repositories from one seh directory.

Terms (seh directory, seh project, task directory, seh is present) are those of task 108.

## Requirements

### Release

- This task and task 114 are released together; neither reaches users alone.

### Actions

- Run it, Do it and Check it are offered in a seh directory by the same status rules as in an ordinary project. The command carries `<project>/<key>`, also when the registry has one project. Any seh command the app inserts without a task key names the project.
- A new session started from a task starts in the seh directory, whatever directory its workspace has. The workspaces offered are those whose directory belongs to the same seh directory.
- In an open session that does not run in the seh directory itself, the actions are disabled with the reason, because seh works only from there. Beside the reason the app offers **Run in new session**: for each action that no other reason disables, in each of its modes, it starts a session in the seh directory, in the workspace of the open session, by the rules above, and inserts the command there. When that workspace does not belong to the seh directory, the workspaces of the seh directory are offered instead. The open session stays as it is. With no such action there is no offer.
- The app never tells the user to open a session in the seh directory without offering it, because a session started in the usual way starts in its workspace's directory.
- When a registered directory is missing or is not a repository, the actions of all projects are disabled and the reason names the directory: seh refuses its scripts for every project then. With an invalid registry no tasks are listed (task 114).
- With the `artifacts` key, an unfinished archived task offers the actions of its status.
- The rules above about commands are for projects where seh is present.
- The commands do not depend on the seh version (task 112): with a newer or unknown one they are offered as usual, and seh checks its own rules.

### Without seh

- For a project where seh is not present the actions insert the plain prompts of task 107, with its rules for reasons, modes and missing files.
- The first line names the task as `<project>/<key>`, for example `Implement task app/001-login.` It is followed by `Work in <directory>.`, the project's directory or the task's worktree, because the task files and the code are in different places.
- Every path follows the rule of task 107: relative when it is inside the directory the agent runs in, else absolute. From the seh directory that gives `projects/app/docs/features/001-login.feature.md` and `Work in app.`
- A new session starts in the seh directory, as for commands. In an open session the actions work wherever it runs, because no skill has to be found.
- They are disabled when the project's own directory is missing. A problem with the directory of another project does not disable them.
- The warning of task 107 about two tasks in one checkout goes by the directory in `Work in`: two tasks of `app` in its own directory give it, a task of `app` and one of `web` do not.

### Sessions and tasks

- A submitted command names and links its session when it is written `<project>/<key>`, inserted or typed by hand. A bare key counts when exactly one registered project holds it. When two or more hold it, nothing is linked or named, and the app says so once for that prompt, with the key, the projects and the form `<project>/<key>` to use. This concerns only prompts recognised as a task command or a plain task prompt; any other prompt says nothing. The first line of a plain prompt counts by the same rules, for a project where seh is not present. An inserted reference to a prompt file counts for the project whose task directory or worktree holds the file.
- When the registry has several projects, the session name holds the project, for example `Run app/001 Login`.
- Links survive `/<prefix>moveit`: a session linked while the project's files were in its repository counts for the same task after they moved to the seh directory, and the other way round.
- The same basename in two projects is two tasks everywhere: list rows, selection, palette, starting state, session links and the **Sessions** count.

### The session's project

- A session started from a task gets that task's project. This goes before the starting rules of task 114.
- A session started by an agent gets the project of the task its prompt names, else its parent's project.
- When a prompt submitted in a running session names a task of another project, the session's project changes to it, unless the user chose the project by hand in that session.
- After a choice by hand the shown project stays. The app then says that the session now works on a task of the other project and offers to show that project. Accepting it, or choosing by hand the project of the task the session last named, ends the hold: later prompts switch the project again.
- Whether the project is held by hand is kept with the choice, also after a restart.
- The choice affects only what the app shows. It is never sent to the agent.

### Dependencies

- A `depends` entry `<project>/<key>` is read in that project; an entry without a project is in the task's own.
- An entry that is not done disables Run it and Do it, as today, and is named with its project. An entry of an unknown project, or one whose status cannot be read, disables nothing and is named as not checked.
- With the `artifacts` key seh also needs the dependency's pull request merged, unless git or `pr` is off in that project. The app does not check it and disables nothing. For a project where seh is present it says that the merge was not checked, only when there is a local sign that it may be missing: the dependency's task branch still exists in its project's repository and holds commits that the local base branch does not. Otherwise it says nothing; the guide explains that seh checks the merge when the command runs.
- With the `artifacts` key, an archived task whose readable status is not `done` does not satisfy a dependency.

### Documentation

- `docs/guide/se-harness.md` describes the commands with a project, where sessions start, session names, the plain prompts there, what is checked of a dependency, how to run a task from a session that runs elsewhere, and when the shown project follows the session.

### Out of scope

- Tracker reads and dependency statuses kept in a tracker (task 111). Changing how seh chooses a project. The offered actions after a change request (task 112).

## Acceptance criteria

1. For task `001-login` of project `app`, each action and mode inserts `/<prefix><skill> app/001-login`, with the `Mode:` line as today, using that project's prefix. In an ordinary project the command has no project.
2. A session started from a task in a workspace set to the project directory starts in the seh directory. A workspace outside the seh directory is not offered.
3. In an open session that runs in a project directory the actions are disabled with a reason and **Run in new session** is offered. It starts one session, in the seh directory and in the workspace of the open one, whose harness input holds the command of the chosen action and mode, not sent; the open session gets no text. With a missing prompt file it offers Run it and not Do it. With an unmet dependency, or a missing registered directory, it is not offered. When the workspace of the open session does not belong to the seh directory, the session starts in a workspace that does. In a session that runs in the seh directory the actions are enabled and it is not offered.
4. With one registered directory missing, the actions of every project with seh are disabled and name it; when the directory appears they are enabled without a restart.
5. With `artifacts`, an archived `in review` task offers Check it. Its use as a dependency is unmet.
6. `/_runit app/001-login` typed by hand names and links the session. A bare key held by one project does too; a bare key held by two projects links nothing and gives one message with the key and both projects. An ordinary prompt that holds such a key, and a bare key no project holds, give no message.
7. With `001-login` in `app` and in `web`, selecting, starting, opening from the palette and the Sessions count of one never act on the other. The names of their sessions differ.
8. Links made before this task in a project directory are still counted there.
9. A session started from a `web` task while a session on `app` is open shows `web`. A child session started by an agent with `/_runit web/001-x` shows `web`; one started with a prompt that names no task shows its parent's project.
10. Submitting a `web` task's command in a session on `app` switches it to `web`. After a manual choice in that session it does not, also after a restart; the message naming `web` appears, accepting it shows `web`, and the next prompt for an `app` task switches to `app`. The same after choosing `web` by hand instead of accepting.
11. A dependency `web/001-x` in a task of `app` is unmet while that `web` task is not done and met afterwards, whatever `app` holds under the same key. `other/001` with no such project is named as not checked and disables nothing.
12. With `artifacts`, a done dependency whose task branch holds commits missing from the local base branch shows that its merge was not checked. It shows nothing when the branch is gone or contained in the base branch, when its repository cannot be read, or when git or `pr` is off in its project. Without `artifacts` nothing is shown. No network is used.
13. In a seh directory without `.seh/`, and for one project without a config beside one that has it, the actions insert the plain prompt. Read from the seh directory, each path in it leads to an existing file of that project, and `Work in` names its repository, or the worktree of a task that has one. In a session that runs in the project directory the actions are enabled and the paths lead to the same files.
14. Submitting a plain prompt for `web/001-login` names and links the session to that task while `app` has the same key.
15. A session linked to `001-login` of `app` before its files move to `projects/app` is still counted for the task afterwards, and is not counted for `001-login` of `web`.
16. Without seh, an open session on a task of `app` gives the warning of task 107 for another task of `app` and none for a task of `web`, although both sessions start in the seh directory.
17. Actions, names, links and dependencies in an ordinary project are unchanged; the existing tests pass.

- UX: in a seh directory the information line of task 114 is shown exactly when the chosen project has no seh, with the text of its case.
- UX: with a registered directory missing or not a repository, the disabled actions of a project with seh show "<directory>: Directory not found" or "<directory>: Not a git repository", one line per directory, reachable by keyboard and tied to the buttons as their description; a project without seh shows it only for its own missing directory; "Insert prompt" stays enabled.
- UX: in an open session outside the seh directory, each action of a project with seh that has no other reason shows "seh works only from <name>.", and a keyboard-operable **Run in new session** menu lists exactly those actions with their modes; the others show their own reason; with none left there is no menu.
- UX: in a seh directory with no usable workspace the reason names the seh directory, not a seh project; in an ordinary project the text is unchanged.
- UX: when a submitted prompt switches the project with the Tasks tab open, "Showing tasks of <name>" is announced, no toast appears, the task last selected in that project is shown, an open menu closes, and focus is never lost to the document body.
- UX: in a seh directory unmet and unchecked dependencies are named with their project; "Merge not checked: <project>/<key>" is shown only for a dependency with the local sign.
- UX: enabling or disabling actions without a refresh does not move focus or change the selected task.
- UX: while a choice by hand holds another project, the Tasks tab shows the notice and **Show <project>** under the select; accepting shows the named task and leaves focus on the select, never on the document body.
- UX: the ambiguous-key message names the session, each key, its projects and the form to use, stays until closed, appears once per prompt and moves no focus.
- UX: when **Run in new session** goes away while focused, focus is on the control given in **UX/UI decisions**.
- UX: a project without seh shows no "Merge not checked" line.

## Architectural decisions

- A task's identity in the app is the pair of its task directory and key. The stored links already use the directory of the config, so old links stay valid and no migration is needed. Links are looked up by the task directory and the project directory, the two places a move switches between.
- Commands are always qualified in a seh directory. A bare key would work only while one project holds it, and the command would change meaning when a second project gets the same key.
- Sessions start in the seh directory because seh recognises the layout only there.
- Plain prompts keep the session in the seh directory, so both the task files and the code are below it, and name the code directory in words instead of relying on where the agent starts.
- The merge of a dependency is not checked because it needs the network and a project script. seh checks it when the command runs. A line on every done dependency would be noise, so only a branch with commits the base lacks is worth one; a squash merge can still look like that, which is why the line says "not checked" and not "not merged".
- **Run in new session** uses the start of a task session as it is; only the place it is offered is new.
- A choice by hand is respected but not final: a hold nobody can see looks like broken switching.
- No new dependency. No existing behaviour, config or contract is removed or changed incompatibly.

## UX/UI decisions

- **Actions.** In a seh directory the buttons, mode menu and workspace menu of 100 and 107 are used. When the chosen project has no seh, the information line of its case is shown (task 114).
- **Disabled reasons.** The existing reason lines under the buttons, with soft-disabled buttons; "Insert prompt" is not affected. When several apply, the first wins: session ended, directory problem, today's order, then session elsewhere.
  - Directory problem: the words of 114, "<directory>: Directory not found" or "<directory>: Not a git repository", with the path from the seh directory, one line per directory. For a project with seh, any registered directory that is missing or not a repository disables the actions. For a project without seh only its own missing directory does; a directory that is not a repository does not. An invalid registry lists no tasks (task 114), so it has no reason line here.
  - Session elsewhere: "seh works only from <seh directory name>.", with the folder's base name. It applies to each action of a project with seh that has no other reason; plain-prompt actions stay enabled there. When at least one action has it, a **Run in new session** menu button follows the reason lines; it is the next tab stop after the action row. The menu lists, for those actions only, "<action>", "<action> with critical questions" and, after a separator, "<action> autonomously" in the danger look; actions are in button order, with a separator between them. Choosing an item starts the session in the open session's workspace and behaves as any start from a task (starting state, focus, "not inserted" message). When that workspace does not belong to the seh directory, the workspaces of the seh directory are offered instead: one is used, several are asked for, and with none the button is disabled with "No workspace belongs to this seh directory". When the button goes away while it or its menu has focus, the menu closes and focus moves to the main button of the first action, else the selected task's row, else the search field.
- **Not inserted.** In a seh directory the "not inserted" messages of 107 name `<project>/<key>`, because two projects can hold the same key.
- **No workspace.** In a seh directory the texts are "No workspace belongs to this seh directory" and "Can't read the workspaces of this seh directory", because the workspaces belong to the directory, not to one seh project.
- **New session.** The workspace menu is unchanged. No text is added about the session starting in the seh directory.
- **Automatic project switch.** When a submitted prompt changes the session's project (no choice by hand holds it) and the Tasks tab is open, the select changes and it behaves as a manual switch (loading, "Showing tasks of <name>"), with no toast. Focus does not move, unless it was on content of the previous project; then it goes to the select. The task last selected in the new project is shown (the remembered selection of 114), and an open menu closes.
- **Dependencies.** In a seh directory every entry in "Needs … to be done" and "Couldn't check …" is named `<project>/<key>`. Where there is the local sign of a missing merge, a muted line after them reads "Merge not checked: <project>/<key>, …", naming only those dependencies, not tied to a button as a reason, on tasks that offer Run it or Do it. Otherwise there is no line. A project without seh has no "Merge not checked" line.
- **Choice by hand.** While the hold keeps another project shown, a notice under the "seh project" select, in the Tasks tab (task 110 adds its tabs), reads "This session now works on <project>/<key>." with the button **Show <project>**. It is announced politely once for each session and named task, the first time it is shown, moves no focus and has no Dismiss. It names the last named task and goes when the hold ends or that task is in the shown project. After **Show <project>** focus is on the select. With no such tab open nothing is shown until one is. **Show <project>** selects the named task and announces "Showing tasks of <name>".
- **Ambiguous key.** A toast that stays until closed, one per prompt, moving no focus. It names the session and every ambiguous key with its projects: "001-login is in app and web. Session "<session>" was not linked to it. Write app/001-login or web/001-login." With several keys each has its "is in" sentence, then "Session "<session>" was not linked to them. Write <project>/<key>." With more than two projects the form is "<project>/<key>".
- **Names.** The project comes first in the session name ("Run app/001 Login"), so it survives truncation in the sidebar. A later change in the number of projects does not rename sessions.
- **Wording.** All new text is in `STRINGS`; ordinary projects keep today's texts.
