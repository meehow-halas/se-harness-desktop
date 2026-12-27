---
id: 112-feature-run-tasks-from-a-seh-directory-with-several-projects
title: Run tasks from a seh directory with several projects
status: todo
type: feature
depends: [108-feature-extract-task-running-and-session-takeover-from-projectsview, 109-feature-task-actions-without-seh-skills, 110-feature-show-tasks-of-a-seh-directory-with-several-projects, 111-feature-tasks-tab-for-the-projects-of-a-seh-directory]
relates: [016-agent-session-orchestration, 100-feature-run-seh-skills-from-the-tasks-tab, 102-feature-search-seh-tasks-in-the-command-palette, 107-feature-offer-run-it-and-do-it-for-a-task-with-an-open-change]
tracker:
ui: true
---

# Run tasks from a seh directory with several projects

## Abstract

After task 111 the Tasks tab lists the tasks of a seh project but cannot start work on them. This task adds the task actions with commands that name the project, makes session names, session links and dependencies work across projects, and says which task a session works on when another project is shown. It is for engineers who run tasks of several repositories from one seh directory.

Terms (seh directory, seh project, task directory, seh is present) are those of task 110.

## Requirements

### Release

- Tasks 110, 111, 112 and 113 are released together; none of them reaches users alone.

### Actions

- Run it, Do it and Check it are offered in a seh directory by the same status rules as in an ordinary project. The command carries `<project>/<key>`, also when the registry has one project.
- A new session started from a task starts in the seh directory, whatever directory its workspace has. The workspaces offered are those whose directory belongs to the same seh directory (task 110). It is started with the seh directory as its own directory, so it starts there again when it is resumed.
- In an open session that was not started in the seh directory itself, the actions are disabled with the reason, because the harness loads the seh skills from the directory it starts in. The start directory counts, not the one the agent has moved to since. Beside the reason the app offers **Run in new session**: for each action that no other reason disables, in each of its modes, it starts a session in the seh directory, in the workspace of the open session, by the rules above, and inserts the command there. When that workspace does not belong to the seh directory, the workspaces of the seh directory are offered instead: those of the sidebar project that holds the open session whose directory belongs to that seh directory. Workspaces of other sidebar projects are not offered, as in the project view. The open session stays as it is. An unmet dependency is such a reason for Run it and Do it, not for Check it, as today. With no such action there is no offer.
- The start directory of a session is the one the app starts and resumes it in: its own directory when one was chosen for it, else the present directory of its workspace, else that of the sidebar project. Only a chosen directory is stored with a session. When the workspace's directory is changed while a session runs, the new one counts for it at once, although the harness gets there only on resume; a command inserted in between can fail to find the skill, and nothing is lost by that.
- The app never tells the user to open a session in the seh directory without offering it, because a session started in the usual way starts in its workspace's directory.
- When a registered directory is missing or is not a repository, the actions of all projects are disabled and the reason names the directory: seh refuses its scripts for every project then. With an invalid registry no tasks are listed (task 111).
- With the `artifacts` key, an unfinished archived task offers the actions of its status.
- The rules above about commands are for projects where seh is present.
- The commands do not depend on the seh version (task 107): with a newer or unknown one they are offered as usual, and seh checks its own rules.

### Without seh

- For a project where seh is not present the actions insert the plain prompts of task 109, with its rules for reasons, modes, missing files and open changes.
- The Tasks tab then shows the information line of task 109, that the actions insert a plain prompt, with its three cases: `.seh/` is missing in the seh directory (**Copy install command**; the text says that the command belongs in the seh directory, never in a project), the project's config is missing, or both. With `artifacts`, `.seh/` and the project's file without the shared file are the second case, installed but not set up, for every such project. The setup command is named by the rule of task 109.
- The first line names the task as `<project>/<key>`, for example `Implement task app/001-login.` It is followed by `Work in <directory>.`, the project's directory or the task's worktree, because the task files and the code are in different places.
- Every path follows the rule of task 109: relative when it is inside the directory the agent runs in, else absolute. From the seh directory that gives `projects/app/docs/features/001-login.feature.md` and `Work in app.`
- A new session starts in the seh directory, as for commands. In an open session the actions work wherever it runs, because no skill has to be found.
- They are disabled when the project's own directory is missing. A problem with the directory of another project does not disable them.
- The warning of task 109 about two tasks in one checkout goes by the directory in `Work in`: two tasks of `app` in its own directory give it, a task of `app` and one of `web` do not.

### Sessions and tasks

