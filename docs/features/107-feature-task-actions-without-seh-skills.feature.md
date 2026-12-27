---
id: 107-feature-task-actions-without-seh-skills
title: Task actions without seh skills
status: todo
type: feature
depends: [112-feature-offer-run-it-and-do-it-for-a-task-with-an-open-change, 113-feature-extract-task-running-and-session-takeover-from-projectsview]
relates: [099-feature-tasks-tab-for-seh-projects, 100-feature-run-seh-skills-from-the-tasks-tab, 101-feature-tracker-only-task-content-in-the-tasks-tab, 102-feature-search-seh-tasks-in-the-command-palette, 105-feature-insert-file-paths-into-the-harness-as-at-references]
tracker:
ui: true
---

# Task actions without seh skills

## Abstract

The Tasks tab needs a `harness.config.json`, and its actions insert `/_` commands that only work where seh is installed. A project can have seh task files without seh: a fresh clone (`.seh/` is usually ignored by git), or files kept after seh was removed. This task shows the tasks there too and makes the same buttons insert a plain English prompt that any agent can follow. It is for engineers working on such projects.

## Requirements

### When seh is present

- seh is present when `.seh/` and `harness.config.json` are both in the directory the project is found by. Then everything works exactly as today. In a linked git worktree without `.seh/`, the `.seh/` at the same place in the repository's main checkout counts.
- Otherwise the app behaves as if there were no seh. Single skills and agents are not checked.
- Exception: when the view's directory or any directory above it holds a `seh.workspace.json`, everything stays as it is today, whatever `.seh/` and the config say. seh is installed only beside that file, and an install in a project below it makes seh refuse the whole registry. Task 114 replaces this exception with the rules for such directories.

### Tasks without seh

- The Tasks tab, "Browse tasks" and the palette's Tasks group are there when a `harness.config.json` is found as today, or, with none, when a directory holds at least one `docs/features/*.feature.md`. That directory is searched the same way: the nearest one from the view's directory up to the git repository root, outside git only the directory itself.
- Statuses come from the config when there is one. With no config, and for a step the config does not name, they are the seh defaults: `todo`, `in progress`, `implemented`, `in review`, `done`. An unreadable config is an error as today, not a reason to use the defaults.
- The tab says in one short line why seh is not used and that the actions insert a plain prompt. It tells three cases apart:
  - the config exists and `.seh/` is missing, as after a fresh clone: seh is set up here but not installed. The app offers **Copy install command**, which puts `npx se-harness install` on the clipboard and runs nothing;
  - `.seh/` exists and the config does not: seh is installed but not set up. No install command is offered;
  - neither exists: there is no seh in this project. No install command is offered.
- A text that names the setup command writes it as `/<prefix>setit`. The prefix is `seh.generatedPrefix` of the config, else the content of `.seh/PREFIX`; when neither gives one, the text says "the seh setup skill" and names no command.
- Nothing is read from a tracker and no consent is asked, because the scripts belong to seh. The link to the item stays. A task whose spec or status the config keeps in the tracker has no actions, with that reason.

### Actions

- **Run it**, **Do it** and **Check it** are offered by the same status rules, with the same menu for modes, the same ways of starting a session and the same confirmation that something was inserted. Nothing is sent without the user pressing Enter.
- They insert the prompts below. A prompt names no skill and no `/` command and refers to no seh role. The words `implementer` and `reviewer` stand only in the log rows, as data.
- A task with an open change offers **Run it** and **Do it** by the rule of task 112, and their prompts list the changes to build.
- The log rows are the ones by which task 112 closes an open change, so after Do it or Check it a changed task moves on as it does with seh.
- An unmet dependency, an ended session, a missing workspace and a session that is starting disable an action as today. A missing prompt file or design section does not.
- A task with a prompt or log but no spec file offers **Run it** only.
- **Insert prompt** works as today for a prompt file and for a missing one. For a prompt the config keeps in the tracker it is disabled with a reason that names the tracker, because nothing is read from a tracker without seh.
- When a prompt cannot be inserted, the message lets the user copy the whole prompt.
- A harness may show a long inserted prompt shortened in its input (such as "[Pasted text]"). What counts is what happens on submit: the agent gets every line, and the text the harness reports to the app begins with the prompt's first line. A session opened from an action is named and linked when it opens, so it does not depend on that report.

### Two tasks in one checkout

