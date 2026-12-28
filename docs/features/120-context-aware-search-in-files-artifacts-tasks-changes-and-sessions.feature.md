---
id: 120-context-aware-search-in-files-artifacts-tasks-changes-and-sessions
title: Context-aware search in Files, Artifacts, Tasks, Changes and sessions
status: todo
type: feature
depends: []
relates:
  - 006-terminal-view-and-session-actions
  - 018-keyboard-shortcuts
  - 031-browse-project-workspace-and-session-files-in-the-side-pane
  - 032-preview-files-in-the-side-pane
  - 075-feature-artifacts-tab-tree-preview-drag-to-harness-context-toggle
  - 099-feature-tasks-tab-for-seh-projects
  - 104-feature-choose-what-changes-compares-with
tracker:
ui: true
---

# Context-aware search in Files, Artifacts, Tasks, Changes and sessions

## Abstract

Cmd+F (Linux: Ctrl+Shift+F) opens only the session's history search today, whatever the user is looking at. This task makes the chord start the search that fits the open tab and the focus: session history, the list or tree of Files, Artifacts, Tasks and Changes, or the text of the shown document or open diffs. Files, Artifacts and Changes get a search field above their list, and documents and diffs get a floating find field. It is for users who read files, artifacts, tasks and changes beside a running session.

## Requirements

### The chord

1. The chord stays Cmd+F on macOS and Ctrl+Shift+F on Linux. The macOS menu item runs the same action with the same result and is named "Find".
2. What it does depends on the focus. When nothing has the focus, the last used area (session or side pane) decides.
   - Session (terminal or session bar): opens the history search. If it is already open, its field gets the focus.
   - Files, Artifacts or Tasks, in the document column, with document text shown: opens the find field of that document.
   - Files, Artifacts or Tasks, anywhere else in the tab, or in the document column without text (nothing selected, image, no preview, too large, loading, error): focuses the search field above the list.
   - Changes, with the focus in the text of an open diff: opens the find field for diffs. Pressing the mouse in a diff's text puts the focus there, and the keyboard can reach it too.
   - Changes, anywhere else in the tab, including a file's row: focuses the search field above the list.
   - Terminal and Worktrees tabs: nothing.
   - A tab state that shows no search field (for example no repository): nothing.
3. It works the same in the Files, Artifacts and Tasks panes of a workspace or a project, with no session open. On the canvas without a pane it does nothing.
4. The chord still waits while a dialog or the command palette is open.

### Search above a list

5. Files, Artifacts, Tasks and Changes have a search field above their tree or list, always visible while the tab can show a list. It stays when nothing matches or the list is empty.
6. Matching is plain text, case-insensitive, on any part of the text. No match is said in words. Clearing the text brings back the full list with the folders that were open before.
7. Each view keeps its search text while the app runs, as Tasks does today.
8. Files finds files and folders by name in the whole shown directory, also in folders never expanded. A query with `/` matches the relative path.
   - Entries hidden by the hidden paths setting are not found.
   - Folders ignored by git are found, their contents are not. Ignored single files are found.
   - Symbolic links are found by name and never entered.
   - Results stand under their parent folders, which are shown open. Rows keep their actions, marks, menu and drag.
   - At most 500 matches are shown; when there are more, the view says so.
   - The app stays usable during a search, a newer query replaces an older one, and a late result is never shown. A failed search says why and offers Retry.
9. Artifacts finds files and folders by name in the whole tree of the scope, shown under their parents.
10. Changes finds files by path, and a renamed file also by its old path. The filter changes only what is listed: commit, push, the file count and the line total still cover all changes, and an open diff is still open after the search is cleared.
11. Tasks keeps what its field finds today.
12. When the app itself opens a place the search hides (reveal in Files, a jump to a review note in Changes), the search is cleared so that the place is visible.

### Find in a document

