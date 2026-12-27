---
id: 115-feature-show-parked-backlog-items-in-the-tasks-tab
title: Show parked backlog items in the Tasks tab
status: todo
type: feature
depends: [109-feature-task-actions-without-seh-skills, 111-feature-tasks-tab-for-the-projects-of-a-seh-directory]
relates: [099-feature-tasks-tab-for-seh-projects, 110-feature-show-tasks-of-a-seh-directory-with-several-projects, 113-feature-changes-files-and-worktrees-for-the-chosen-seh-project, 116-feature-plan-a-parked-backlog-item-from-the-tasks-tab]
tracker:
ui: true
---

# Show parked backlog items in the Tasks tab

## Abstract

Ideas parked with the user's `_parkit` skill are Markdown files in `docs/backlog/`, and the app does not show them. This task lists them in a Backlog group at the top of the Tasks tree, where they can be searched, read and commented. It also capitalises the group names of the tree. Planning an item is task 116. It is for engineers who park work and come back to it later.

Terms (seh directory, seh project, task directory, seh is present) are those of task 110. An item is a parked file; it is not a task and has nothing to do with a tracker's backlog.

## Requirements

### Where items come from

- An item is a `.md` file directly in a `docs/backlog/` folder, except `README.md`. Subfolders and `docs/archive/backlog/` are not listed.
- In an ordinary project the folder is that of the project root the tab already uses.
- In a seh directory the items of the chosen project come from its repository and its task directory. The items of the seh directory's own `docs/backlog/` are listed with every project and marked **shared**, because the file does not say which project it is for. The same folder reached in two ways is read once.
- The title is the frontmatter `title`, else the file name without `.md`. A file with missing or broken frontmatter is still listed.
- Items are read from the view's own project root, not collected from the worktrees of other tasks.
- A missing folder means no items. A folder that cannot be read is reported like an unreadable task folder.
- The list follows the files without a manual refresh, also when the first `docs/backlog/` is created.

### The tab

- The Tasks tab, its shortcut and **Browse tasks** are also available when a project has at least one item but no config and no spec. The project root is the nearest directory with a config, else with a spec, else with an item, within the search limits used today. A project that has a config or a spec keeps the root it has now.
- A project with items and no tasks shows the list, not the empty state.

### The tree

- **Backlog** is the first group, before the first status group. It has a count and is absent when there are no items. It starts closed when the project has tasks and open when it has none; the app does not close it by itself while the tab is open.
- Items are sorted by `date`, newest first; items without a valid date come last; equal ones go by file name.
- Search matches an item's title, file name and `tags`. An item shows its `type` and its `date` when it has them.
- The names of the status groups are shown with a capital first letter: `todo` is Todo, `in progress` is In progress. The rest of the name is as configured. Only the group headings change: config, specs, commands, prompts, chips and the palette keep the configured strings. Archived and "No matching status" stay as they are.
- When the config is unreadable, the tasks stay one flat list and Backlog still stands above them.
- Items do not change task counts, `depends`, the session links of tasks or the counts in the project selector.

### A selected item

- Selecting an item shows its file in the document area, without the Spec, Prompt, Log and Tests views. Review notes work as in a task document.
- In a seh directory a selected shared item stays selected when another project is chosen, and Backlog is open there: the user picks the project for that item. A shared item's review notes are shown with every project.
- Two items with the same file name in different folders, and an item with the name of a task, are separate rows and selections.
- Selecting an item, or pressing Enter on it, inserts nothing.

### Documentation

- `docs/guide/se-harness.md` describes the Backlog group, where items are read from in an ordinary project and in a seh directory (with and without `artifacts`), what **shared** means, and where a file parked in a task's worktree is seen: in an ordinary project only in a view of that worktree, in a seh directory nowhere, because there the items come from the registered directory.

### Out of scope

- Planning an item, its actions and its sessions (task 116). Backlogs of trackers. Items in the command palette. Creating, editing, archiving or deleting an item in the app. Changing the `_parkit` skill or seh. A `docs/backlog/` in another directory of the same repository than the project root.

## Acceptance criteria

