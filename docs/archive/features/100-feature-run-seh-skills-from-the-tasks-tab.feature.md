---
id: 100-feature-run-seh-skills-from-the-tasks-tab
title: Run seh skills from the Tasks tab
status: done
type: feature
depends: [099-feature-tasks-tab-for-seh-projects]
relates: [021-session-auto-name-from-first-prompt, 073-bug-session-auto-name-never-tag-markup]
tracker:
ui: true
---

# Run seh skills from the Tasks tab

## Abstract

The Tasks tab (099) shows seh tasks but the user still types skill commands by hand and renames sessions to tell them apart. This task adds actions that depend on the task's status and put the matching seh command into a session, in the chosen mode. Sessions get a readable name from the action and the task, and each task shows its open sessions. It is for software engineers who work with seh.

It is the second of three tasks.

## Requirements

**Actions per task**

| Task | Actions |
|---|---|
| status todo or in progress | Run it (`runit`), Do it (`doit`) |
| status implemented or in review | Check it (`checkit`) |
| status done, or archived | none |
| status matching none of `agents.statuses`, or none | none, with the reason |
| status kept in Jira / Azure DevOps | Run it only (the skill finds the stage itself) |

- No spec file: no actions, with the reason.
- No prompt file: "Do it" is disabled, with the reason.
- `ui: true`, Designer enabled and no UX/UI decisions section: "Do it" is disabled ("needs design first"); "Run it" stays.
- A `depends` entry that is not done (and not archived): "Run it" and "Do it" are disabled and name the entry. An entry whose status the app cannot read does not block.

**Modes**
- Each action is a split button. The main button is interactive. Its menu has "<action> with critical questions" and, after a separator, "<action> autonomously" in the danger style.
- A menu choice acts at once, without confirmation, and is not remembered.

**The command**
- First line: `/`, then `seh.generatedPrefix`, the skill name and the task's basename. Critical and autonomous add a second line `Mode: critical` or `Mode: autonomous`; interactive adds nothing.
- The command is inserted, never sent: the user presses Enter. The app inserts it only as a bracketed paste, so the line break cannot send it.
- Focus moves to the harness input. The app does not clear text already typed there.

**Where it goes**
- Session view: into the open session. With an ended session the actions are disabled, with the reason.
- Workspace and project views: a click always opens a new session with the workspace's harness, and inserts the command once the harness is ready for input. If it does not become ready, nothing is inserted and a message says so.
- Project view: the offered workspaces are those whose directory belongs to the same seh project as the project (same `harness.config.json`, found as in 099), subdirectories included; with several the user picks one from a list; with one there is no list; with none the actions are disabled with the reason. Other workspaces are not offered.

**Session names**
- "<Run|Do|Check> <number> <title>" for file tasks (leading number of the basename); "<Run|Do|Check> <tracker key> <title>" for a task with a tracker key; basename when there is neither. A title written with YAML quotes gives a name without them.
- A name built from a task is at most 80 characters, cut as automatic names are today. Other automatic names keep 40.
- A new session opened from an action gets the name at once, before the command is submitted. In other sessions the name is taken when a `runit`, `doit` or `checkit` command for a known task is submitted, not when it is inserted; a command typed by hand counts the same. The command may be followed by a `Mode:` line.
- Such a command replaces an automatic name, so the last one wins. A name the user gave (New session dialog, Rename, `--name`) is never replaced.
- Other prompts submitted after a command leave the task name in place.
- A submitted prompt path of a known task (099 "Insert prompt", or the same path dragged or typed) gives a default-named session the name "<number> <title>", or "<tracker key> <title>" for a task with a tracker key, at most 80 characters. It replaces no other name; a later seh command replaces it as above.
- The path is recognised when the first line starts with it, as inserted (bare, or shell-quoted by `quotePathForShell` in `src/renderer/files/filesModel.ts`), followed by the end of the line or whitespace, so words added after it are allowed. It is the task's `docs/prompt/<basename>.prompt.md` (`docs/archive/prompt` when archived) in the seh directory of the session (099, also when the session starts in a subdirectory) or in that task's worktree. Any other path or an unknown file is treated as today.
- A known task is a task of the seh project found for the session's directory (099); in a session outside a seh directory no command or path names it from a task.

