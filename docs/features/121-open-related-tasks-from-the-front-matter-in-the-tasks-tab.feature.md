---
id: 121-open-related-tasks-from-the-front-matter-in-the-tasks-tab
title: Open related tasks from the front matter in the Tasks tab
status: todo
type: feature
depends: []
relates: [122-open-and-update-a-tracker-item-from-one-button-in-the-tasks-tab, 099-feature-tasks-tab-for-seh-projects, 100-feature-run-seh-skills-from-the-tasks-tab, 101-feature-tracker-only-task-content-in-the-tasks-tab, 102-feature-search-seh-tasks-in-the-command-palette, 103-feature-colour-the-markdown-preview-and-source-views, 111-feature-tasks-tab-for-the-projects-of-a-seh-directory, 112-feature-run-tasks-from-a-seh-directory-with-several-projects]
tracker:
ui: true
---

# Open related tasks from the front matter in the Tasks tab

## Abstract

A spec names the tasks it depends on or relates to in its front matter, but in the Tasks tab those names are plain text, so the user has to find each task in the list. The names become links that show the task, and a back control returns to the task the user came from. For engineers who read specs in the side pane.

## Requirements

Links in the front matter

- In the formatted view of a spec in the Tasks tab, each entry of `depends` and `relates` in the front matter that names a listed task is a link.
- An entry names a task by its key or by its tracker key. All list forms the app already reads count: `[a, b]`, over several lines, and `- a` lines, quoted or not.
- An entry that names no listed task, or the shown task itself, stays plain text. Resolving entries reads nothing from the tracker; the task a link selects is read as after any other selection.
- Entries only show the task in the app; they do not open the browser.
- Following a link selects that task: details, actions and list selection change together. Its group opens, also Archived, and its row is scrolled into view. A search that hides it is cleared; a search that matches it stays.
- The linked task opens on its spec.
- In a seh directory, `<project>/<key>` with another registered project is a link that also switches the project. An entry without a project belongs to the shown project, and `<project>/<key>` with the shown project means the same as `<key>`. When the task is not there after the switch, the existing message for a removed task is shown.
- Links work for a spec from a file and for a spec read from the tracker, including the view that shows the tracker's version of a task with local documents.
- A task whose spec is kept in the tracker can have a local stub with only front matter. When the stub names `depends` or `relates` entries that the front matter of the shown tracker text does not, the Spec tab shows the stub's front matter block above that text in the formatted view, with the same links. The view of the tracker's version shows only the tracker's text.

Back

- After following a link, the details show a back control that names the task it returns to. It goes back one step at a time through the followed links and shows that task as a link would, switching the project back when needed.
- Selecting a task or backlog item any other way (list, palette, review note, open by key, change of project by the user) clears the steps. The steps belong to the session, workspace or project whose tab it is, across the projects of a seh directory. A step whose task is no longer listed is skipped.
- Links and the back control work with mouse and keyboard, and are announced with the name of the task they open.

## Acceptance criteria

1. With a spec whose `depends` and `relates` name listed tasks, activating an entry by click or by keyboard shows that task's spec and actions and selects its row.
2. This holds for inline, multi-line and `- a` lists, for quoted entries, and for an entry that is a tracker key.
3. An entry with no listed task, and the task's own key, are plain text and not focusable. Showing a spec with entries makes no tracker call to resolve them; after a link, the selected task is read exactly as when picked in the list.
4. A target in a collapsed group, also Archived, has its row visible after the link; a search that hides it is empty afterwards, and one that matches it is unchanged.
5. After A → B → C, back shows B, then A, and then the control is gone.
6. After A → B, selecting a task or a backlog item another way removes the back control.
7. When B is no longer listed, back from C goes to A.
8. In a seh directory, `other/<key>` switches to `other` and selects the task; back returns to the first project and task. An entry with an unregistered project is plain text. `<shown project>/<key>` behaves as `<key>`, also for the task itself.
9. A spec read from the tracker has the same links. For a task whose spec is in the tracker and whose `depends` and `relates` are only in the local stub, the Spec tab shows the stub's front matter above the tracker text and its entries are links, also before the tracker is read or allowed; when the tracker text names the same entries, the stub's block is not shown.
10. After a link or back, focus is on a control in the Tasks tab, never on the document body.
11. Front matter in Files, in Artifacts, in backlog items, and in prompt, log and tests views is unchanged; so is the source view.
12. The text of the front matter, its colours, find in the document, and review notes on the spec work as before. For an entry like `099-a-b`, a quoted entry, a multi-line list and a list with a comment, the block has exactly the text it has without links, each entry is one link, and a comment is never part of a link.
13. Spec text cannot create a link by itself: markup written in the front matter or body is still escaped.
14. Picking a task in the palette and "Show <project>" work as before.
15. `docs/guide/se-harness.md` describes the links and the back control.
16. UX: a linked front matter entry is underlined in the same colour as before; a plain entry is not underlined.
17. UX: a link shows a fully visible focus ring, and its accessible name and tooltip are "Show <entry>: <task title>" for a task of the shown project with a title, else "Show <entry>", also for every link to another project.
18. UX: the back control is on its own line at the top of the details, shows an arrow and the previous key (with `<project>/` for another project), and is named "Back to " and that key; without a step the line is absent.
19. UX: after a link or back to a listed task, focus is on that task's row.
20. UX: after a link to a missing task in another project, the back line is above "This task was removed.", also when that project has nothing to list, and it returns to the previous task.
21. UX: while a link or back switches projects, the list shows the loading status, the details show only the back line (if there is a step), and focus is on the project selector; then "Showing tasks of <project>" is announced and focus is on the task's row.
22. UX: back to a step in another project whose task is gone goes to the step before it; with no earlier step, "This task was removed." is shown and announced without the back line.
23. UX: each front matter link is a target at least 24 px high and stacked links do not overlap; a block without a link keeps its line height.
24. UX: the stub's front matter block is captioned "Local front matter"; when a read removes it while one of its links has focus, focus is on the same entry's link in the tracker text.

