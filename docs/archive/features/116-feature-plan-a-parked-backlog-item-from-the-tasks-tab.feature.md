---
id: 116-feature-plan-a-parked-backlog-item-from-the-tasks-tab
title: Plan a parked backlog item from the Tasks tab
status: done
type: feature
depends: [115-feature-show-parked-backlog-items-in-the-tasks-tab, 109-feature-task-actions-without-seh-skills, 112-feature-run-tasks-from-a-seh-directory-with-several-projects]
relates: [100-feature-run-seh-skills-from-the-tasks-tab, 114-feature-read-trackers-of-seh-projects-in-a-seh-directory]
tracker:
ui: true
---

# Plan a parked backlog item from the Tasks tab

## Abstract

Task 115 lists the parked files of `docs/backlog/` in the Tasks tab. This task adds the action that has an agent turn one into a plan, with seh or without it, and shows which sessions work on an item. It is for engineers who come back to parked work.

Terms (seh directory, seh project, task directory, seh is present) are those of task 110. Item and shared item are those of task 115.

## Requirements

### Plan it

- An item offers **Plan it** with the three modes of the task actions. It inserts text into the harness input and never sends it. In a session view the text goes to the open session; in workspace and project views to a new session, by the rules of the task actions.
- Where seh is present the text is one line, `/<prefix>planit` with a request to plan a new task from the backlog item at its path and then to close the item (below). In a seh directory the request also names the chosen project, also with one registered project and for an item that is not shared. The mode line is added as for the task actions.
- The text holds the item's path, never its content, and names the path once. In both variants the path stands in backticks on the first line, after the words `backlog item`, so a path with spaces has a clear end. In a seh directory ``for project `<name>` `` follows the path in both variants. The app recognises the submitted text by this line and takes the item and the project from it, not from what is chosen in the tab when the text is submitted. The History line and the `## History` heading stand in backticks too, and the seh text holds no double quotes and no single quotes around a value: omp removes them from the arguments of a command.
- The seh text with its mode line has at most 790 characters for an item path of up to 200 characters and a project name of up to 30: Claude Code folds a longer paste and then does not start the skill. The archive folder is therefore described from the item's place, not written as a second path. A longer text is still inserted whole; in a Claude Code session a message then says that `/<prefix>planit` may not start from it.
- To close the item, once every spec made from it is saved, the agent:
  - adds the line `- YYYY-MM-DD: moved to plan <key>` at the end of its history section, whatever the language of the heading (`## History`, `## Historia`), with today's date and the key of each spec; only a file without such a section gets `## History`,
  - moves the file to the `docs/archive/backlog/` beside its `docs/backlog/`; when the name is taken there, it adds `-2`, `-3` and so on, and overwrites nothing.
- In every variant the agent ends by giving the key of each spec and saying whether the move of the item is committed.
- In a seh directory with `artifacts`, for an item outside the chosen project's task directory, the request also says not to pass the item's old or new path to the commit of the spec. seh refuses the whole commit when one path is outside that directory.
- Where seh is not present the text is a plain English prompt. It asks the agent to:
  - read the item and write a spec in the project's `docs/features/` as `<number>-<slug>.feature.md`, numbered after the highest number there and in `docs/archive/features/`, with three digits, from `001`, and checked again just before the file is written,
  - give it `id`, `title`, `status` (the configured first status, else `todo`) and `type` in the frontmatter, and an abstract, requirements and acceptance criteria,
  - write several such specs when the item holds several separate tasks,
  - then close the item as above, implement nothing, and not commit or push.
