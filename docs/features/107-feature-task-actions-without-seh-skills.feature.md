---
id: 107-feature-task-actions-without-seh-skills
title: Task actions without seh skills
status: todo
type: feature
depends: [112-feature-offer-run-it-and-do-it-for-a-task-with-an-open-change]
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

### Tasks without seh

- The Tasks tab, "Browse tasks" and the palette's Tasks group are there when a `harness.config.json` is found as today, or, with none, when a directory holds at least one `docs/features/*.feature.md`. That directory is searched the same way: the nearest one from the view's directory up to the git repository root, outside git only the directory itself.
- Statuses come from the config when there is one. With no config, and for a step the config does not name, they are the seh defaults: `todo`, `in progress`, `implemented`, `in review`, `done`. An unreadable config is an error as today, not a reason to use the defaults.
- The tab says in one short line why seh is not used and that the actions insert a plain prompt. It tells three cases apart:
  - the config exists and `.seh/` is missing, as after a fresh clone: seh is set up here but not installed. The app offers **Copy install command**, which puts `npx se-harness install` on the clipboard and runs nothing;
  - `.seh/` exists and the config does not: seh is installed but not set up. No install command is offered;
  - neither exists: there is no seh in this project. No install command is offered.
- Nothing is read from a tracker and no consent is asked, because the scripts belong to seh. The link to the item stays. A task whose spec or status the config keeps in the tracker has no actions, with that reason.

### Actions

- **Run it**, **Do it** and **Check it** are offered by the same status rules, with the same menu for modes, the same ways of starting a session and the same confirmation that something was inserted. Nothing is sent without the user pressing Enter.
- They insert the prompts below. A prompt names no skill and no `/` command and refers to no seh role. The words `implementer` and `reviewer` stand only in the log rows, as data.
- The log rows are the ones by which task 112 closes an open change, so after Do it or Check it a changed task moves on as it does with seh.
- An unmet dependency, an ended session, a missing workspace and a session that is starting disable an action as today. A missing prompt file or design section does not.
- A task with a prompt or log but no spec file offers **Run it** only.
- **Insert prompt** works as today.
- When a prompt cannot be inserted, the message lets the user copy the whole prompt.

### Two tasks in one checkout

- Without seh nothing gives a task its own checkout. When another open session is linked to an unfinished task and works in the same place, the app warns, before the user starts **Run it** or **Do it**, that the two can overwrite each other's files, and names that session and its task. It is a warning: the actions stay enabled and nothing asks for confirmation.
- A session works in the directory its task's prompt names in `Work in`, when it names one, else in the checkout its own directory belongs to (outside git, in that directory). For a new session the directory it would start in counts.
- **Check it** gives no warning. Ended sessions, the session the prompt goes into, and projects where seh is present give none.

### Prompt texts

The key, paths and status names are the project's own. Do it:

```
Implement task 001-login.
Spec: docs/features/001-login.feature.md. Follow docs/prompt/001-login.prompt.md.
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
Then add this row at the end of the table in docs/feature-log/001-login.log.md, with today's date and a one-line summary. Write rejected instead of accepted when anything is not met:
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
First implement it. Meet every requirement and acceptance criterion, and stay within the spec. Add or update tests and run the relevant ones.
Set the spec's status to "in progress" when you start and "implemented" when you finish.
When the implementation is finished, add this row at the end of the table in docs/feature-log/001-login.log.md, with today's date and a one-line summary:
| YYYY-MM-DD | implementer | implemented | summary |
If the log file does not exist, create it with these two lines above the row:
| date | agent | action | note |
|------|-------|--------|------|
Then review it separately, preferably with an agent that has a fresh context. Check each requirement and acceptance criterion in the code and tests. For each one give met or not met, with evidence (file and line, or test result). The review fixes nothing. After each review add this row to the same table. Write rejected instead of accepted when anything is not met:
| YYYY-MM-DD | reviewer | review | review: accepted — summary |
If something is not met, set the status to "in progress", fix it, set "implemented", add the implementer row again and review again, until all are met. Then set the status to "done".
Do not commit or push. Report what you changed, the test and review results and anything left undone.
```

