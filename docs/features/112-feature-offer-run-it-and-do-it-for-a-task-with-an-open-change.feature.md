---
id: 112-feature-offer-run-it-and-do-it-for-a-task-with-an-open-change
title: Offer Run it and Do it for a task with an open change
status: todo
type: feature
depends: []
relates: [107-feature-task-actions-without-seh-skills, 113-feature-extract-task-running-and-session-takeover-from-projectsview, 100-feature-run-seh-skills-from-the-tasks-tab, 101-feature-tracker-only-task-content-in-the-tasks-tab]
tracker:
ui: true
---

# Offer Run it and Do it for a task with an open change

## Abstract

Since seh 3.7.0 the user can change the spec of a task that is already built. The task keeps its status `implemented` or `in review`, and the next step is to build the change. The Tasks tab offers only Check it there, which would review work that is not done yet. This task offers the actions seh expects, marks such tasks in the list and the palette, and shows what was changed. It is for engineers who run seh tasks from the app.

## Requirements

- A task with status `implemented` or `in review` and an open change offers **Run it** and **Do it** instead of **Check it**, with the same modes and the same reasons for being disabled as in `todo`.
- Without an open change such a task offers **Check it**, as today.
- A change is open when the newest log entry that records one (`spec change:` by the Architect or `ux change:` by the Designer) is later than the newest `implemented` entry of the Implementer and than the newest review report of the Reviewer. The rules are those of the installed `.seh/scripts/task-state.cjs`.
- The log is read from where it is kept: the tracker's log, once read, when the project keeps logs there; otherwise the task's log file, from its worktree or the archive when the task's files are there. When the log is missing, unreadable or not read, the task offers Check it.
- When the log exists and could not be read, or is kept in the tracker and the app holds no content of it (no consent, a failed read, or a project whose tracker the app does not read), the task says beside Check it that the log was not read, so a change may be open. A missing log file is not reported. While a read is running nothing is said yet. Tracker content read before still counts as read after a failed re-read, but not after the user stopped reading from the tracker: from then on the log counts as not read for the actions, the mark and the shown changes, until it is read again.
- "Later" is the order of entries in the log, not their dates.
- The offered actions, the mark and the shown text follow a change of the log without a refresh.

### Showing the change

- A task with an open change carries a "changed" mark in the list and in the command palette. The mark has a text, not only a colour or an icon, and is part of the row's accessible name.
- The selected task shows the text of its open changes: every `spec change:` and `ux change:` item recorded after the newest close-out or review report, in the order of the log, without the prefix. One change is that item and the items after it in the same log entry (further lines, or parts after `<br>`), up to the next item with a prefix of its own or the end of the entry. From there one control opens the task's log document.
- The mark and the text exist only while the task offers Run it and Do it because of the change.

### Version of seh

- The app declares one seh version whose rules it mirrors, now 4.0.0. It compares it with `.seh/VERSION` of the project. The other tasks that mirror seh's rules (108 to 111, 114) use the same declaration and the rules here.
- The same major version, or none because there is no `.seh/`: the rules apply and nothing is said.
- A newer major version, or a `.seh/VERSION` that is missing or unreadable: the rules apply, nothing is disabled, and the Tasks tab says in one quiet line that this seh is newer than the app knows, or that its version is unknown, so what is shown may differ from what seh does. seh checks its own rules when a command runs.
- An older major version: the rules apply and nothing is said. The log rule is the same since 3.7.0, and logs of earlier versions hold no change rows.

### Documentation

- `docs/guide/se-harness.md` describes this in the table of task actions, with the mark, the shown text and what happens with another seh version.

### Out of scope

- A new group in the list. Starting a tracker read for this purpose alone. Marking changes of tasks in other statuses. Checking online whether a newer seh exists.

## Acceptance criteria