- The plain prompt asks for approval before the spec is written in the interactive mode only. In the critical mode the agent asks only about critical decisions; in the autonomous mode it asks nothing and records its decisions in the spec. In a seh directory it names the project, its repository and its task directory.
- Paths follow the rule of task 109: relative inside the directory the agent works in, else absolute.
- **Plan it** is disabled with the reason, as the task actions are, when the session has ended, no workspace can take a session, or the config is unreadable. Where seh is present in a seh directory, it is also disabled when a registered directory cannot be used, or the open session was not started in the seh directory; **Run in new session** is then offered by the rules of task 112. Where seh is not present in a seh directory, it is disabled when the chosen project's own directory is missing, also for a shared item.
- A new session started from an item is named `Plan <title>`, or `Plan <project>/<title>` in a seh directory with several registered projects. Submitting the text in an open session names that session the same way, unless the user named it. A new session starts where a task's session would start, and in a seh directory shows the chosen project. It is linked to the item, not to a task. Planning an item never gives the notice "This session works on <task>."
- When the text cannot be inserted, the message offers to copy it.
- The app itself moves, changes and deletes no file. When the agent has moved the item, its row goes away. A new spec kept in files appears in its group. One kept only in the tracker has no file, so it is not listed by itself: it is opened by the key the agent gave, typed in search.

### Sessions of an item

- An item shows its open sessions as a task does, with the same link to them: the sessions started from it and those in which the text of its **Plan it** was submitted. A shared item shows them with every project. They disable nothing.

### Documentation

- `docs/guide/se-harness.md` describes what **Plan it** inserts with and without seh, that the move of an item may be left to the user to commit, that a plan kept only in the tracker is opened by typing its key in search, and which sessions an item shows.

### Out of scope

- Other actions on an item. Creating, editing, archiving or deleting an item in the app. Changing the `_parkit` skill or seh.

## Acceptance criteria

1. In an ordinary project with seh, **Plan it** inserts one line starting `/<prefix>planit` that asks for a new task and holds the item's path once in backticks, the History line and the archive folder, plus the `Mode:` line in the critical and autonomous modes. Nothing is sent.
2. In a seh directory the first line names the chosen project after the path, in both variants. For a shared item, choosing `web` instead of `app` changes the project named, and the archive folder is that of the seh directory.
3. Without seh the inserted prompt contains no seh command, names the item, the folder of the new spec, the status to write, the History line and the archive folder, and says not to implement or commit. Its approval sentence is there only in the interactive mode. A spec written as the prompt says is listed under Todo.
4. In a seh directory, each path in the text for a project without seh leads to that project's files, read from the directory the session works in.
5. Each disabling reason of the requirements disables **Plan it** and is shown, also the missing directory of a project without seh, for a shared item. In a session started outside the seh directory, **Run in new session** starts one session in the seh directory whose input holds the text, and the open session gets none.
6. A session started from an item is named `Plan <title>`, with several registered projects `Plan <project>/<title>`, is counted in the item's sessions and in no task's, and in a seh directory shows the project the item was planned for.
7. A refused insertion gives a message that copies the full text.
8. An item and a task with the same name, and a shared and a project item with the same file name, are planned separately.
9. No action of the app changes a file in `docs/backlog/` or `docs/archive/backlog/`.
10. Task actions and the session links of tasks are unchanged; the existing tests pass.
11. In a seh directory with `artifacts`, the text for a shared item and for an item in the project's repository says that the moved file is not passed to the commit; the text for an item in the task directory does not.
12. The text says to close the item only after every spec made from it is saved, to use the history section the file has in any language, to add a number to a name that is taken in the archive folder, and to end with the key of each spec and whether the move is committed.
13. An item with an open session started from it, or in which its **Plan it** text was submitted, shows "Sessions: 1", which opens that session. With two item files of the same name only the right one shows it; an item whose file name holds a space is recognised too. Submitting the text names a session with a default or automatic name as in criterion 6 and leaves a name the user gave. It is still shown after a restart of the app while the session runs.
14. The longest seh text (seh directory with `artifacts`, item outside the task directory, autonomous mode, item path of 200 characters, project name of 30) has at most 790 characters. Pasted and submitted in the real Claude Code and omp, it is taken as the command and its arguments arrive whole, the backticks included; the submitted text links the session to the item.
15. In a project whose specs are kept only in the tracker, a planned item leaves the list with the message "This item was moved or removed.", and typing the new key in search offers to open it.
16. A shared item's text inserted for `app` and submitted after `web` was chosen in the tab names the session for `app`.
17. No notice "This session works on <task>." appears for a session in which an item is planned, and a notice about a task it named earlier is not changed by it.
18. UX: A disabled "Plan it" stays focusable and its reason is read with it.
19. UX: While a session started from an item is starting, that item's "Plan it" is disabled with "Starting a session…"; another item or a task with the same name stays enabled.
20. UX: A shared item in a seh directory shows "Shared item. The plan is made for <project>." with the chosen project; other items do not.
21. UX: An item row with open sessions shows the "Sessions: N" chip after its other chips.
22. UX: A selected item has one primary "Plan it" split button with the two other modes and, with open sessions, the "Sessions: N" link in the same row.
23. UX: With an unreadable item, "Plan it" is disabled with "Can't read this item".
24. UX: A successful insertion announces "Command inserted. Press Enter to run it." with seh and "Prompt inserted. Press Enter to send it." without.
25. UX: A refused insertion shows the D5 message with its reason and "Copy request", which copies the whole text.
26. UX: A text over 790 characters inserted into a Claude Code session shows the D6 message; in omp, and with a shorter text, it does not appear.