13. The find field floats over the top right corner of the document. Opening or closing it moves and resizes nothing.
14. It is hidden until the chord is used, and opens with the focus in it. The chord pressed again focuses it and selects its text.
15. It searches the text of the document as shown in the current view (Formatted, Source, Pretty, Raw or Table), plain and case-insensitive. Line numbers and app labels are not searched. A match may cross colour spans, but not paragraphs, blocks or table cells.
16. All matches are highlighted and the current one stands out. The field shows the current number and the total, has previous and next, and wraps around at the ends. No match is said in words.
17. Going to a match scrolls it into view, not covered by the field.
18. Switching the view or a reload of the file searches again and keeps the query. Showing another document closes the field.
19. Esc and a close button close it, remove the highlights and return the focus to the document.
20. In Tasks it covers every document the tab shows: spec, prompt, log, tests, a Backlog item, and text read from a tracker.
21. Find does not change the text selection, review notes, note markers or the held refresh of a changed file or diff. The review note chord does nothing while the focus is in a search or find field.

### Find in diffs

22. The find field for diffs behaves as in requirements 14–17. It floats over the top right corner of the file list, does not scroll with it, and moves and resizes nothing.
23. It searches all open diffs of the listed files as one sequence, in list order, starting from the diff that had the focus. Collapsed files, and files hidden by the search above the list, are not searched. Find never opens a file.
24. It searches the text of added, removed and unchanged lines. Line numbers, the `+` and `-` signs, hunk headers, note numbers and app labels are not searched. A match does not cross lines.
25. An open file with a binary, too large or unreadable diff has no text to search; the field says how many open files were not searched. A diff still loading is searched as soon as it is shown.
26. Opening or collapsing a file, changing the list search or a refreshed diff searches again and keeps the query. The current match stays current while it still exists.
27. Going to a match scrolls the list, and a long line sideways, so that the match is visible and not under the field.
28. Esc and the close button remove the field and the highlights and return the focus to the diff with the current match, else to the diff find was opened from. The field also closes when no diff is open or when the comparison, worktree or project changes.

### Alignment

29. In a row with other controls, a search field with no visible label is vertically centred with them. This fixes the Tasks row, where the refresh icon sits lower than the field.

### Out of scope

Searching the contents of many files, searching diffs that are not open, search in Worktrees and Terminal, replace, regular expressions, changes to the command palette and to the session history search itself.

## Acceptance criteria