1. With an open `spec change:` row, tasks in `implemented` and in `in review` offer Run it and Do it, and not Check it. The same with a `ux change:` row of the Designer.
2. After a later `implemented` entry, and after a later review report (accepted or rejected), the task offers Check it. A newer change after them opens it again.
3. A `spec change:` text written by another role, or quoted inside another note, opens nothing. An item after `<br>` in a consolidated row counts.
4. For the same set of logs, in the file form and in the tracker form, the app and the installed `task-state.cjs` agree on whether a change is open. The set has entries of all three kinds in each order, entries on the same date, and a review row without a `review:` verdict, which closes nothing. The test uses the installed module's own functions.
5. Status strings that differ from the defaults work.
6. A log kept in the tracker counts once read. Before that the task offers Check it; without consent, and after a failed read, it also says that the log was not read. After a failed re-read the content read before still decides, and nothing is said about the log. After the user stops reading from the tracker, a task that had an open change from its tracker log offers Check it, has no mark and no shown change, and says that the log was not read, without a refresh; after reading is allowed and done again, the change is back. A log kept in a file is not affected. The same for a log file that exists and cannot be read. A task without a log file says nothing.
7. An unmet dependency, a missing design section and a missing prompt disable the actions with the same reasons as in `todo`.
8. Adding the change row to the log file of an open task changes its actions without a refresh.
9. Tasks in `todo`, `in progress` and `done` offer what they offered before and carry no mark, whatever their log holds.
10. A task with an open change is marked in the list and in the palette; a later `implemented` entry or review report in its log file removes both marks without a refresh.
11. With a change, a review report and then two newer changes in the log, one of them after `<br>`, the selected task shows the texts of the two newer ones only, in log order. The control beside them opens the log document, for a log file and for a log read from the tracker.
12. With `.seh/VERSION` of the declared major version nothing is said. With a newer major one, and with a missing or unreadable file in an existing `.seh/`, the line is shown and the actions stay the same and enabled. With `3.7.0` a task with a change row offers Run it and Do it, and no line is shown. Without `.seh/` the rule applies and no line is shown.
13. A test fails when the major version of the installed `.seh/VERSION` is not the declared one, so an update of seh makes the mirrored rules be checked.
14. UX: a task in `implemented` or `in review` with an open change shows **Run it** (primary) then **Do it**, with the same "with critical questions" and "autonomously" items as in `todo`.
15. UX: such a task shows the line "Changed after it was built. Build the change before you check the task." under the action row, also when the actions are disabled, and **Run it** and **Do it** are described by it, and by the disabled reason when there is one.
16. UX: a task without an open change, or in `todo`, `in progress` or `done`, does not show that line.
17. UX: when an action button that has focus or an open menu, or the change list or **Show log** with focus, goes away, any menu closes and focus is on the main button of the first action now shown; with no action left, it is on the selected document tab (the back button while the tracker item is shown). A control that stays keeps its focus and menu, and focus elsewhere does not move. After **Stop reading** in this view, which removes the change list and **Show log** of a change read from the tracker, focus is on Refresh.
18. UX: a task with an open change shows the chip "changed" as the first chip of its list row, and after the status chip in the palette, untruncated; both rows' accessible names and the palette tooltip contain "changed".
19. UX: the selected task shows the list "Changes to build" under the action row lines, one item per open change, in log order, without prefixes; a change written over two lines and one continued after `<br>` show both parts, and a following `D<n>:` line is not part of it.
20. UX: **Show log** selects the Log tab, also from the tracker item view, keeps focus and announces "Log shown", again on a second press.
21. UX: when the app holds no log content because it was not read, the matching line is shown and describes **Check it**; none while a read runs, with no log file, or after a failed re-read that keeps earlier content. After **Stop reading**, earlier tracker log content counts as not read: the line is shown, without a mark or a change list.
22. UX: the seh version line shows the newer or the unknown text (an empty or garbled `.seh/VERSION` is unknown), under the search toolbar, below the information line of task 107 when there is one, and above the banners, folder errors and "No tasks match", also with an unreadable config; in the empty state under "No tasks yet. ..." and above Refresh; not while loading or when the folder cannot be read.
23. UX: the change list is at most 8 caption lines high; in a short pane it shrinks first, to no less than 3 lines, while the document keeps at least 160 px; below that the task view scrolls and nothing is cut off.
24. UX: the change list is named "Changes to build"; it is a tab stop only when it overflows, and then arrow keys scroll it.
25. UX: under the action row the change or log-not-read line comes first, then the disabled reasons, the dependency line and "Changes to build"; with five dependencies "Needs … to be done" and "Couldn't check …" each show three names and "and 2 more", in an ordinary project too.

## Architectural decisions

- The main process decides and gives the window one fact per task, the texts of its open changes (none: no open change), because it already reads the files and the tracker content. The mark, the actions and the shown text all come from it and cannot disagree.
- The app has its own reading of the log and does not run seh's script: it runs no project script without consent. The contract test guards against drift.
- Logs are read only for tasks in the two statuses, so listing many finished tasks costs nothing more.
- Stopping is the user's decision that tracker content no longer counts, a failed re-read is not. So only stopping turns a read log into an unread one.
- A log that was not read is a second fact, apart from "no open change", so the app never presents an unknown as a known.
- An unknown seh version does not disable anything: the app only mirrors gates that seh enforces itself, and blocking would lock the user out after every seh update. Only the major version counts, because the contract tests cover smaller ones.
- This is the first task of the group. 107 closes a change by the same rule and changes the same files, so it comes later. 113 may be built in parallel with this task as long as this one leaves `src/renderer/projects/ProjectsView.tsx` alone; if that proves impossible, this one is finished first. The rule applies to every layout.
- No new dependency. No config key and no stored data is changed.
- **Incompatible change.** A task in `implemented` or `in review` with an open change no longer offers **Check it**; it offers **Run it** and **Do it**. Every other task keeps its actions.