- Without seh nothing gives a task its own checkout. When another open session is linked to an unfinished task and works in the same place, the app warns, before the user starts **Run it** or **Do it**, that the two can overwrite each other's files, and names that session and its task. It is a warning: the actions stay enabled and nothing asks for confirmation.
- A session works in the directory its task's prompt names in `Work in`, when it names one, else in the checkout its own directory belongs to (outside git, in that directory). For a new session the directory it would start in counts.
- **Check it** gives no warning. Ended sessions, the session the prompt goes into, and projects where seh is present give none.

### Prompt texts

The key, paths and status names are the project's own. Do it:

```
Implement task 001-login.
Spec: docs/features/001-login.feature.md. Follow docs/prompt/001-login.prompt.md.
If docs/feature-log/001-login.log.md exists, read the last review in it. If that review rejected the work, fix what it names.
Meet every requirement and acceptance criterion, and stay within the spec. Add or update tests and run the relevant ones.
Set the spec's status to "in progress" when you start and "implemented" when you finish.
When you finish, add this row at the end of the table in docs/feature-log/001-login.log.md, with today's date and a one-line summary:
| YYYY-MM-DD | implementer | implemented | summary |
If the log file does not exist, create it with these two lines above the row:
| date | agent | action | note |
|------|-------|--------|------|
Do not commit or push. Report what you changed, the test results and anything left undone.
```

Check it:

```
Review task 001-login against its spec.
Spec: docs/features/001-login.feature.md.
Check each requirement and acceptance criterion in the code and tests. For each one give met or not met, with evidence (file and line, or test result). Do not fix anything.
If all are met, set the spec's status to "done"; otherwise set it to "in progress".
Then add this row at the end of the table in docs/feature-log/001-login.log.md, with today's date and a one-line summary. When anything is not met, write rejected instead of accepted and list every criterion that is not met in the summary, on the same line:
| YYYY-MM-DD | reviewer | review | review: accepted — summary |
If the log file does not exist, create it with these two lines above the row:
| date | agent | action | note |
|------|-------|--------|------|
Do not commit or push.
```

Run it:

```
Complete task 001-login from implementation to review.
Spec: docs/features/001-login.feature.md. Follow docs/prompt/001-login.prompt.md.
If docs/feature-log/001-login.log.md exists, read the last review in it. If that review rejected the work, fix what it names.
First implement it. Meet every requirement and acceptance criterion, and stay within the spec. Add or update tests and run the relevant ones.
Set the spec's status to "in progress" when you start and "implemented" when you finish.
When the implementation is finished, add this row at the end of the table in docs/feature-log/001-login.log.md, with today's date and a one-line summary:
| YYYY-MM-DD | implementer | implemented | summary |
If the log file does not exist, create it with these two lines above the row:
| date | agent | action | note |
|------|-------|--------|------|
Then review it separately, preferably with an agent that has a fresh context. Check each requirement and acceptance criterion in the code and tests. For each one give met or not met, with evidence (file and line, or test result). The review fixes nothing. After each review add this row to the same table. When anything is not met, write rejected instead of accepted and list every criterion that is not met in the summary, on the same line:
| YYYY-MM-DD | reviewer | review | review: accepted — summary |
If something is not met, set the status to "in progress", fix it, set "implemented", add the implementer row again and review again, until all are met. Then set the status to "done".
Do not commit or push. Report what you changed, the test and review results and anything left undone.
```

Variations:

- No prompt file: the `Follow …` sentence is left out.
- No spec file (Run it): the second line becomes `The spec docs/features/001-login.feature.md does not exist. Write it first, with requirements, acceptance criteria and status "todo", and show it to me for approval before you implement.` The `Follow …` sentence comes after it when there is a prompt file.
- The task has an open change (Do it and Run it): after the line that begins with `Spec:` comes the line `The spec was changed after the task was built. Changes to build:`, then one line `- <text>` for each open change, with the texts and the order of task 112. Further lines of one change follow it, indented by two spaces. A tab or another control character in a text becomes a space, because such a character makes the app refuse the insertion.
- The log is kept in the tracker: every line about the log file and its rows is left out, also the one about the last review.
- The task's files come from its worktree: a line `Work in <worktree directory>.` follows the first line.
- With critical questions, a last line: `Ask me only about critical decisions: contradictory requirements, loss of data, a new dependency, or a missing fact that changes behaviour. Decide the rest and record your decisions in the log.`
- Autonomously, a last line: `Do not ask questions; decide and record your decisions in the log.` When the prompt asks for approval of a new spec, it begins `Do not ask questions except for that approval; …`. Without a log file, `in your report` replaces `in the log`.

### Paths

