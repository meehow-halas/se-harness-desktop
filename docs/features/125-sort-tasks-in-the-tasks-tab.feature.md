---
id: 125-sort-tasks-in-the-tasks-tab
title: Sort tasks in the Tasks tab
status: todo
type: feature
depends: []
relates: [099-feature-tasks-tab-for-seh-projects, 102-feature-search-seh-tasks-in-the-command-palette, 115-feature-show-parked-backlog-items-in-the-tasks-tab]
tracker:
ui: true
---

# Sort tasks in the Tasks tab

## Abstract

The Tasks tab lists the tasks of each group by number, newest first. A user who looks for what was finished or changed last has to open tasks one by one. This task lets the user sort the tasks inside every group by finish date, creation date, last change or name, in either direction. The choice is remembered.

## Requirements

- The Tasks tab has a control with four sort criteria: Finished, Created, Modified, Name. The direction can be reversed.
- Sorting works inside each group (the status groups, unmatched, Archived, Backlog). The groups, their order and their counts do not change. When the config is unreadable and the list has no groups, the whole flat list is sorted.
- Without a saved choice the list is sorted by Finished, descending.
- Picking another criterion starts in its own direction: descending for the three dates, ascending for Name.
- Dates are days, without a time, and come from the rows of the task's log file, active or archived; for a task whose files come from its worktree, from the log there:
  - Created: the first dated row.
  - Modified: the last dated row.
  - Finished: only for a task that is `done` or archived. The last row in which the reviewer reports `review: accepted`; without one, the last dated row.
- Name is the name the row shows: the title, else the key. The comparison ignores case and orders numbers by value.
- A task without the date of the chosen criterion comes after those with one, in both directions. This includes a task without a log file, with an unreadable log or a log without dates, and one whose log is only in the tracker.
- Equal tasks, and tasks without a date, are ordered by number, newest first, in both directions. A group in which no task has a finish date therefore keeps today's order under Finished.
- Backlog items: Created sorts by the item's `date`, items without a valid one last in both directions; Name sorts by title. Under Finished and Modified, Backlog keeps its present order in both directions.
- One choice (criterion and direction) applies to the Tasks tab of every project, workspace and session, and to every project of a seh directory. It is kept after a restart. A saved value that is not valid counts as no choice. If it cannot be saved, it holds until the app is closed.
- Changing the sort keeps the selected task, its open document, the search and the open and closed groups. Search results are sorted the same way.
- When a log changes on disk while the tab is open, the order follows.
- The order of tasks in the command palette does not change.
- The user guide describes the criteria, where the dates come from, the default and where tasks without a date go.

## Acceptance criteria

1. With no saved choice, Done and Archived show the task with the latest finish date first, and the group order and counts are as before.
2. Each of the four criteria orders the tasks inside every group in both directions, and no task moves to another group.
3. Picking a date criterion starts with the newest first; picking Name starts with A.
4. For a log with several rows, Created is the date of the first dated row and Modified that of the last. Finished is the date of the last `review: accepted` row even when later rows exist, and the last dated row when there is no such row.
5. A task that is neither done nor archived has no finish date, even when its log has a `review: accepted` row.
6. Tasks without the chosen date come last in both directions; they and tasks with the same date are ordered by number, newest first.
7. Name sorts by title, by key for a task without one, ignoring case, with 2 before 10.
8. Backlog follows Created and Name, and keeps its present order under Finished and Modified.
9. A choice made in one project's Tasks tab applies in another project, workspace and session and after a restart. An invalid saved value gives Finished, descending.
10. Changing the sort keeps the selection, the open document, the search and the open and closed groups; search results follow the sort.
11. A new row added to a task's log on disk moves the task without a manual refresh when its date changes the order.
12. A task with a missing or unreadable log, or a log only in the tracker, is still listed, and sorting starts no tracker read.
13. The task order in the command palette is the same under every sort.
14. `docs/guide/se-harness.md` describes the sorting, including its effect on Backlog.
15. UX: the toolbar has a sort button after Refresh whose accessible name and tooltip give the current criterion and direction.
16. UX: its menu shows the four criteria and the two direction labels for the current criterion, with exactly one checked item in each group, exposed as `menuitemradio` with `aria-checked`.
17. UX: the menu works with the keyboard alone; after a choice or Esc, focus is on the sort button.
18. UX: a choice is announced in a polite status; a reorder from a log change is not announced.
19. UX: after a choice, a selected task in an open group is visible in the list.
20. UX: when a log change moves the focused row, focus stays on that task and never falls to the document body.
21. UX: after a restart the rows first appear already in the saved order.

## Gates

- G1 command: the order for every criterion and direction (with missing and equal dates), the dates read from real log files, and the saved choice restored after a new start are proved by tests that fail when that behaviour breaks.

## Architectural decisions

- Dates come from the task log, not from file times or git. The log travels with the repository, so every machine shows the same dates; file times change on checkout and on archiving. The price is day precision, and a change without a log row does not count.
- Finished falls back to the last row because many older logs in use do not have the exact text `review: accepted`.
- The main process reads the dates and gives them with the task; the order is made in the renderer, so changing the sort reads no files again.
- The order of the tasks in the snapshot stays by number: the palette and other users of the snapshot rely on it, and it is the tie-break.
- One app-wide value in the existing `ui_state` store. No database migration.
- Tracker logs give no dates: their entries carry none in the text. Reading comment dates from the tracker is out of scope.

## UX/UI decisions

- Control: an icon-only button (sort icon, added to `ui/Icon`) in the search toolbar, right after Refresh and before "Tracker reading". Same look as Refresh. Always present and enabled, also with an empty, flat or loading list.
- Its accessible name and tooltip state the current choice: "Sort: Finished, newest first".
- It opens the shared `Menu` with two radio groups split by a separator. First: Finished, Created, Modified, Name. Second: the direction, "Newest first" / "Oldest first" for dates, "A to Z" / "Z to A" for Name. The checked item of each group has a check mark and is exposed as `menuitemradio` with `aria-checked`. `Menu` has no checked state today and gets one.
- A choice applies at once and closes the menu; focus returns to the button. Esc closes without a change. A polite status says "Sorted by <criterion>, <direction>".
- After a choice, a selected row in an open group is scrolled into view. Groups, search and the open document stay.
- A reorder caused by a log change is silent: no announcement, no scroll jump, and focus stays on the same task.
- The saved choice is applied before the rows first appear, so the list does not reorder after it is shown.
- A failed save shows nothing and the choice holds until the app is closed, as the requirements say. This differs from the settings convention (revert and tell).
- Rows show no date and no "no date" mark: the requirements ask for none, and the row and its tooltip stay as they are.
- UI text goes into `STRINGS`.