- A submitted command names and links its session when it is written `<project>/<key>`, inserted or typed by hand. A bare key counts when exactly one registered project holds it. When two or more hold it, nothing is linked or named, and the app says so once for that prompt, with the key, the projects and the form `<project>/<key>` to use. This concerns only prompts recognised as a task command or a plain task prompt; any other prompt says nothing. The first line of a plain prompt counts by the same rules, for a project where seh is not present. An inserted reference to a prompt file counts for the project whose task directory or worktree holds the file.
- When the registry has several projects, the session name holds the project, for example `Run app/001 Login`.
- Links survive `/<prefix>moveit`: a session linked while the project's files were in its repository counts for the same task after they moved to the seh directory, and the other way round.
- The same basename in two projects is two tasks everywhere: list rows, selection, palette, starting state, session links and the **Sessions** count.

### The session's project

- Only the user changes the project a session shows. A prompt submitted in a running session never does. The one exception is the fallback of task 111, when the project leaves the registry.
- A session started from a task starts with that task's project. This goes before the starting rules of task 111.
- A session started by an agent starts with the project of the task its starting prompt names, else with its parent's project.
- When the task a session last named (it was started from it, or a prompt was recognised as its command) is in another project than the one shown, the app says that the session works on `<project>/<key>` and offers a button **Show <project>**, which chooses that project.
- This is said as long as it is true: it ends when that project is chosen, with the button or by hand, or when the session names a task of the shown project. A prompt that names no task changes nothing. It is not kept over an app restart.
- The choice affects only what the app shows. It is never sent to the agent.

### Dependencies

- A `depends` entry `<project>/<key>` is read in that project; an entry without a project is in the task's own.
- An entry that is not done disables Run it and Do it, as today, and is named with its project. An entry of an unknown project, or one whose status cannot be read, disables nothing and is named as not checked.
- With the `artifacts` key seh also needs the dependency's pull request merged, unless git or `pr` is off in that project. The app does not check it and disables nothing. For a project where seh is present it says that the merge was not checked, only when there is a local sign that it may be missing: the dependency's task branch still exists in its project's repository and holds commits that the local base branch does not. Otherwise it says nothing; the guide explains that seh checks the merge when the command runs.
- For this the app also reads `agents.git` of the composed config (task 110), by seh's rule: when any file sets it, the operations none of them sets are on, and without it all are on.
- With the `artifacts` key, an archived task whose readable status is not `done` does not satisfy a dependency.

### Documentation

- `docs/guide/se-harness.md` describes the commands with a project, where sessions start, session names, the plain prompts there, what is checked of a dependency, how to run a task from a session that was started elsewhere, and that a session keeps the shown project until the user changes it.

### Out of scope

- Tracker reads and dependency statuses kept in a tracker (task 114). Changing how seh chooses a project. The offered actions after a change request (task 107).

## Acceptance criteria

1. For task `001-login` of project `app`, each action and mode inserts `/<prefix><skill> app/001-login`, with the `Mode:` line as today, using that project's prefix. In an ordinary project the command has no project.
2. A session started from a task in a workspace set to the project directory starts in the seh directory. A workspace outside the seh directory is not offered.
3. In an open session that was started in a project directory the actions are disabled with a reason and **Run in new session** is offered. It starts one session, in the seh directory and in the workspace of the open one, whose harness input holds the command of the chosen action and mode, not sent; the open session gets no text. With a missing prompt file it offers Run it and not Do it. For a `todo` task with an unmet dependency it is not offered, because the dependency disables both of its actions; an `in review` task with an unmet dependency and no open change still offers Check it there, which ignores dependencies. With a missing registered directory it is not offered for any task. When the workspace of the open session does not belong to the seh directory, the session starts in a workspace that does. In a session that was started in the seh directory the actions are enabled and it is not offered, also after its agent has moved to a project directory.
4. With one registered directory missing, the actions of every project with seh are disabled and name it; when the directory appears they are enabled without a restart.
5. With `artifacts`, an archived `in review` task offers Check it. Its use as a dependency is unmet.
6. `/_runit app/001-login` typed by hand names and links the session. A bare key held by one project does too; a bare key held by two projects links nothing and gives one message with the key and both projects. An ordinary prompt that holds such a key, and a bare key no project holds, give no message.
7. With `001-login` in `app` and in `web`, selecting, starting, opening from the palette and the Sessions count of one never act on the other. The names of their sessions differ.
8. Links made before this task in a project directory are still counted there.
9. A session started from a `web` task while a session on `app` is open shows `web`. A child session started by an agent with `/_runit web/001-x` shows `web`; one started with a prompt that names no task shows its parent's project.
10. Submitting a `web` task's command in a session that shows `app` leaves `app` shown, and the app names that task as `web/<key>` with **Show web**. The button shows `web` and ends it; so does choosing `web` by hand. While `web` is shown, the next prompt for an `app` task names that task the same way and leaves `web` shown. A prompt that names no task, and one for a task of the shown project, add nothing. A session started from a `web` task whose user then chooses `app` names the `web` task.
11. A dependency `web/001-x` in a task of `app` is unmet while that `web` task is not done and met afterwards, whatever `app` holds under the same key. `other/001` with no such project is named as not checked and disables nothing.
12. With `artifacts`, a done dependency whose task branch holds commits missing from the local base branch shows that its merge was not checked. It shows nothing when the branch is gone or contained in the base branch, when its repository cannot be read, or when git or `pr` is off in its project. Without `artifacts` nothing is shown. No network is used. For sets of config files with a full, a partial and no `agents.git`, the value the app reads equals that of the installed `.seh/scripts/config.cjs`.
13. In a seh directory without `.seh/`, and for one project without a config beside one that has it, the actions insert the plain prompt. Read from the seh directory, each path in it leads to an existing file of that project, and `Work in` names its repository, or the worktree of a task that has one. In a session that runs in the project directory the actions are enabled and the paths lead to the same files.
14. Submitting a plain prompt for `web/001-login` names and links the session to that task while `app` has the same key.
15. A session linked to `001-login` of `app` before its files move to `projects/app` is still counted for the task afterwards, and is not counted for `001-login` of `web`.
16. Without seh, an open session on a task of `app` gives the warning of task 109 for another task of `app` and none for a task of `web`, although both sessions start in the seh directory.
17. Actions, names, links and dependencies in an ordinary project are unchanged; the existing tests pass.
18. With `.seh/` missing, or with a project's config missing, or both, the tab shows the information line of that case, and only the first case has **Copy install command**. With `artifacts` and only the shared file missing, every project with its own file has the line of the second case and no button; when the file is created, the line goes and the actions insert commands, without a refresh.
19. A task of a project without seh with an open change inserts a prompt that lists its changes, as in task 109.
20. In an open session of sidebar project P whose workspace is outside the seh directory, **Run in new session** offers exactly the workspaces of P whose directory is the seh directory, a directory below it that is not in an unregistered repository, or a task worktree of a registered project. A workspace of another sidebar project with such a directory is not offered. With none in P there is nothing to start in, and the reason says so.
21. A session without a directory of its own counts as started in the seh directory when its workspace has that directory, and, when the workspace has none, when the sidebar project has it. A session started from a task in a workspace set to the project directory still counts as started in the seh directory after an app restart, and is resumed there.