## Architectural decisions

- Links are only in the front matter of the formatted spec, because that is where the user reads the names. The source view stays a literal view of the file.
- The links are an option of the Tasks tab. The shared Markdown renderer behaves as before for every other caller.
- Entries are resolved against tasks the app has already listed, and for another project against the registered project names, so no reading or consent is added.
- A link uses the same selection path as other ways to reveal a task, so groups, search, scroll and tracker state follow one set of rules.
- Back steps are kept in memory, per session, workspace or project whose tab it is, and are not saved across restarts. One invariant clears them: the steps remember the project and task they led to, and any other selection drops them.
- Links, back, the palette and "Show <project>" show a task through one function.
- The parser of front matter lists and the key matching are shared by both processes, so a link and the `depends` gate read an entry the same way.
- The local stub is where seh reads `depends` and `relates` of a tracker-kept spec, so its front matter is shown when the tracker text lacks the entries.
- A related task is opened in the app first and in the tracker from its own details, so a click on an entry has one meaning.
- The Tasks tab stays read-only. No incompatible change to behaviour, config or a public contract.
- The tracker button and "Update from <tracker>" are a separate task: 122-open-and-update-a-tracker-item-from-one-button-in-the-tasks-tab.

## UX/UI decisions

**Front matter links**
- A linked entry is underlined (1 px) and keeps its front matter colour. Hover: pointer and a 2 px underline. Focus: a full ring around the entry, with the control radius, not clipped. No visited state.
- A front matter block that has a link uses a 24 px line height, so every link is a target at least 24 px high and stacked links do not overlap. A block without a link is as before.
- Each link is one tab stop in document order, activated with Enter. Quotes, brackets, commas and `- ` stay outside it.
- Accessible name and tooltip: "Show <entry>: <task title>" for a task of the shown project that has a title, else "Show <entry>". A `<project>/<key>` link to another project is "Show <entry>": its title is not read.

**Back control**
- Its own line at the top of the details, left-aligned: compact link-style button, back arrow icon and the previous task's key, `<project>/<key>` when it is in another project. A long key is truncated. Accessible name and tooltip: "Back to " and the same text.
- The line is there whenever there is a step, in every state of the details: above the task header, above "This task was removed." (also in a project with nothing to list), and alone while a project loads. A link to a missing task counts as a step. Without a step the line is absent.
- The label names the nearest step that can still be followed. For another project this is known only after the switch: if its task is gone, the app goes on to the step before it; with no earlier step, "This task was removed." is shown and announced, without the back line.

**Focus after a link or back**
- Focus goes to the shown task's row in the list, as for a task picked in the palette. For the removed-task message it goes to the list's tab stop, or the search field.
- Across projects, as for "Show <project>": while the tasks load, the list shows the existing loading status and focus is on the project selector; then "Showing tasks of <project>" is announced and focus moves to the row.

**Local front matter above tracker text**
- The stub's block has a muted caption "Local front matter", which also names the block for screen readers. The caption is outside the block's text and has no control.
- The block is at the top of the Spec tab's formatted content, above the tracker text, or above the loading, consent, failure or empty state in its place.
- When a read removes the block while one of its links has focus, focus moves to the link of the same entry in the tracker text.