- A path in a prompt is one the agent can open from where it runs: relative when the file is inside the harness's current directory, else absolute, as for inserted file references (105). For a new session that is the directory the session starts in, not the view's.

### Sessions

- A session opened from an action, or in which such a prompt is submitted, is named and linked to its task by the rules of 100, for example `Do 001 Login`, and counted under **Sessions**. The first line of the prompt decides, with the key of a known task, whether inserted or typed.

### Keeping current

- Without a restart or manual refresh the view follows `.seh/` or the config appearing or disappearing, and the first spec created or the last one removed.

### Documentation

- `docs/guide/se-harness.md` says when tasks are shown without seh, what the actions insert then, which statuses are used, how to install seh after a clone, and that two tasks in one checkout can overwrite each other.

### Out of scope

- Directories covered by `seh.workspace.json` (108, 109 and 114); here they only keep today's behaviour. Installing seh from the app. Creating worktrees without seh, or blocking parallel work.
- Editing or configuring the prompt texts. Plain prompts where seh is present.

## Acceptance criteria

1. With `.seh/` and a config, commands, reasons, session names, links and tracker reading are unchanged; the existing tests pass, with `.seh/` added to their project and the text of criterion 23 where they check the closed tab.
2. With a config but no `.seh/`, with `.seh/` but no config, and with neither, a project with a spec lists its tasks, shows the information line of its case and inserts plain prompts. Only the first case offers **Copy install command**, which puts exactly `npx se-harness install` on the clipboard and starts no process. With no config and no spec there is no Tasks tab.
3. In a linked worktree of a project whose main checkout has `.seh/` that git ignores, the actions still insert skill commands.
4. Without a config a task with status `in review` is grouped and offers Check it. With a config that has other status strings, groups and prompts use those strings.
5. With an unreadable config the tab shows today's error and offers no actions, with and without `.seh/`.
6. Each action inserts exactly the text above for its task, in each of the three modes. No text contains `/_`, the configured skill prefix with a skill name, or `Mode:`.
7. Without a prompt file Do it is enabled and its text has no `Follow` sentence. With `ui: true`, the Designer enabled and no design section, it is enabled.
8. A task with only a prompt file offers Run it alone; its text asks for the spec and its approval first, in every mode.
9. An unfinished dependency disables Run it and Do it and names the dependency.
10. For a session that runs in a subdirectory, and for a new session in a workspace whose directory differs from the view's, every path in the prompt leads to the right file from that session's directory. The same for a task whose files are in its worktree, whose prompt also names the worktree directory.
11. Submitting each of the three prompts, inserted or typed, names the session after the task and links it. The same first line with an unknown key, or in a project with seh, is an ordinary prompt.
12. A prompt that was not inserted can be copied whole, with its line breaks.
13. With a tracker configured and no `.seh/`, no consent is asked and no process is started. A task whose status is kept in the tracker offers no actions and says why; its link works.
14. Creating `.seh/` in an open project with a config switches the actions to commands, and removing it switches them back, without a refresh. Creating the first spec in a project without a config makes the tab appear.
15. A task with an open change (task 112), without seh: after the row of the Do it prompt, filled in as the prompt says, is added to its log, the change is closed and the task offers Check it. The same after the row of the Check it prompt, for `accepted` and for `rejected`. Each holds for an existing log and for a log file created by the prompt's own instructions, in the app's reading and in the installed `task-state.cjs`. The test takes the rows from the prompt text, not from a copy.
16. With an open session linked to an unfinished task in the same checkout, also in another subdirectory of it, Run it and Do it of another task show the warning naming that session and task, stay enabled, and insert as usual. No warning: for Check it, when that session has ended, when its task is finished, when it works in another worktree, when it is the session that gets the prompt, and where seh is present.
17. UX: without seh, outside a directory with seh.workspace.json, the Tasks tab shows the line of its case ("seh is set up here but not installed: …", "seh is installed but not set up: … run /<prefix>setit in a harness.", with "run the seh setup skill" when no prefix is known, or "No seh in this project: …", each with "actions insert a plain prompt"), in the list under the search toolbar and above the seh version line, the banners and "No tasks match", and in the empty state above Refresh; it is not shown with seh, under a registry, with an unreadable config, while loading or when the folder cannot be read.
18. UX: after a plain prompt is inserted the app announces "Prompt inserted. Press Enter to send it.".
19. UX: when a prompt is not inserted, a message that stays until closed names the task and has "Copy prompt" and "Dismiss", both reachable by keyboard; "Copy prompt" puts the whole prompt on the clipboard and "Prompt copied" is shown.
20. UX: when copying fails, a message says so and offers "Copy prompt" again.
21. UX: without seh a task whose spec or status is kept in the tracker shows the reason naming the tracker, and its item link, when it has a URL, is in the document head only; the tab has no consent banner, Retry for tracker content, "Show <tracker> item", "Open <KEY>" row or reading menu.
22. UX: without seh no text of the Tasks tab refers to a "seh project" or a seh script.
23. UX: when the Tasks tab closes because neither a config nor a spec is left, the message names both.
24. UX: switching between commands and prompts, or between the cases without seh, without a refresh, keeps the selected task; focus on a control that remains stays, and focus on a control that goes away, including "Copy install command", moves to the selected task's row, else the search field, else Refresh (an action button, its menu, the change list and **Show log** follow task 112); an open tracker item view gives way to the document tabs.
25. UX: without seh, for a task whose prompt is kept in the tracker, "Insert prompt" and its row menu item are disabled with "Prompt is kept in <tracker>", Enter on the row shows that text and inserts nothing, and the Do it and Run it prompts have no `Follow` sentence.
26. UX: without seh, with a tracker in the config, a task opened by key earlier stays listed, gives the reason naming the tracker and can be removed from the list with Undo.
27. UX: only with a config and no `.seh/`, "Copy install command" is under the line and reachable by keyboard; a copy shows "Install command copied. Run it in the project folder.", a failure shows the message with the command and a retry.
28. UX: the shared-checkout warning has an icon and its text, names the session and task, counts further sessions, and describes **Run it** and **Do it**, which stay enabled.
29. UX: when only some of the workspaces for a new session collide, only their menu items carry the warning detail and no line is shown.
30. A project with a config and no `.seh/`, in a directory below one that holds `seh.workspace.json`, behaves as before this task: the actions insert the same commands, and there is no information line and no **Copy install command**. The same with the registry beside the config, and with a registry that cannot be read. A project with specs and no config there has no Tasks tab, as before.
31. For a task with two open changes, one of them over two lines and one holding a tab, the Do it and the Run it prompt list both after the `Spec:` line, in log order and in the form above, and are inserted. Without an open change neither prompt has the line about changes. Check it is not offered.
32. The setup command is named with the prefix of the config, without a config with that of `.seh/PREFIX`, and as "the seh setup skill" when neither gives one. The test uses a prefix other than `_`.
33. A Run it prompt with open changes, inserted by the app and submitted in real Claude Code and real omp, is whole in the session's transcript, and the text reported to the app begins with its first line, also when the input showed it shortened. The reported payloads are kept as fixtures of the recognition test. A harness that fails this is reported to the user before the task counts as built.
34. The Do it and the Run it prompt hold the line about the last review, with the path of the task's log, before the instruction to implement and after the changes to build when there are some. The Check it and the Run it prompt ask for the unmet criteria in the summary of a rejecting row; a row filled in that way for two unmet criteria is one table row and counts as a rejecting review in the app's reading and in the installed `task-state.cjs`. With the log kept in the tracker none of these lines is there.
35. Without seh, **Insert prompt** inserts the reference to a prompt file as today, says that there is none when it is missing, and is disabled for a prompt kept in the tracker.