**Sessions of a task**
- A task shows how many open sessions worked on it ("Sessions: 2"). Choosing it goes to the session; with several, the user picks from a list. The count is absent at zero.
- A session belongs to a task when it was opened from its action or submitted a recognised command or prompt path for it. This survives an app restart. Archived and ended sessions are not counted.

## Acceptance criteria

- Each row of the table gives exactly its actions, with project status strings that differ from the defaults.
- "Do it" is disabled for a missing prompt, a missing UX section and an unmet `depends`, each with its reason.
- With a non-default `seh.generatedPrefix` the inserted command uses it.
- The main button inserts one line; the menu items insert the command and the matching `Mode:` line; nothing is sent in any case.
- seh recognises the submitted command: the run gate gets the run and the mode.
- In project and workspace views a click opens a new session even when another session of the task is open.
- A submitted `/_checkit <basename>` in a default-named session names it "Check <number> <title>".
- A session named from an ordinary sentence, then given a "Do it" command, takes the task name; "Do it" followed by "Check it" in one session ends as "Check <number> <title>".
- An ordinary prompt after a command keeps the task name.
- A name given by the user (New session dialog, Rename, `--name`) survives every command.
- A new session from a project or workspace view has the task name before Enter; an open session changes its name only on submit.
- A title in YAML quotes gives a name without quotes; a long one is cut at 80 characters, while an ordinary automatic name is still cut at 40.
- Live check: the command submitted in a real Claude Code session and in a real omp session names the session, both as one line and with the `Mode:` line. Cursor Agent live checks are not required.
- A command for an unknown task, and any other slash command, change no name.
- A submitted prompt path, bare or quoted (a directory with a space), from the seh directory or a worktree, also in a session started in a subdirectory, alone or followed by words, names a default-named session "<number> <title>" and counts it in "Sessions: N"; a renamed or automatically named session keeps its name. Another path or a missing task names it as today.
- After a restart the task still shows its open sessions.
- UX: the actions, their reasons and "Sessions: N" are in the document header in session, workspace and project views; task rows offer no actions.
- UX: each action is a button plus a chevron named "More <action> options"; the menu holds "<action> with critical questions", a separator and "<action> autonomously" in the danger style.
- UX: the split button and its menu work by keyboard alone, and Escape returns focus to the chevron.
- UX: a disabled button in the action row stays focusable, does nothing when pressed and has its reason as visible text; each distinct reason appears once, and a todo task without a prompt file in a session shows "Do it, Insert prompt: No prompt file".
- UX: a task without a readable spec or config, or with an unknown or missing status, shows "No actions: ..." with the reason; a done or archived task shows no split buttons and no text about actions.
- UX: an inserted command leaves focus in the harness input and is announced; in an open session with the harness hidden, it is shown.
- UX: a new session opens without a dialog; a harness that does not become ready gives a sticky toast naming the command, and nothing is inserted.
- UX: while a new session of a task is starting, its action buttons are disabled with "Starting a session…", so a double click opens one session.
- UX: moving to another view before the harness is ready does not move focus back.
- UX: in a project view with several workspaces the workspace menu appears after the click, and Escape starts nothing.
- UX: "Sessions: N" is absent at zero; with one session it goes there, with several it opens a list with session and workspace names.
- UX: in a session view "Insert prompt" is shown for every task, done, archived and "No actions" ones included.
- UX: both not-inserted toasts stay until dismissed and name the whole command, mode included.
- UX: Escape in the workspace menu returns focus to the button that opened the flow.
- UX: the session on screen reads "current" in the Sessions list, and "Sessions: 1" for it focuses its harness.

## Architectural decisions