- UX: in a seh directory each of the three cases without seh shows its own text of **UX/UI decisions**, and only the case with a project config and no `.seh/` has **Copy install command**; after a copy the message names the seh directory. With `artifacts`, `.seh/` and only the shared file missing, the installed but not set up text names the seh directory and no project, the same for every project with its own file, with no **Copy install command**.
- UX: in a seh directory the information line is shown exactly when the chosen project has no seh; when Copy install command goes away while focused, focus is on the selected task's row, else the search field, else Refresh.
- UX: with a registered directory missing or not a repository, the disabled actions of a project with seh show "<directory>: Directory not found" or "<directory>: Not a git repository", in one line that names the first and counts the others, reachable by keyboard and tied to the buttons as their description; a project without seh shows it only for its own missing directory; "Insert prompt" stays enabled.
- UX: in an open session that was not started in the seh directory, each action of a project with seh that has no other reason shows "seh works only in a session started in <name>.", and a keyboard-operable **Run in new session** menu lists exactly those actions with their modes; the others show their own reason; with none left there is no menu. A session started there shows no such reason, also after its agent moved.
- UX: in such a session a task with an unmet dependency shows the dependency reason for Run it and Do it, and a task that offers Check it still lists Check it in **Run in new session**.
- UX: in a seh directory with no usable workspace the reason names the seh directory, not a seh project; in an ordinary project the text is unchanged.
- UX: in a seh directory unmet and unchecked dependencies are named with their project; "Merge not checked: <project>/<key>" is shown only for a dependency with the local sign.
- UX: enabling or disabling actions without a refresh does not move focus or change the selected task.
- UX: while the session's last named task is in another project than the shown one, the Tasks tab shows "This session works on <project>/<key>." and **Show <project>** under the select; the button shows that task and leaves focus on the select, never on the document body; no prompt changes the select.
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
- Only the user changes the shown project. Switching by the app needed a hold, a way to end it and rules for every tab, and still took the view away from someone reading it. One line with a button says the same and moves nothing.
- The information line of task 109 is built here and not in 111, because it speaks of what the actions insert.
- No new dependency. No config key and no stored data is removed; old session links stay valid.
- **Incompatible changes**, all in a seh directory: the actions insert `<project>/<key>` where they inserted a bare key; a session started from a task starts in the seh directory and not in its workspace's directory; in a session started in a project's repository the actions with seh are disabled; and where seh is not present the actions insert a plain prompt instead of a command. Ordinary projects do not change.

## UX/UI decisions