## Architectural decisions

- One fact, "seh is present", is decided in the main process and sent with the snapshot. The window chooses between a command and a plain prompt in one place.
- The log rows are written out in the prompts because an agent without seh cannot know the format, and any other row would leave a changed task on Run it and Do it for good.
- Warning, not blocking, for two tasks in one checkout: they may touch different files, and only the user knows.
- The version of seh (task 112) is read from the `.seh/` that counts, also the main checkout's. Without one there is no version to compare.
- This task comes after 112, which changes the same files, and after 113, which moves task running into a module of its own; it is built in parallel with neither.
- Presence is two paths and nothing finer. A partly installed seh reports its own problem when the command runs.
- `.seh/` is usually ignored by git, so it is missing in worktrees where the skills still work. That is why the main checkout counts.
- The config wins over the search for specs, so projects found today are found at the same place.
- The prompts stay in English whatever the app or project language, and tell the agent not to commit, because without seh nothing guards the git steps.
- The base branch of Changes (104) still comes from the config when there is one, with or without seh.
- The review and the repair are often done by two agents that share only the files, so the rejecting row names what is missing and the next prompt points to it.
- The open changes are written into the prompt because an agent without seh does not know that the log holds them, and the spec alone does not show what is new.
- Under a registry the exception is one plain look upwards for the file. The exact rules of a seh directory come with task 108; until then the app must only not make things worse.
- No new dependency and no migration.
- **Incompatible changes.** In a project with a config and no `.seh/`, outside a directory with a registry, the actions insert a plain prompt where they inserted a skill command, tracker items are no longer read and consent is no longer asked. The actions also stop being disabled there by a missing prompt file or design section. A project with specs and no config gets a Tasks tab. Nothing changes where seh is present. No config key and no stored data is removed.