- Insert, never send. Why: the user adds notes, and a mis-click starts no agent.
- The app names the session; the command stays first. Why: seh recognises a command only on the first line.
- A seh command for a known task may replace an automatic name. This changes the 021 rule that an automatic name is never replaced, for these commands only. Why: the name must say what the session is doing now.
- A submitted prompt path of a known task names a default-named session from the task. This changes the 021 rule that a line starting with `/` gives no name, for these paths only. Why: the path says nothing readable, and 101 names the session for a tracker prompt too.
- Task names get 80 characters. Why: most task names would be cut at 40; the sidebar and tiles already shorten by width and show the full name in the tooltip.
- Which task a session worked on is stored in the app database (a new migration, additive). Why: it must survive restarts and cannot be read from the terminal.
- The app only mirrors seh's gates to disable buttons; seh still enforces them. Why: the app runs no `.seh/scripts`.
- No new dependency. Prompts that are neither a `runit`, `doit` or `checkit` command nor a prompt path of a known task name sessions exactly as today. The only changed behaviour is the replacement of automatic names by such commands and the naming by such paths; no config key or public contract is removed.
- Known risk, not verified: a harness started in a subdirectory may not see the seh skills of the project root; include it in the live check with Claude Code and omp.

## UX/UI decisions

- Place: an action row in the task's document header, under the title and above the view switch: the split buttons, then "Insert prompt" (session view only), then "Sessions: N". It wraps when narrow. Task rows and row menus get no actions. Why: one place in all three views; 099 has no row menu in project and workspace views, and Enter on a row keeps inserting the prompt.
- Split button: main button with the action label ("Run it", "Do it", "Check it") and an attached chevron button named "More <action> options". Its menu is the existing app menu (`src/renderer/ui/Menu.tsx`): "<action> with critical questions", separator, "<action> autonomously" (danger). "Run it" (or the only action) is primary. New shared component built from the existing button and menu; no submenu, no remembered choice.
- Disabled: main button and chevron are disabled together. Every disabled button in the action row, "Insert prompt" included, stays focusable (`aria-disabled`), does nothing when pressed and has its reason as its description. Reasons are visible lines under the action row, one line per distinct reason: "<buttons>: <reason>", the buttons comma-separated in row order; when the reason covers every button shown, the line is the reason alone. Texts: "Needs <basename> to be done" (several entries comma-separated), "Needs design first", "No prompt file", "Session has ended". One reason per action, in this order: ended session, depends, design, prompt; lines follow the same order. Example, a todo task without a prompt file in a session: "Do it, Insert prompt: No prompt file".
- No actions: in place of the split buttons, one of "No actions: harness.config.json can't be read", "No actions: no spec file", "No actions: spec unreadable", "No actions: unknown status "<status>"" or "No actions: no status", the first that applies in this order. A status kept in Jira / Azure DevOps is not "no status": the task shows "Run it". Done and archived tasks show no split buttons and no text about actions, "Session has ended" included. "Sessions: N" stays in each case.
- "Insert prompt" (099) is shown in session view for every task, done, archived and "No actions" ones included, next to whatever this task adds. It is disabled only as in 099; its reason is a line under the action row instead of next to the button.
- Open session: the command goes into the harness input, the harness is shown and focused as "Insert prompt" (099) does, and "Command inserted. Press Enter to run it." is announced.
- Harness without bracketed paste: nothing is inserted and a sticky toast says "The command was not inserted, the harness does not accept pasted text yet: <command>". In a toast, <command> is the whole command, the `Mode:` line included after a comma.
- New session: the app goes to the new session at once, with no New session dialog; it takes the normal New session start behaviour (limits, consent prompts, start errors). The command is inserted when the harness is ready, with the same announcement. If the user has moved to another view by then, the command is still inserted and focus is not taken. Not ready: a sticky toast "The harness did not become ready. Not inserted: <command>". While one start from this task is pending, its action buttons are disabled in every view, with the line "Starting a session…" (an action already disabled keeps its own reason).
- Workspace choice (project view, several workspaces): after the main button or menu item, a menu anchored to the split button, headed "New session in", lists workspace names; choosing one starts it in the chosen mode; Escape cancels and returns focus to the button that opened the flow: the main button, or the chevron when the mode was chosen in its menu. No workspaces: buttons disabled with "No workspace belongs to this seh project".
- Sessions: a text button "Sessions: N". With one session it goes there, and if that session is already on screen it shows and focuses its harness; with several it opens a menu of session names, each with its workspace name as the second line; the second line of the session on screen reads "<workspace> · current". The task row shows the same "Sessions: N" as a non-interactive chip. Both are absent at zero and update live.
- Accessibility and text: everything is reachable by Tab with visible focus; the chevron opens with Enter, Space or Down and Escape returns to it; "autonomously" is told apart by its words, not only by color; all text goes through `STRINGS`.