- **Actions.** In a seh directory the buttons, mode menu and workspace menu of 100 and 109 are used. When the chosen project has no seh, the information line of its case is shown, as in "Project without seh" below.
- **Project without seh.** The information line of task 109 has these texts in a seh directory, in the same place and look; with the selector it is in the list column under the search. `.seh/` missing, project config present: "seh is set up for <project> but not installed in the seh directory: actions insert a plain prompt." with **Copy install command**; after a copy, "Install command copied. Run it in the seh directory." A failed copy behaves as in task 109. `.seh/` present, project config missing: "seh is installed but not set up for <project>: actions insert a plain prompt. To set it up, run /<prefix>setit in a harness in the seh directory." Without a known prefix, "run the seh setup skill" replaces "run /<prefix>setit". With `artifacts`, `.seh/` and the project's file present and the shared file missing, the line names no project, because the whole seh directory is affected: "seh is installed but not set up in the seh directory: actions insert a plain prompt. To set it up, run /<prefix>setit in a harness there." It takes the same prefix fallback. Both `.seh/` and the project config missing: "No seh for <project>: actions insert a plain prompt." <project> is the registry name, also with one project. Only the first case has the button. The line and Copy install command stand between the search and the seh version line. A removed **Copy install command** moves focus to the selected task's row, else the search field, else Refresh.
- **Disabled reasons.** The existing reason lines under the buttons, with soft-disabled buttons; "Insert prompt" is not affected. When several apply, the first wins: session ended, directory problem, today's order, then session elsewhere.
  - Directory problem: the words of 111, "<directory>: Directory not found" or "<directory>: Not a git repository", with the path from the seh directory, one line: the first directory in registry order, and with more "… and <n> more directory problems"; the list column names all of them. For a project with seh, any registered directory that is missing or not a repository disables the actions. For a project without seh only its own missing directory does; a directory that is not a repository does not. An invalid registry lists no tasks (task 111), so it has no reason line here.
  - Session elsewhere: "seh works only in a session started in <seh directory name>.", with the folder's base name. The directory the session started in counts, not the one its agent is in now. It applies to each action of a project with seh that has no other reason; plain-prompt actions stay enabled there. An unmet dependency is such another reason for Run it and Do it only, so Check it keeps this one and stays in the menu. When at least one action has it, a **Run in new session** menu button follows the reason lines; it is the next tab stop after the action row. The menu lists, for those actions only, "<action>", "<action> with critical questions" and, after a separator, "<action> autonomously" in the danger look; actions are in button order, with a separator between them. Choosing an item starts the session in the open session's workspace and behaves as any start from a task (starting state, focus, "not inserted" message). When that workspace does not belong to the seh directory, the workspaces of the seh directory are offered instead: one is used, several are asked for, and with none the button is disabled with "No workspace belongs to this seh directory". When the button goes away while it or its menu has focus, the menu closes and focus moves to the main button of the first action, else the selected task's row, else the search field. This target, and the one for **Copy install command**, replace the general focus rule of task 111.
- **Not inserted.** In a seh directory the "not inserted" messages of 109 name `<project>/<key>`, because two projects can hold the same key.
- **No workspace.** In a seh directory the texts are "No workspace belongs to this seh directory" and "Can't read the workspaces of this seh directory", because the workspaces belong to the directory, not to one seh project.
- **New session.** The workspace menu is unchanged. No text is added about the session starting in the seh directory.
- **Dependencies.** In a seh directory every entry in "Needs … to be done" and "Couldn't check …" is named `<project>/<key>`. Where there is the local sign of a missing merge, the same paragraph, after "Couldn't check …", reads "Merge not checked: <project>/<key>, …", naming only those dependencies, not tied to a button as a reason, on tasks that offer Run it or Do it. Otherwise there is no line. A project without seh has no "Merge not checked" line. Each sentence has at most 3 names, then "and <n> more".
- **Session on another project.** A notice under the "seh project" select, in the Tasks tab (task 113 adds its tabs), reads "This session works on <project>/<key>." with the button **Show <project>**. It is announced politely once for each session and named task, moves no focus and has no Dismiss. It names the last named task and goes when that project is chosen, when the session names a task of the shown project, or when that project leaves the registry. **Show <project>** selects the named task, announces "Showing tasks of <name>" and leaves focus on the select.
- **Ambiguous key.** A toast that stays until closed, one per prompt, moving no focus. It names the session and every ambiguous key with its projects: "001-login is in app and web. Session "<session>" was not linked to it. Write app/001-login or web/001-login." With several keys each has its "is in" sentence, then "Session "<session>" was not linked to them. Write <project>/<key>." With more than two projects the form is "<project>/<key>".
- **Names.** The project comes first in the session name ("Run app/001 Login"), so it survives truncation in the sidebar. A later change in the number of projects does not rename sessions.
- **Wording.** All new text is in `STRINGS`; ordinary projects keep today's texts.