## UX/UI decisions

- **Information line**, one text per case: config without `.seh/`, "seh is set up here but not installed: actions insert a plain prompt."; `.seh/` without a config, "seh is installed but not set up: actions insert a plain prompt. To set it up, run /<prefix>setit in a harness."; neither, "No seh in this project: actions insert a plain prompt." Without a known prefix, "run the seh setup skill" replaces "run /<prefix>setit". No line and no Copy install command in or below a directory that holds `seh.workspace.json`. It is a caption-size muted line (as `.tasks-actions__reason`) with the padding of "No tasks match". In the list it is directly under the search toolbar, above the seh version line, the banners and "No tasks match". In the empty state it is under "No tasks yet. ..." and above Refresh. It is not shown while loading or when the folder cannot be read. It is static text: no banner, no dismiss, not an alert. Hidden with seh present and while the config error is shown (there are no actions then).
- **Actions:** labels, order, primary button, mode menu and workspace menu do not change. A switch between commands and prompts keeps the selected task, and focus stays on a control that remains. When the focused control goes away, focus moves to the selected task's row, else to the search field, else (empty state) to Refresh. An action button, a menu opened from one, the change list and **Show log** follow the focus rule of task 112 instead, which wins over this one. An open tracker item view closes and the document tabs return.
- **Copy install command:** only in the first case, a compact secondary button under the line, with the command as its tooltip. In the empty state it belongs to the line, and Refresh stays the state's own action. After a copy: "Install command copied. Run it in the project folder." On failure a message that stays until closed: "Could not copy the command npx se-harness install." with "Copy install command" and "Dismiss".
- **Shared checkout:** a line with the warning icon, in normal text colour, after the reason lines and before the dependency line; it describes **Run it** and **Do it**: "\"<session>\" (task <key>) works in this checkout. The two can overwrite each other's files." With more, the first in sidebar order is named: "\"<session>\" (task <key>) and <n> more sessions work in this checkout. They can overwrite each other's files." (for one more: "and 1 more session work"). When a new session can start in several workspaces and only some collide, there is no line; each colliding item of the workspace menu has the detail "Also used by \"<session>\" (<key>): files can be overwritten". No dialog, toast or live announcement.
- **Confirmation:** a plain prompt is announced as "Prompt inserted. Press Enter to send it." With seh the current command text stays.
- **Insert prompt with a tracker-kept prompt:** without seh the button stays, disabled, with "Prompt is kept in <tracker>". The row menu item is disabled with the same hint, and Enter on the row selects the task and shows the same text. Nothing is inserted. Do it and Run it stay enabled by their own rules and leave the `Follow` sentence out.
- **Not inserted:** the message does not print the prompt (too long for a toast). It names the task and has a "Copy prompt" button and "Dismiss", stays until closed and is not replaced by later toasts, as today. Texts: "The prompt for <key> was not inserted, the harness does not accept pasted text yet." and "The harness did not become ready. The prompt for <key> was not inserted." After a copy: "Prompt copied". If copying fails, the message returns as "Could not copy the prompt for <key>." with the same buttons, so the text is not lost. Reuse the toast action and `window.seh.clipboard.writeText`.
- **Kept in the tracker:** the action row says "No actions: the spec is kept in <tracker>" or, when only the status is, "No actions: the status is kept in <tracker>", and the item link stays in the document head, as today, when the item has a URL; no second link is added to the action row. A tracker document view says "The <kind> is kept in <tracker>." with the link and no Retry. No consent banner, "Show <tracker> item", "Open <KEY>" row, reading menu or tracker failure banner. A task with a tracker status has the "status not read" chip, never "reading status…". Tasks opened by key earlier stay listed while the config names the tracker, with "No actions: the spec is kept in <tracker>" and "Remove from list" with its Undo.
- **No "seh" in other texts without seh:** "No workspace belongs to this project", "Can't read the workspaces of this project".
- **Tab gone:** the message shown when the Tasks tab closes becomes "No harness.config.json or spec in docs/features here, so there are no tasks." The same text answers a request for Tasks where there are none.