Variations:

- No prompt file: the `Follow …` sentence is left out.
- No spec file (Run it): the second line becomes `The spec docs/features/001-login.feature.md does not exist. Write it first, with requirements, acceptance criteria and status "todo", and show it to me for approval before you implement.` The `Follow …` sentence comes after it when there is a prompt file.
- The log is kept in the tracker: every line about the log file and its rows is left out.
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

- Directories covered by `seh.workspace.json` (108, 109 and 114). Installing seh from the app. Creating worktrees without seh, or blocking parallel work.
- Editing or configuring the prompt texts. Plain prompts where seh is present.

## Acceptance criteria

1. With `.seh/` and a config, commands, reasons, session names, links and tracker reading are unchanged; the existing tests pass.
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
17. UX: without seh the Tasks tab shows the line of its case ("seh is set up here but not installed: …", "seh is installed but not set up: … run /_setit in a harness." or "No seh in this project: …", each with "actions insert a plain prompt"), in the list under the search toolbar and above folder errors and "No tasks match", and in the empty state above Refresh; it is not shown with seh, with an unreadable config, while loading or when the folder cannot be read.
18. UX: after a plain prompt is inserted the app announces "Prompt inserted. Press Enter to send it.".
19. UX: when a prompt is not inserted, a message that stays until closed names the task and has "Copy prompt" and "Dismiss", both reachable by keyboard; "Copy prompt" puts the whole prompt on the clipboard and "Prompt copied" is shown.
20. UX: when copying fails, a message says so and offers "Copy prompt" again.
21. UX: without seh a task whose spec or status is kept in the tracker shows the reason naming the tracker, and its item link, when it has a URL, is in the document head only; the tab has no consent banner, Retry for tracker content, "Show <tracker> item", "Open <KEY>" row or reading menu.
22. UX: without seh no text of the Tasks tab refers to a "seh project" or a seh script.
23. UX: when the Tasks tab closes because neither a config nor a spec is left, the message names both.
24. UX: switching between commands and prompts, or between the cases without seh, without a refresh, keeps the selected task; focus on a control that remains stays, and focus on a control that goes away, including "Copy install command", moves to the selected task's row, else the search field, else Refresh; an open tracker item view gives way to the document tabs.
25. UX: without seh, for a task whose prompt is kept in the tracker, "Insert prompt" and its row menu item are disabled with "Prompt is kept in <tracker>", Enter on the row shows that text and inserts nothing, and the Do it and Run it prompts have no `Follow` sentence.
26. UX: without seh, with a tracker in the config, a task opened by key earlier stays listed, gives the reason naming the tracker and can be removed from the list with Undo.
27. UX: only with a config and no `.seh/`, "Copy install command" is under the line and reachable by keyboard; a copy shows "Install command copied. Run it in the project folder.", a failure shows the message with the command and a retry.
28. UX: the shared-checkout warning has an icon and its text, names the session and task, counts further sessions, and describes **Run it** and **Do it**, which stay enabled.
29. UX: when only some of the workspaces for a new session collide, only their menu items carry the warning detail and no line is shown.

## Architectural decisions

- One fact, "seh is present", is decided in the main process and sent with the snapshot. The window chooses between a command and a plain prompt in one place.
- The log rows are written out in the prompts because an agent without seh cannot know the format, and any other row would leave a changed task on Run it and Do it for good.
- Warning, not blocking, for two tasks in one checkout: they may touch different files, and only the user knows.
- The version of seh (task 112) is read from the `.seh/` that counts, also the main checkout's. Without one there is no version to compare.
- This task comes after 112 and changes the same files; the two are not built in parallel.
- Presence is two paths and nothing finer. A partly installed seh reports its own problem when the command runs.
- `.seh/` is usually ignored by git, so it is missing in worktrees where the skills still work. That is why the main checkout counts.
- The config wins over the search for specs, so projects found today are found at the same place.
- The prompts stay in English whatever the app or project language, and tell the agent not to commit, because without seh nothing guards the git steps.
- The base branch of Changes (104) still comes from the config when there is one, with or without seh.
- No new dependency and no migration. No existing behaviour with seh present, no config and no contract is removed or changed. Without `.seh/` the actions insert other text than before.

