---
id: 112-feature-offer-run-it-and-do-it-for-a-task-with-an-open-change
title: Offer Run it and Do it for a task with an open change
status: todo
type: feature
depends: []
relates: [107-feature-task-actions-without-seh-skills, 100-feature-run-seh-skills-from-the-tasks-tab, 101-feature-tracker-only-task-content-in-the-tasks-tab]
tracker:
ui: true
---

# Offer Run it and Do it for a task with an open change

## Abstract

Since seh 4.0.0 the user can change the spec of a task that is already built. The task keeps its status `implemented` or `in review`, and the next step is to build the change. The Tasks tab offers only Check it there, which would review work that is not done yet. This task offers the actions seh expects.

## Requirements

- A task with status `implemented` or `in review` and an open change offers **Run it** and **Do it** instead of **Check it**, with the same modes and the same reasons for being disabled as in `todo`.
- Without an open change such a task offers **Check it**, as today.
- A change is open when the newest log entry that records one (`spec change:` by the Architect or `ux change:` by the Designer) is later than the newest `implemented` entry of the Implementer and than the newest review report of the Reviewer. The rules are those of the installed `.seh/scripts/task-state.cjs`.
- The log is read from where it is kept: the tracker's log, once read, when the project keeps logs there; otherwise the task's log file, from its worktree or the archive when the task's files are there. When the log is missing, unreadable or not read yet, the task offers Check it.
- "Later" is the order of entries in the log, not their dates.
- Without seh (task 107) the same rule gives the same buttons, with plain prompts.
- The offered actions follow a change of the log without a refresh.
- `docs/guide/se-harness.md` describes this in the table of task actions.

### Out of scope

- Showing the text of the change, a new chip or a new group. Starting a tracker read for this purpose alone.

## Acceptance criteria

1. With an open `spec change:` row, tasks in `implemented` and in `in review` offer Run it and Do it, and not Check it. The same with a `ux change:` row of the Designer.
2. After a later `implemented` entry, and after a later review report (accepted or rejected), the task offers Check it. A newer change after them opens it again.
3. A `spec change:` text written by another role, or quoted inside another note, opens nothing. An item after `<br>` in a consolidated row counts.
4. For the same set of logs, in the file form and in the tracker form, the app and the installed `task-state.cjs` agree on whether a change is open. The set has entries of all three kinds in each order, entries on the same date, and a review row without a `review:` verdict, which closes nothing. The test uses the installed module's own functions.
5. Status strings that differ from the defaults work.
6. A log kept in the tracker counts once read, and gives Check it before.
7. An unmet dependency, a missing design section and a missing prompt disable the actions with the same reasons as in `todo`.
8. Adding the change row to the log file of an open task changes its actions without a refresh.
9. Tasks in `todo`, `in progress` and `done` offer what they offered before.
10. UX: a task in `implemented` or `in review` with an open change shows **Run it** (primary) then **Do it**, with the same "with critical questions" and "autonomously" items as in `todo`.
11. UX: such a task shows the line "Changed after it was built. Build the change before you check the task." under the action row, also when the actions are disabled, and **Run it** and **Do it** are described by it.
12. UX: a task without an open change, or in `todo`, `in progress` or `done`, does not show that line.
13. UX: when an action button that has focus, or whose menu is open, goes away, the menu closes and focus is on the main button of the first action now shown; with no action left, it is on the selected document tab (the back button while the tracker item is shown). A button that stays keeps its focus and menu, and focus elsewhere does not move.

## Architectural decisions

- The main process decides and gives the window one fact per task, because it already reads the files and the tracker content.
- The app has its own reading of the log and does not run seh's script: it runs no project script without consent. The contract test guards against drift.
- Logs are read only for tasks in the two statuses, so listing many finished tasks costs nothing more.
- Independent of the seh directory tasks (task 108 to task 111) and of task 107; the rule applies to every layout.
- No new dependency. In one case the offered action is replaced; no config or contract changes.

## UX/UI decisions

- Actions: **Run it** then **Do it**, with **Run it** primary, exactly as in `todo`: same split buttons, menu items, disabled look and reason lines. No new confirmation.
- Explanation: while a task offers these actions because of an open change, one line under the action row, above any disabled reasons, reads "Changed after it was built. Build the change before you check the task." It uses the style of the reason lines, comes from `STRINGS.tasks`, and describes the **Run it** and **Do it** buttons for assistive technology, together with a disabled reason when there is one. Why: the status says built while the buttons offer building.
- No icon, colour, chip, toast or live announcement. The list and the command palette do not change.
- Live change of the actions: when focus is on an action button, or in a menu opened from one, and that button goes away, the menu closes and focus moves to the main button (not the chevron) of the first action now shown. When no action is left, focus moves to the selected document tab, or to the back button while the tracker item is shown. Focus elsewhere does not move.