1. With the focus in the session terminal, the chord opens the history search; with the panel already open, its field gets the focus.
2. With the focus in the tree or list of Files, Artifacts, Tasks or Changes, the chord focuses that tab's search field and does not open the history search.
3. With the focus in a shown text document in Files, Artifacts or Tasks, the chord opens the find field with the focus in it.
4. With the focus in the document column and an image, a file without preview or no document shown, the chord focuses the search field above the list.
5. With the focus on a file's row, the toolbar or the commit form in Changes, the chord focuses the Changes search field. After a press in the text of an open diff, and with the keyboard focus on it, the chord opens the find field for diffs.
6. With the focus in the Terminal or Worktrees tab, the chord and the menu item do nothing; the history search does not open and the shell gets no input.
7. Criteria 2–4 hold for the Files, Artifacts and Tasks panes of a workspace and a project with no session open; the menu item is enabled there and named "Find".
8. macOS answers Cmd+F, Linux Ctrl+Shift+F; on Linux Ctrl+F in the terminal still reaches the program.
9. Files finds a file in a folder that was never expanded and shows it under its open parents.
10. In a git repository with an ignored `node_modules`, searching `node_modules` finds the folder, and searching the name of a file that exists only inside it finds nothing. An ignored single file outside it is found.
11. An entry matching a changed hidden paths setting is not found. A link to a folder is found; the contents behind it are not.
12. More than 500 matches show 500 and a message that there are more. When an older search finishes after a newer one, only the newer result is shown.
13. Clearing the Files search restores the folders that were open before it.
14. Artifacts finds a file inside a collapsed folder and a folder by name.
15. Changes finds a file by a part of its directory path and a renamed file by its old path. With a filter that hides some files, a commit contains the hidden ones too, and the header count is unchanged.
16. A search text that matches nothing shows a no-match message in each of the four tabs, and the field stays.
17. A reveal in Files and a note jump in Changes to a place hidden by the search clear it and show the place.
18. Opening and closing the find field changes neither the position nor the size of any other element.
19. In a document with several matches, next and previous move the current match, the number follows, both ends wrap, and the current match is visible and not under the field, also for a match on the first line.
20. Find works in Formatted, Source, Pretty, Raw and Table; a word split by syntax colours is found; a line number is not. A view switch keeps the query and updates the total.
21. Esc in the find field removes it and the highlights and focuses the document; showing another document closes it.
22. With find open and highlights shown, a review note made on a selection has the same reference as without find, and a file changed on disk refreshes as before.
23. In Tasks, find works in a spec, a Backlog item and a document read from a tracker.
24. In Tasks, Files, Artifacts and Changes the vertical centres of the search field and of the other controls in its row differ by at most 1 px, measured in a rendered window.
25. The in-app shortcut list and the user guide (`docs/guide/`) describe the new behaviour of the chord and the new fields.
26. With two open diffs and one collapsed file that all contain the query, the total counts only the two open ones, next goes from the last match of the first diff to the first match of the second, and the collapsed file stays collapsed.
27. Opening the third file adds its matches to the total and keeps the query; collapsing it removes them.
28. A file hidden by the search above the list adds no matches; clearing that search adds them back.
29. A query equal to a line number, a sign or a hunk header finds none of those. A word on an added, a removed and an unchanged line is found on each.
30. With an open binary file and an open too large file, the field says that 2 files were not searched, and the matches of the other open diffs are still found.
31. Opening and closing the field for diffs changes neither the position nor the size of any other element; the field stays in place while the list scrolls. A match far to the right in a long line becomes visible and is not under the field.
32. With find open, a review note made on selected diff lines has the same reference as without find, the markers stay, and a diff changed on disk refreshes as before. The review note chord in the find field opens no note.
33. Esc returns the focus to the diff with the current match. Collapsing the last open diff, or choosing another comparison, closes the field and removes the highlights.
34. UX: in Tasks, Files, Artifacts and Changes the search field has the placeholder named above, the same text is its accessible name, and Refresh (where present) stands in the field's row. In Files, Artifacts and Tasks that row is inside the list column, not over the preview.
35. UX: in a search field above a list, Esc clears the text, ArrowDown moves the focus to the first matching row (in Tasks to the "Open <KEY>" row when shown), and the chord selects the text.
36. UX: a filtered Changes list says "Showing <n> of <m> files" directly above the list; with no match it says only "No changed files match" and "Expand all" and "Collapse all" are disabled; "Expand all" opens listed files only.
37. UX: while a Files search runs after typing "Searching…" is shown and announced; a failed one shows "Could not search files. <reason>" with Retry and no rows, until the text changes. With a query, Refresh shows a newly added matching file.
38. UX: the find field has, in order, the input, the count and the previous, next and close buttons, each button with an accessible name and a tooltip; Enter, Shift+Enter and Esc do what the tooltips say; the count is announced; with an empty input there is no count, with no match it says "No matches", and in both the arrows stay focusable but do nothing.
39. UX: in a column 160 px wide the find field stays inside the column with all its controls visible, and it never covers the preview header's view switch.
40. UX: when the current match is in the first lines and would lie under the field, the field moves to the bottom right corner and the match is fully visible.
41. UX: in light, dark and forced colours, match text is readable (4.5:1), and the current match differs from the others by more than colour.
42. UX: every open text diff is reachable by Tab, is named "Diff of <path>" and shows a focus ring.
43. UX: a folder matched by name shows, when open, also its non-matching entries.

## Architectural decisions

- One place decides what the chord does, from the open tab, the focus and the last used area. The key, the terminal and the menu all go through it, because three separate handlers would drift apart.
- The Files search runs in the main process behind a new read-only call that takes the same scope, project and worktree as the listing. The renderer has only the expanded folders, and only the main process reads the disk. It uses the path, link, hidden and git rules of the existing listing, so search and tree never disagree on what exists or is ignored.
- Artifacts, Tasks and Changes filter in the renderer: their full lists are already there.
- One find component serves the file preview, the artifact preview, the tracker document and the diffs. For diffs it takes several text areas as one sequence; a second implementation would drift apart in keys, counting and wrapping.
- Find in diffs covers only open diffs. A diff is read from git when its file is opened, so searching the rest would read every changed file on each query. "Expand all" already exists, with its cap, for users who want more files covered.
- Highlights do not change the document's DOM or the selection. Review notes compute their references from text offsets, and a selection in the preview holds back its refresh. The CSS Custom Highlight API fits this.
- No new dependency.
- Changed incompatibly: with the focus in the side pane the chord no longer opens the session history search. In Files and Changes it goes to that tab's search or find, in Worktrees it does nothing. An open diff becomes a keyboard focus stop. The macOS menu item "Search History" becomes "Find". No config key or stored data changes.