## UX/UI decisions

- **Information line**, one text per case: config without `.seh/`, "seh is set up here but not installed: actions insert a plain prompt."; `.seh/` without a config, "seh is installed but not set up: actions insert a plain prompt. To set it up, run /_setit in a harness."; neither, "No seh in this project: actions insert a plain prompt." It is a caption-size muted line (as `.tasks-actions__reason`) with the padding of "No tasks match". In the list it is directly under the search toolbar, above folder errors and "No tasks match". In the empty state it is under "No tasks yet. ..." and above Refresh. It is not shown while loading or when the folder cannot be read. It is static text: no banner, no dismiss, not an alert. Hidden with seh present and while the config error is shown (there are no actions then).
- **Actions:** labels, order, primary button, mode menu and workspace menu do not change. A switch between commands and prompts keeps the selected task, and focus stays on a control that remains. When the focused control goes away, focus moves to the selected task's row, else to the search field, else (empty state) to Refresh. An open tracker item view closes and the document tabs return.
- **Copy install command:** only in the first case, a compact secondary button under the line, with the command as its tooltip. In the empty state it belongs to the line, and Refresh stays the state's own action. After a copy: "Install command copied. Run it in the project folder." On failure a message that stays until closed: "Could not copy the command npx se-harness install." with "Copy install command" and "Dismiss".
- **Shared checkout:** a line with the warning icon, in normal text colour, after the reason lines; it describes **Run it** and **Do it**: "\"<session>\" (task <key>) works in this checkout. The two can overwrite each other's files." With more, the first in sidebar order is named: "\"<session>\" (task <key>) and <n> more sessions work in this checkout. They can overwrite each other's files." (for one more: "and 1 more session work"). When a new session can start in several workspaces and only some collide, there is no line; each colliding item of the workspace menu has the detail "Also used by \"<session>\" (<key>): files can be overwritten". No dialog, toast or live announcement.
- **Confirmation:** a plain prompt is announced as "Prompt inserted. Press Enter to send it." With seh the current command text stays.
- **Insert prompt with a tracker-kept prompt:** without seh the button stays, disabled, with "Prompt is kept in <tracker>". The row menu item is disabled with the same hint, and Enter on the row selects the task and shows the same text. Nothing is inserted. Do it and Run it stay enabled by their own rules and leave the `Follow` sentence out.
- **Not inserted:** the message does not print the prompt (too long for a toast). It names the task and has a "Copy prompt" button and "Dismiss", stays until closed and is not replaced by later toasts, as today. Texts: "The prompt for <key> was not inserted, the harness does not accept pasted text yet." and "The harness did not become ready. The prompt for <key> was not inserted." After a copy: "Prompt copied". If copying fails, the message returns as "Could not copy the prompt for <key>." with the same buttons, so the text is not lost. Reuse the toast action and `window.seh.clipboard.writeText`.
- **Kept in the tracker:** the action row says "No actions: the spec is kept in <tracker>" or, when only the status is, "No actions: the status is kept in <tracker>", and the item link stays in the document head, as today, when the item has a URL; no second link is added to the action row. A tracker document view says "The <kind> is kept in <tracker>." with the link and no Retry. No consent banner, "Show <tracker> item", "Open <KEY>" row, reading menu or tracker failure banner. A task with a tracker status has the "status not read" chip, never "reading status…". Tasks opened by key earlier stay listed while the config names the tracker, with "No actions: the spec is kept in <tracker>" and "Remove from list" with its Undo.
- **No "seh" in other texts without seh:** "No workspace belongs to this project", "Can't read the workspaces of this project".
- **Tab gone:** the message shown when the Tasks tab closes becomes "No harness.config.json or spec in docs/features here, so there are no tasks." The same text answers a request for Tasks where there are none.