## UX/UI decisions

- Actions: **Run it** then **Do it**, with **Run it** primary, exactly as in `todo`: same split buttons, menu items, disabled look and reason lines. No new confirmation.
- Explanation: while a task offers these actions because of an open change, one line under the action row, above any disabled reasons, reads "Changed after it was built. Build the change before you check the task." It uses the style of the reason lines, comes from `STRINGS.tasks`, and describes the **Run it** and **Do it** buttons for assistive technology, together with a disabled reason when there is one. Why: the status says built while the buttons offer building. With a disabled reason, `aria-describedby` of both buttons names both lines. Order under the action row: this line or the log-not-read line; the disabled reasons; the lines that later tasks add (Run in new session, shared-checkout warning, dependency lines); Changes to build and Show log. `aria-describedby` follows the visual order. These lines neither scroll nor shrink; the sentences "Needs … to be done" and "Couldn't check …" each name at most 3 dependencies, then "and <n> more", in every project, ordinary ones too.
- **Mark:** a task with an open change carries a neutral text chip "changed", with no colour or icon of its own. In the list it is the first chip after the title. In the palette it follows the status chip, never truncates, and is in the row's accessible name and tooltip. It appears and goes without a toast or announcement.
- **Change text:** under the action row, after the explanation and reason lines, a list headed "Changes to build" shows one item per open change, in log order, as plain text. One change is its `spec change:` or `ux change:` item, without the prefix, plus the items that follow it in the same log entry (further lines of a tracker entry, parts after `<br>`), each on its own line, up to the next item with a prefix (the set `.seh/scripts/task-state.cjs` uses to end `phases:`) or the end of the entry. The whole list is at most 8 caption lines high and scrolls beyond that. In a short pane it gives way first, down to 3 lines, so the document keeps at least 160 px; shorter still, the task view scrolls as a whole and nothing is cut off. The explanation, the reason lines and **Show log** do not shrink. The list is named "Changes to build" by its heading. It is a tab stop only while it overflows (a focused list stays one until focus leaves), and arrow keys scroll it. Under it a link button **Show log** selects the Log tab, closing the tracker item view if shown. Focus stays on it and "Log shown" is announced on every press.
- **Log not read:** in the place of the explanation line, a muted line that describes **Check it**: "The log was not read from <tracker>, so a change may be open." or "The log file could not be read, so a change may be open." No button, banner or live announcement. Why: Retry and consent are already where the read fails. Tracker content read before counts as read, also after a failed re-read: it decides the actions, the mark and the list, and this line does not show; the existing failure banner reports the failure. The line shows only while the app holds no log content. Exception: after **Stop reading**, tracker log content read before counts as not read, so the task offers **Check it** with this line, without the mark and the list, until reading is allowed and done again. A log kept in a file is not affected.
- **Seh version:** a static muted caption under the search toolbar, below the information line of task 107 when there is one, above the consent, tracker failure and config error banners, folder errors and "No tasks match"; in the empty state under "No tasks yet. ..." and above Refresh. Texts: "seh <version> is newer than this app knows. What you see may differ from what seh does." or "The seh version is unknown. What you see may differ from what seh does." A `.seh/VERSION` that reads but holds no version (empty, other text) is unknown. It also shows while the config is unreadable. No dismiss, not an alert, not shown while loading or when the folder cannot be read.
- Live change of the actions: when focus is on an action button, a menu opened from one, the change list or **Show log**, and it goes away, the menu closes and focus moves to the main button (not the chevron) of the first action now shown. When no action is left, focus moves to the selected document tab, or to the back button while the tracker item is shown. Focus elsewhere does not move. **Stop reading** in this view is the exception: the change list and **Show log** go with the other controls, and focus goes to Refresh, as today and as in 111, not to an action button.
- Builds on: split buttons and reason lines `src/renderer/tasks/TaskActions.tsx:56-121`; list banners `src/renderer/tasks/TasksPanel.tsx:817-872`; held tracker content `src/renderer/tasks/TrackerParts.tsx:65-81`; task view layout `src/renderer/styles/sessions.css:2196-2223`.
