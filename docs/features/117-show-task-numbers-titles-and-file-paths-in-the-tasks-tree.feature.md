---
id: 117-show-task-numbers-titles-and-file-paths-in-the-tasks-tree
title: Show task numbers, titles and file paths in the Tasks tree
status: todo
type: feature
depends: []
relates: [099-feature-tasks-tab-for-seh-projects, 115-feature-show-parked-backlog-items-in-the-tasks-tab]
tracker:
ui: true
---

# Show task numbers, titles and file paths in the Tasks tree

## Abstract

A task row in the Tasks tree shows the whole task key and then the title as one text, so in a narrow pane the long key hides the title. This task names task and backlog rows by title, with the file name as the fallback, and shows a task's number beside the title as a visually separate element. The row tooltip says only where the file is. It is for engineers who look for a task or a parked item by its name or number.

## Requirements

### Row name

- A task row is named by the task's title, without its key. The title comes from where it comes from today: the spec's frontmatter `title`, else the title read from the tracker item.
- A task without a title is named by its key, which is its file name without the extension. A task opened by a tracker key, with no file and no title read yet, is named by that key.
- A backlog row keeps its name: the frontmatter `title`, else the file name without `.md`.

### Task number

- A task row shows the task's number when it has one. The number is the first that exists of:
  1. the key of its tracker item, for example `GG-2455` or an Azure DevOps id;
  2. the number its key starts with: digits (`001` in `001-login`) or a Jira-style key (`GG-2455` in `GG-2455` or `GG-2455-login`), when the key ends there or a hyphen follows. A Jira-style key is a capital letter, then any capital letters, digits or underscores, a hyphen and digits. The number is written as in the key, with its leading zeros.
- Only one number is shown. The tracker key is no longer also a chip in the row.
- The number is not shown when the row is named by the key and the key starts with that number, ending there or followed by a hyphen, because it would be there twice.
- The number is visible in the tree without hovering or selecting the row. It is a separate element that looks different from the title, and not by colour alone. A long title does not cut or hide it.
- Screen readers get the number and the title as separate words.
- Backlog rows have no number: an item is not a task.

### Row tooltip

- The tooltip of a task or backlog row is one line: the path of its file, including the file name and extension. It holds no separate title, number or date.
- The path is relative to the view's directory and absolute when the file is outside it, as backlog items have it today.
- A task's file is the first that exists of its spec, prompt and log. A spec kept in the tracker with only a frontmatter stub in the repository is not a spec file here, as in the document area today.
- A task with none of these files has no tooltip.

### Documentation

- `docs/guide/se-harness.md` says what a task row shows, which number it is, the fallback of the name, and what the tooltip of a task and of a backlog row holds.

### Out of scope

- Group rows, the "Open <KEY>" row, the content and order of the other chips, the order of rows, grouping and search. The header of the selected task or item. The command palette, session names, inserted commands and prompts.

## Acceptance criteria

1. A task with key `002-login` and title "Login screen" has a row with the name "Login screen" and, as a separate element, the number `002`. The row's visible text and accessible name do not contain `002-login`.
2. A task with key `GG-2455` bound to that item shows its title and the number `GG-2455`. A task with key `040-login` bound to `GG-2455` shows `GG-2455` once and no `040`. An Azure DevOps id is shown the same way.
3. In a project without a tracker, a task with key `GG-2455-login` shows the number `GG-2455`. Tasks with keys `login` and `2fa-login` show no number.
4. A task whose spec has no `title`, and a task with only a prompt or a log, is named by its key when no tracker title was read, and the number its key starts with is not repeated. Such a task with key `041-kept` bound to `GG-7` is named `041-kept` and shows `GG-7`. Without a title, `GG-24-login` bound to `GG-2` shows the number `GG-2`, and `100-login` bound to the Azure DevOps item `10` shows `10`.
5. A bound task without a local title is named by the tracker item's title once it is read, and by its key before that. A task opened by key shows its key once before the title is read, and the title with the key as its number after.
6. A backlog item is named by its frontmatter `title`, and without one by its file name without `.md`. It has no number.
7. The number is whole and visible when the title is longer than the row, and is told apart from the title without colour. In a list narrower than the reference width (a 158 px list, see UX/UI decisions), criterion 26 applies.
8. The accessible name of a task row holds the number and the title as separate words.
9. The tooltip of a task with a spec is exactly the spec's path, for example `docs/features/002-login.feature.md`; for an archived task it is the path in the archive, and for a task read from its own worktree the path of the file in that worktree.
10. A task without a spec file has the prompt's path as its tooltip, and with neither the log's path. A task with none of the three has no tooltip.
11. The tooltip of a backlog item is exactly its path, also when the item has a date.
12. A file outside the view's directory has its absolute path in the tooltip.
13. Search still finds a task by its whole key, its title and its tracker key.
14. Two tasks with the same title are separate rows, and each selects its own task. When both have a file, their tooltips differ.
15. The header of a selected task still shows its key and title, and that of a selected item its title, path and date.
16. The content and order of the other chips, the order of rows, groups, keyboard use and the row menu are unchanged. The palette is unchanged, including its tracker key chip. Existing tests pass; only expectations of a task row's text, its tracker key chip and row tooltips change, and the way a test finds a row or a chip.
17. UX: in a task row the number comes before the title, and the other chips stay after the title.
18. UX: the number has a 1px `--color-muted` outline, no fill, small-radius corners and a monospace font, in both themes; on a resting, hovered and selected row its text contrast is at least 4.5:1 and its outline contrast at least 3:1.
19. UX: in a 320 px side pane with the list split at 50 %, a number of up to 10 characters is whole, and a long title of a task or backlog row ends in an ellipsis in a box at least 8ch wide, on the number's line when both fit, else on the line under it.
20. UX: a row without a number starts its title where the number would start.
21. UX: the accessible name of the row of task `002-login` titled "Login screen" starts with "002 Login screen".
22. UX: the number has no `title` of its own and no focus stop; a click on it selects the task.
23. UX: a task with no file has no `title` attribute on its row.
24. UX: when the tracker title of the focused row is read, the row keeps focus and selection.
25. UX: in a 320 px side pane with the list at its narrowest (25 %) and several chips, every chip is inside the row, cut with an ellipsis only when wider than a line, the tree does not scroll sideways, and the fill and focus ring surround all lines of the row. At this width the ellipsis itself may be clipped.
26. UX: with the list narrower than at the 50 % split of a 320 px side pane, down to 25 %, the title is on the number's line only when the number and an 8ch title box both fit there, else on the line under it. On its own line the title's box takes the whole line, also when that is under 8ch. The number is whole as long as it fits the first line, and otherwise ends in an ellipsis.
27. UX: every further line of a task or backlog row starts `--space-3` in from the first, lines are `--space-1` apart, and a one-line row is `--control-h-sm` high.
28. `docs/guide/se-harness.md` says that a task row shows the number and the title, which number is shown when a task has two, what names a row without a title, and that the tooltip of a task and of a backlog row is the file's path, with none for a task without a file.