1. With items and tasks in every status, the headings read, in order: Backlog, Todo, In progress, Implemented, In review, Done, then "No matching status" and Archived. With configured names other than the defaults, only the first letter of each differs from the config.
2. Commands, plain prompts, the archived status chip and the palette still use the configured status strings.
3. Files in `docs/archive/backlog/`, in a subfolder of `docs/backlog/`, `README.md` and files that are not `.md` are not listed. Without items there is no Backlog group.
4. Items with different dates, equal dates and no date appear in the required order. A file without frontmatter is listed under its file name.
5. Search finds an item by title, by file name and by a tag, and hides the group when nothing in it matches.
6. A project with only `docs/backlog/idea.md` has the Tasks tab and lists the item. Creating the first item and removing the last one make the tab appear and disappear without a restart.
7. A project whose config is in a parent directory, with a `docs/backlog/` in a directory below it, keeps the root and tasks it has now.
8. In a seh directory with projects `app` and `web`, an item in the seh directory's `docs/backlog/` is listed with both and marked shared; an item in the repository of `app` is listed only with `app` and not marked. With `artifacts`, items of the task directory and of the repository of `app` are both listed; without it no item is listed twice.
9. Creating, changing, moving or deleting a file in each of those folders updates the list without a refresh.
10. Selecting an item shows its text, and a review note can be added to it. A file outside the task folders and these backlog folders is still refused.
11. An item and a task with the same name, and a shared and a project item with the same file name, are selected separately.
12. Task rows, task actions and session links are unchanged; the existing tests pass, apart from expectations of the group headings.
13. A change in a backlog folder, also in the seh directory's own, reads the tasks of no project again for its count.
14. In a seh directory with `app` and `web`, a shared item selected with `app` stays selected after `web` is chosen, with its row visible in an open Backlog, also when another item or task was selected in `web` before. A project item does not carry over. A review note on the shared item is shown with both projects.
15. UX: The Backlog group starts closed in a project with tasks and open in one without, and stays open when the first task appears while the tab is open. It opens and closes by click, Enter, Space, Left and Right, keeps that choice, and its rows are reached by the arrows, Home and End as task rows are.
16. UX: With a tracker key typed in search, the "Open <KEY>" row stands above Backlog.
17. UX: A row shows title, type chip, `shared` chip in that order; its tooltip holds the title, the item's path and its date, without a date line when the file has no valid date.
18. UX: Right-click, Shift+F10 and the ContextMenu key on an item row open no app menu; Enter shows no toast and inserts nothing.
19. UX: A selected item has its title, path and date, and no document tabs, "Insert prompt" or other action.
20. UX: The path is relative inside the view's directory and absolute outside it; two item files with the same name show different paths.
21. UX: With items and no tasks the document area reads "Select a backlog item to read it" and no "No tasks yet" text is shown, also in a seh directory with several projects.
22. UX: A search with no match reads "No tasks or backlog items match" with items (also with no tasks) and "No tasks match" without.
23. UX: When the selected item's file is moved or removed, "This item was moved or removed." is shown and announced, and no other row or spec becomes selected.
24. UX: When the selected item goes away, focus that was in its document area or on its row moves as it does today when a control or a row of the tab goes away, never to the document body; focus elsewhere does not move. This holds while the tab stays; when the last item leaves a project without a config and a spec, the tab goes away (criterion 6).
25. UX: An unreadable item shows "Can't read this item. <reason>" and Retry.
26. UX: Opening a review note on an item selects that item in the list.
27. UX: With a backlog folder that cannot be read, the banner names it and the readable tasks and items stay listed.

## Architectural decisions

- Items are kept apart from tasks in the snapshot, read only for the view that shows them and not with the tasks of other projects. As tasks they would enter counts, dependencies, the palette and session links, where they mean nothing.
- `_parkit` knows nothing about seh and chooses the folder from the directory the agent works in. So in a seh directory the app reads every place it can write to instead of assuming one.
- Backlog folders are watched apart from the task folders and the shared files of a seh directory: a change there would otherwise read the tasks of every project again. Task worktrees are not watched for items.
- Capitalising is done only when a heading is drawn, because the configured strings are compared with the files.
- A note on a shared item carries no project, because notes without one are already shown with every project.
- Compatible change: no config key or stored data is removed or changed.

## UX/UI decisions

### Tree

- D1: The Backlog heading and its rows look and behave like a status group (chevron, count, arrows, Home, End, Left, Right, open choice kept per view, open while search matches). It starts closed when the project has tasks, else open, and does not close by itself while the tab is open. Reason: one tree, one set of keys; many parked items do not push the current tasks down.
- D2: The "Open <KEY> from <tracker>" row stays above Backlog. Reason: it answers the search text and is not a group.
- D3: A row shows the title, then the `type` chip, then a `shared` chip. Its tooltip is the title, the item's path (D5) and its date, one line each; no valid date, no line. Reason: equal titles from different folders stay apart, and the date explains the order.
- D4: An item row has no context menu, in any view. Reason: a task row's menu holds only "Insert prompt", which does not apply.

### Selected item

- D5: The header shows the title and, on a muted line, the item's path (cut when long, whole in a tooltip) and its date as in the file, never cut, then the file in the previewer used for task documents. No tabs. The path is relative to the view's directory and absolute when the file is outside it, so two files never show the same path. Reason: there is one document.

### States and feedback

- D6: With items and no tasks the document area reads "Select a backlog item to read it" until one is selected; in a seh directory with several projects the "No tasks yet" notice is not shown and the document area is not blank. The seh line (no seh, not set up) stays. Reason: the list is not empty.
- D7: Search looks in items and tasks together. With nothing found it reads "No tasks or backlog items match" when the project has items, else "No tasks match"; the line also shows in a project that has only items. The field label and placeholder stay. Reason: smallest copy change that stays true.
- D8: A selected item whose file is moved or removed shows "This item was moved or removed." in the document area, announced politely. Focus moves by the rules the tab already has for a control or row that goes away. The selection does not jump to the new spec. Reason: the app does not read the archive, so it cannot tell which spec came from the item.
- D9: An item file that cannot be read shows "Can't read this item. <reason>" with Retry in place. Reason: a failed read is said where the content would stand.
- D10: Headings are capitalised in the text itself (not by CSS), so screen readers get the same words; only the first character changes. Reason: the rest of the name stays as configured.
- D11: Opening a review note on an item selects that item in the list and opens Backlog if it is closed. Reason: same as a note on a task document.
- D12: An unreadable backlog folder is a line in the problem banner with Retry, like a task folder. It never replaces the tasks or items that can be read; task folders that cannot be read do not hide readable items either. Reason: one failed folder does not take the rest away.
- D13: A selected shared item stays selected when another project is chosen, and Backlog is open there. It takes the place of what was selected in that project. Reason: the same file is listed there, and the user changes the project because of it.
