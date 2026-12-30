---
id: 127-plan-unready-tasks-and-drag-tasks-into-the-session
title: Plan unready tasks and drag tasks into the session
status: done
type: feature
depends: []
relates: [100-feature-run-seh-skills-from-the-tasks-tab, 101-feature-tracker-only-task-content-in-the-tasks-tab, 105-feature-insert-file-paths-into-the-harness-as-at-references, 107-feature-offer-run-it-and-do-it-for-a-task-with-an-open-change, 109-feature-task-actions-without-seh-skills, 112-feature-run-tasks-from-a-seh-directory-with-several-projects, 115-feature-show-parked-backlog-items-in-the-tasks-tab, 116-feature-plan-a-parked-backlog-item-from-the-tasks-tab]
tracker:
ui: true
---

# Plan unready tasks and drag tasks into the session

## Abstract

The Tasks tab offers Run it for tasks that have no plan yet, and tasks cannot be dragged into the session. This task offers Plan it for unready tasks, marks them in the list, and lets tasks and backlog items be dragged onto the harness as file references. It is for engineers who run seh tasks from the app.

## Requirements

### Readiness

- With seh, a task is unready when it is active and has no spec, or when it is in the first status step (`todo`) and has no prompt.
- Without seh, a task is unready only when it is active and has no spec. A missing prompt file changes nothing there.
- A part kept in the tracker is missing only when it was read and is empty. While it is unread, the task keeps the actions it has today.
- With an unreadable config or spec, or a status that seh does not map, a task behaves as today. Without seh, so does a task whose spec or status is kept in a tracker.

### Actions

- An unready task offers **Plan it**, with the three modes and the same look and behaviour as on a backlog item. **Run it**, **Do it** and **Insert prompt** are not rendered for it, in the action row or in the row menu.
- With seh, **Plan it** inserts `/<prefix>planit <key>` (`<project>/<key>` in a seh directory), plus the `Mode:` line in the critical and autonomous modes.
- Without seh it inserts a plain English prompt: write the missing spec at the task's path, with the content and first status that the plain prompt of 116 asks for, follow the task's prompt file if there is one, implement nothing, do not commit or push. The approval and question sentences follow the mode as in 116.
- Nothing is sent. In a session view the text goes to the open session, elsewhere to a new session, by the rules of the task actions.
- **Plan it** is disabled with a reason, and **Run in new session** is offered, by the rules of a backlog item. Unmet `depends` do not disable it.
- A session started from it, or in which its text was submitted, is linked to the task and named `Plan <task>` by the existing naming rules.
- When the missing parts appear, the row and the actions change to those of a ready task without a manual refresh.

### Dragging (session view only)

- Task and backlog rows can be dragged onto the harness. The drop inserts a file reference as a drag from Files does, the plain-path key included, and never sends it.
- The dragged file is:
  - an unready task: its spec,
  - a task that offers **Run it** or **Do it**: its prompt,
  - any other task: its spec,
  - a backlog item: its own file.
- When the chosen file of a task is missing, the other of spec and prompt is used.
- A task whose prompt would be dragged but is kept only in the tracker inserts the line of **Insert prompt**, where that is allowed. Where it is not allowed, the spec file is used. A row with nothing to insert is not draggable.
- The row menu of tasks and backlog items has "Insert path into session", which inserts what a drag does.

### List and documentation

- Every task that offers **Plan it** has a text mark in its row that screen readers read. Backlog items do not get it.
- `docs/guide/se-harness.md` describes unready tasks, **Plan it** on tasks, the mark and dragging.

### Out of scope

- Changes to seh or its skills. Dragging several rows. Reordering tasks or changing a status by dragging. Dragging in workspace and project views.

## Acceptance criteria