## Architectural decisions

- The number is separate from the name: the user wants it seen at once in the tree but not as part of the title's text. The rest of the key stays out of the row, because it mostly repeats the title.
- With both a tracker key and a file number, the tracker key wins, as in the names of sessions started from a task. The file number is then only in the tooltip, as part of the file name, when the task has a file, and in the header after the row is selected.
- The tracker key chip leaves only the tree. The palette shows the whole task key beside the title and keeps the chip. So a tracker key is an outlined number in the tree and a filled chip in the palette. This is a deliberate exception to `.claude/rules/ux-chips.md` (one meaning looks the same everywhere), for this case only: in the tree it is the task's number, like `001`, and in the palette it is an extra mark beside the whole key.
- The tooltip no longer repeats a truncated title. This departs from the project's UX convention that a truncated name keeps its full text in a tooltip, at the user's request; the full title is in the header after the row is selected. The convention stays in force elsewhere and `docs/designs/ux-conventions.md` is not changed here; its example from the Tasks tree is replaced when the conventions are next refreshed with `/_designit`.
- The number and the paths come from what the snapshot already has, so nothing new is read and no shared type changes.
- Compatible change: no config key, stored data or command is removed or changed. Visible change: task rows show a number instead of the whole key and have no tracker key chip, chips that do not fit wrap onto further lines of the row, and row tooltips no longer hold the title and the date.

## UX/UI decisions

- **Row order:** number, title, then the other chips as today. The number leads, so it is read first and a long title cannot push it out of view. The other chips stay after the title. A row without a number starts with its title; no empty slot is kept. Numbers differ in width, so titles do not line up in a column; this is accepted, because a fixed number column would take width from the title.
- **Look of the number:** a variant of the shared `.chip` with a 1px solid `--color-muted` outline, no fill, `--radius-chip` corners, `--font-mono` and `--color-muted` text, also on a hovered or selected row. Shape, outline and font tell it from the title, and from the filled pill chips, without colour. It sits `--space-2` before the title when both share a line.
- **Narrow pane:** the reference width is a 320 px side pane with the list split at 50 % (a 158 px list). From that width up, the number is whole and the title truncates with an ellipsis in a box of at least 8ch; when the number and that box do not fit on one line, the title moves to the line under the number. Below the reference width the same rule places the title; its box is under 8ch only when a whole line is narrower than that. The number stays whole as long as it fits the first line. A number wider than a line is cut with an ellipsis. Chips that then do not fit wrap onto further lines of the same row, which grows in height; the tree does not scroll sideways. A chip wider than a line is cut with an ellipsis. The hover and selected fill and the focus ring cover all lines of the row. This holds for task rows and backlog rows. Every further line of a row, with the title or with chips, starts `--space-3` in from where the first line starts. Lines are `--space-1` apart. Task and backlog rows have block padding of `calc((var(--control-h-sm) - var(--chip-size)) / 2)`, so a one-line row keeps today's height.
- **Interaction:** the number is part of the row: no tooltip, focus stop or action of its own. Keyboard use is as today.
- **Screen readers:** the row's name reads the number, a space, then the full title, also when the title is truncated on screen. The path in the row's `title` is read as the row's description; this is intended, since it is the only non-visual way to get it in the tree.
- **Tooltip:** the native `title` of the row, holding the path only; a task with no file has no `title` attribute.
- **Title read later:** when a tracker title arrives, the row's text changes in place: no placeholder, announcement or focus move.