## Architectural decisions

- The agent moves the file, after the spec is saved. The app cannot tell when a plan is finished, and the Tasks tab writes no project files.
- The agent writes which spec an item became, in the History form that `_parkit` and `_mapit` already use. The app shows no such link, because it does not read the archive.
- Sessions of items use the stored links that tasks have, told apart by the item's folder, so stored data needs no migration.
- The seh text is one command line plus the mode line, as for the task actions, but longer. Measured with Claude Code 2.1.357: a paste of 790 characters starts the skill; one of 810 is folded, reaches the agent as pasted text and starts none. omp 19.8.9 takes the command also at 1743 characters, so only Claude Code sets the limit. Whether the model in omp then loads the skill was not measured, as no model was reached; the task actions depend on the same step.
- The item is named by a plain path and not by an `@` reference. An `@` reference also starts the skill and attaches the file's content, but the form differs between harnesses, and the agent that writes the spec reads the file by its path anyway.
- Backticks mark the path, because both harnesses keep them: omp drops double quotes and breaks single ones. omp also makes several spaces in a row one space, so a file name with such spaces reaches its agent changed; this rare case is accepted. The app gets the text from omp as it was pasted.
- The project is always named in a seh directory, because seh could not choose one for a shared item.
- Compatible change: no config key or stored data is removed or changed.

## UX/UI decisions

### Action row

- D1: **Plan it** is the primary split button of an action row between the item's path and its text, with "Plan it with critical questions" and, after a separator in the danger look, "Plan it autonomously". When disabled it is soft-disabled, with the reason on a line below in the texts of the task actions; an unreadable config reads "harness.config.json can't be read". While a session for the item is starting it reads "Starting a session…"; this is tracked per item file, not per name. "Run in new session", its menu and the workspace menu work as on a task. "Sessions: N" stands in the row as on a task. No shared-checkout warning. Reason: same pattern as the task actions; planning is not a build.
- D2: A shared item in a seh directory has the line "Shared item. The plan is made for <project>." under the action row, after the reasons. Reason: the project tab, not the file, decides the target.
- D3: An item row shows the "Sessions: N" chip of a task row after its other chips. Reason: an item already being planned is seen in the list.

### States and feedback

- D4: With an item file that cannot be read, **Plan it** is soft-disabled with "Can't read this item". Reason: the agent is not sent to a file the app cannot read.
- D5: Success is announced as for tasks: "Command inserted. Press Enter to run it." with seh, "Prompt inserted. Press Enter to send it." without. A refused insertion is a sticky toast "The plan request for "<title>" was not inserted, the harness does not accept pasted text yet." (new session not ready: "The harness did not become ready. The plan request for "<title>" was not inserted.") with "Copy request"; then "Request copied", or "Could not copy the plan request for "<title>"." with the same button. The same with and without seh. Reason: the line is too long to show in a message.
- D6: A text over the limit gives a sticky toast after the insertion: "The request is long. Claude Code may not start /<prefix>planit from it." Reason: the user can still see it before pressing Enter; it is rare, so it does not block.