1. With seh, a todo task without a spec or without a prompt shows **Plan it** with three modes, and no **Run it**, **Do it** or **Insert prompt** in the action row or the row menu.
2. An active task with a prompt file and no spec file shows **Plan it** and the mark.
3. A todo task with a spec and a prompt keeps **Run it**, **Do it** and **Insert prompt**, and has no mark.
4. Without seh, a todo task with a spec and no prompt keeps **Run it** and **Do it** and has no mark; one without a spec shows **Plan it** and the mark.
5. Each mode inserts the command of the requirements, project-qualified in a seh directory. Without seh the prompt holds no seh command, names the spec's path, and says not to implement or commit. Nothing is sent.
6. A todo task whose tracker-kept prompt is unread keeps its actions; once it is read as empty the task shows **Plan it**.
7. Unmet `depends` leave **Plan it** enabled. An ended session, no workspace, a directory problem and a session started elsewhere each disable it with the reason; in the last case **Run in new session** starts it.
8. A session started from **Plan it**, or in which its text was submitted, is counted in the task's sessions and named `Plan …`, with seh and without it.
9. Dropping an unready task inserts its spec reference. Todo with both files, in progress with a prompt, and implemented with an open change insert the prompt. Implemented, in review, done and archived insert the spec. A backlog item inserts its own file. Each is an `@` reference in Claude Code and omp and a plain path in other harnesses, and is not sent.
10. With the chosen file missing, the other one is inserted. A ready task with a tracker-only prompt inserts the **Insert prompt** line. A row with nothing to insert is not draggable.
11. A task whose files come from a worktree inserts the path of the file there.
12. "Insert path into session" in the row menu inserts the same text as the drag, also for a backlog item, and is reachable with Shift+F10.
13. When a prompt file appears for an unready todo task that has a spec, the mark goes away and **Run it** and **Do it** appear without a manual refresh.
14. The action row of tasks past `todo` that have a spec, and drags from Files, Artifacts and the OS, are unchanged.
15. The guide describes the items named in the requirements.
16. UX: an unready task shows **Plan it** as the primary split button, without "No actions: no spec file", a dependency line, a shared-checkout warning, the "No git repository" line or the "Changed after it was built" sentence.
17. UX: the mark reads `no plan`, is the first chip of the row and is part of the row's accessible name.
18. UX: Enter on an unready task selects it, inserts nothing and shows no toast.
19. UX: in a session view Shift+F10 on a ready task lists **Insert prompt** and **Insert path into session**; on an unready task and a backlog item only the latter. **Insert path into session** has the key P and shows under its label the file name, or the task key for the tracker line. With nothing to insert it stays focusable and says why: the reason of a prompt that cannot be read from this session, else "No file to insert".
20. UX: after "Insert path into session" focus is in the harness, the harness is visible in Replace and the insert is announced: "Path inserted into session" for a file, "Prompt reference inserted into session" for the tracker line.
21. UX: the drag image names the file that will be inserted, or the task key for the tracker line; dragging does not change the selected row.
22. UX: when **Plan it** gives way to **Run it**, or **Run it**, **Do it** or **Insert prompt** give way to **Plan it**, while focused or with its menu open, focus moves to the first action shown, never to the document body.
23. UX: a task whose tracker-kept prompt cannot be read from this session drags and inserts its spec file; with no spec file its row is not draggable.

## Gates

- G1 command: renderer and main tests prove the actions and the mark for each readiness state, the inserted **Plan it** text per mode, the dropped reference per status, and the link and name of the session.

## Architectural decisions

- One readiness rule feeds the actions, the mark, the menu and the drag, so they cannot disagree.
- **Plan it** on a task names the key, not a path: seh finds the task and updates it, while a backlog item becomes a new task.
- Without seh the prompt file stays optional, as in 109. Otherwise every task of a project that uses no prompt files would lose **Run it** and **Do it**.
- Built and finished tasks insert the spec, because it is what they are reviewed against and the useful context later.
- The drop follows the path of a drag from Files, so the reference format and quoting have one source.
- The menu entry gives keyboard users what the drag does. Backlog rows get a menu for it, which replaces the "no menu" decision of 115.
- Behaviour change: unready tasks lose **Run it**, including a task without a spec, which had it in 101 and 109. No stored data or config key is removed or changed.

## UX/UI decisions

- **Action row.** On an unready task **Plan it** is the primary split button where **Run it** was, with the modes and "More Plan it options" as on a backlog item. It replaces the "No actions: no spec file" line. **Sessions: N**, the tracker button and **Remove from list** stay where they apply. A disabled reason stands under the row and is tied to the button; **Run in new session** follows it.
- **Lines not shown for Plan it.** No dependency lines, no shared-checkout warning, no "No git repository" line and no "Changed after it was built…" sentence: they speak about building or checking, and Plan it on a backlog item shows none of them. **Changes to build** and **Show log** stay when a change is open.
- **Mark.** A neutral text chip `no plan`, the first chip of the row, part of the row's accessible name. No new colour or icon.
- **Keyboard on a row.** Enter on an unready task only selects it, as on a backlog item: nothing is inserted and no "No prompt file" toast appears.
- **Row menu** (session view; right-click, Shift+F10, ContextMenu key; Esc returns focus to the row). Ready task: **Insert prompt** (I), **Insert path into session** (P). Unready task and backlog item: **Insert path into session** only. The menu has no **Plan it**. **Insert path into session** has the key P in every Tasks row, also where it is the only item (I is taken by **Insert prompt**; Files uses I). Its second line is the name of the file to be inserted, or the task key for the tracker line; inserting the same prompt as **Insert prompt** on a ready task is intended. With nothing to insert the item is disabled but stays focusable (`softDisabled`), activating it does nothing, and its hint is the reason of a prompt that cannot be read from this session, else "No file to insert".
- **Menu insert.** Behaves as **Insert path into session** of Files: focus goes to the harness, in Replace the harness is shown, and the insert is announced: "Path inserted into session" for a file, "Prompt reference inserted into session" for the tracker line.
- **Drag.** Task and backlog rows only, not group rows or "Open <KEY>". The drag image is the Files one, with the name of the file to be inserted, so spec and prompt can be told apart; for the tracker line it is the task key. Dragging changes neither selection nor list. The harness shows its existing drop outline, also for the tracker line.
- **Live change.** When a task becomes ready or unready, the row and actions update in place with no toast. Focus that was on an action that goes away (**Plan it**, or **Run it**, **Do it**, **Insert prompt**) or on its open menu moves to the first action now shown; focus on a row stays.
- **Prompt that cannot be read here.** A tracker-kept prompt that this session's repository cannot read counts as missing for the drag and the menu: the spec file is used. With no spec file the row is not draggable.
- **Unread tracker part.** No mark, skeleton or placeholder; the task looks as today until the part is read.