## UX/UI decisions

**Search field above a list**
- Tasks, Files, Artifacts and Changes use one row shape: `SearchField` with a hidden label taking the free width, centred with the row's controls, no bottom margin. Placeholders, also the accessible names: "Search tasks", "Search files", "Search artifacts", "Search changed files" (in `STRINGS`).
- Files and Artifacts: the field row is the first row of the list column (right of the splitter), as in Tasks, never across the preview. Changes: the field is the last row of the header, full width, so the commit form does not move it.
- Files: Refresh stands in the field row. The project and worktree selects, their notices and the other-worktree bar stay full width above both columns; with none of them there is no head row.
- Artifacts: the list column has the field and Refresh on the first row and "Export all" on the second, its hint wrapping under it. There is no full-width head; the unsupported banner stays full width above both columns.
- Keys in the field: typing searches, Esc clears, the chord focuses the field and selects its text. ArrowDown moves to the first matching row, skipping folders shown only as parents; with no match it does nothing. Tasks: with an "Open <KEY>" row ArrowDown goes to it as today, without it to the first matching task or Backlog item; Enter is unchanged.

**Search results and states**
- Result folders are open and can be collapsed until the query changes. A folder that matched by name shows its whole contents, as the tree lists them, whenever it is open; it starts open when it holds a match, else closed. The selection and the shown document stay when results change or the search is cleared.
- Messages are one quiet line, announced politely: in Files and Artifacts between the field and the tree; in Changes directly above the file list, below the notes, notices and commit form, so typing moves none of them. They are "No files or folders match" (Files, Artifacts), "No changed files match" (Changes), "Showing the first 500 matches. Refine your search.", and in a filtered Changes list "Showing <n> of <m> files".
- Changes with no match shows only "No changed files match", not the count; "Expand all" and "Collapse all" are then disabled.
- Files searches 300 ms after typing stops, at once on Enter. Until the answer, the previous rows stay under a "Searching…" line.
- A failed Files search shows an error banner "Could not search files. <reason>" with Retry and no rows. Changing or clearing the text removes the banner. Retry shows "Searching…" and moves the focus to the field.
- With a Files query, Refresh and a disk change that the tree notices run the search again without the "Searching…" line; the selection, the focus and collapsed folders stay. Refresh stays busy until the answer.
- Changes: "Expand all" and "Collapse all" act on the listed files.

**Find field**
- A small floating card (surface, overlay elevation, card radius) inside the top right corner of the document content, below the preview header so its view switch stays usable, clear of the scrollbar. At most 320 px and never wider than the column; in a narrow column the count and buttons wrap under the input.
- In order: input (placeholder "Find"; named "Find in document" or "Find in diffs"), count "3 of 17" or "No matches", icon buttons "Previous match (Shift+Enter)", "Next match (Enter)", "Close find (Esc)". With no match the arrows are soft-disabled.
- Searches as the user types. Starts at the first match at or below the top of the view. Enter next, Shift+Enter previous, Esc closes at once (it does not only clear the input).
- A match that scrolling cannot bring clear of the field (first lines) moves the field to the bottom right corner until the current match no longer needs it. In a document area shorter than the card plus one line the overlap is accepted.
- With an empty input, as when the field opens, there is no count text and no highlight, and the arrows are soft-disabled.
- Find in diffs: the field is in the top right corner of the visible file list, below the header and the commit form, and does not scroll with the list. While open it may cover the right end of a file head (counts, notes button). It moves to the bottom right corner of the list when the current match or the focused control would otherwise be wholly hidden.
- Matches: warm tint with its own text colour. Current match: accent fill, on-accent text and underline, so it does not differ by colour only. Forced colours: `Mark` and `Highlight` pairs, and the card gets a border.
- The count is a polite status. In diffs, "1 open file not searched" or "<n> open files not searched" is a second line of the card.

**Diffs as a focus stop**
- Each open text diff is one tab stop named "Diff of <path>", with a visible focus ring inside its border.

**Reuse**
- `SearchField`, icon-only `Button`, `Icon` (add `chevron-up`), `Banner` for errors, design tokens; two new find colour tokens for light and dark.
