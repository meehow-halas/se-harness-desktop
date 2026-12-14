---
id: 058-feature-session-review-notes-changes
title: Review notes on selected code in Changes, inserted into the session
status: todo
type: feature
depends: []
relates: [059-feature-session-review-notes-files]
tracker:
ui: true
---

# Review notes on selected code in Changes, inserted into the session

## Abstract

In the session side pane, Changes lets the user select code in one file's diff, or across several files, and attach a note (question, remark, discussion point). Notes collect in one per-session list and are inserted into the harness input as a numbered text with path, line range and quoted code, so the user can discuss them with the agent. The flow must be fast and keyboard-driven. This task builds the shared notes core (state, list bar, insertion, persistence, stale handling) and wires it to Changes; task 059 wires Files and non-1:1 views to the same core.

## Requirements

Phase 0 (go / no-go): verify live that a multi-line paste into Claude Code and omp inserts text without submitting the prompt (no newline may submit). If it does not work for either harness, stop and report; the rest of the task and 059 do not proceed. Control characters in quoted code are sanitised before insertion.

Flow
- Select text with the mouse, press Cmd+L (Linux Ctrl+Shift+L; `KeyL` is unused in `src/shared/shortcuts.ts`; keep the chord in the shortcut map, no Linux release criterion). A small note field opens at the selection. Enter adds the note to the list; Cmd/Ctrl+Enter adds it and inserts the whole list into the session and focuses the harness; Shift+Enter is a newline; Esc cancels.
- An empty note inserts only the reference. No selection: the note is about the whole open file.
- One selection across several files in Changes = one note with several references.
- Sessions only: not in workspace / project Files or Changes. The reply comes in the terminal; no comment threads.

List
- One list per session, shared by Files and Changes, in a bar at the bottom of both panes ("3 notes · Insert · Clear"). Expanded, notes can be edited, deleted and jumped to in code. Enter or double-click edits a note.
- Jump: pressing a note's reference opens the code. When the note's file is no longer in Changes (for example after a commit), it opens the file in the session's Files pane through the existing reveal-in-Files route (`onReveal` / `revealInFiles`). If the file is deleted or moved: "File not found", nothing opens; the same text in Changes and Files.
- Multi-file note: pressing its reference opens a small menu listing all its places; choosing one jumps there.
- Deleting: one note by trash icon or Delete on the focused row; several by Cmd/Ctrl+click and Shift+click, then Delete or "Delete selected (3)"; all by Clear. No confirmation, no checkboxes; the last operation always has Restore and notes return to their positions. A multi-file note is deleted as a whole. Delete acts only with focus in the list.
- "Insert selected (2)" inserts only the selected notes; the rest stay.

Text the agent gets: numbered notes; path with line range, quoted code, then the note text. Removed lines are marked as removed. A long selection gives the range and a shortened quote. Format:

```
1. src/main/foo.ts:42-47
> const x = load();
> return x;
Why no error handling?

2. src/a.ts:10-12, src/b.ts:88 (removed lines)
> - legacyInit();
Is this really unused?
```

Paths: the `path` in the inserted text and in the popover is relative to the folder the session's harness runs in, when the file is inside it; otherwise it is the absolute path. It is not repository-relative: a session may run in a subfolder of the repository or outside any repository. Changes entries are repository-relative (`ChangeEntryDto.path`, base `ChangesSnapshotDto.top`; `changePathAbsolute`, `src/shared/changes.ts:39`), so they are converted (absolute path first, then relative to the session's folder). Same rule in 059.

Line numbers come from the diff `@@` headers (old and new numbering); `DiffLineDto` (`src/shared/changes.ts`) has none today, so they are derived, and preferably shown in the diff.

Insertion
- Never sends Enter; same as path insertion today (`insertIntoHarness`, `src/renderer/projects/ProjectsView.tsx:779`), including showing the harness in Replace mode. Existing draft text in the input stays.
- By session status: idle, working, unknown, off, error: insert. needs_input: do not insert, notes stay, message like "Answer the agent first". starting, ended, lost: do not insert, notes stay. "Maybe needs input" (Cursor candidate window): warn only. Adding notes works in every status.
- omp: `ompStatus` (`src/main/status/adapters.ts`) maps `tool_approval_requested` to needs_input and nothing returns it to working after approval, so it sticks until `agent_end`. For omp with needs_input also check the screen: an empty input line (`inputEmptyPattern` in `resources/adapters/omp.json`, used by `src/main/orchestration/wake.ts`) means insert anyway (whether the pattern matches while omp works is unverified: check). Better, if omp has an event after approval, fix the status instead (unverified: check). omp raises only approval requests, so other omp dialogs are not detected. A user-created profile with command omp has no hooks and no status: nothing to block on.

Changing diff
- While there is a selection or the note field is open, the content of opened diffs is frozen; the file list and counters keep refreshing; the file holding the selection does not disappear. A changed file shows "Changed, refresh"; pressing it refreshes at once. After adding, cancelling or deselecting, diffs refresh by themselves. The note keeps the code as it was when the chord was pressed.
- Shift+Left/Right in ChangesPanel (`onPanelKey`) collapses / expands all: it must not act while text is selected.

Stale notes
- On expanding the list, after each refresh of a shown file (limited to opened files that have notes) and just before insertion, look for the remembered code in the current file (exact matching): same place = nothing; exactly one other place = line numbers corrected silently; not found or several matches = the note is marked "Code changed" and is still inserted, with "(code changed since this comment)" in the reference. Removed lines are not checked. A commit does not delete notes. A deleted or moved file counts as changed code.

After insertion and restart
- Insertion clears the list; the bar shows "Inserted 5 notes · Restore" until a new note is added. Restore brings back only the list, not the harness input. No history of older reviews. Clear empties everything without confirmation, with the same Restore. The Restore copy lives in memory only.
- The list is per session and survives tab change, session change and app restart, stored in the existing `ui_state` key/value store (no schema change), saved after each add / edit / delete. Unfinished text in an open field survives tab and session change, not a restart. Archiving a session keeps its notes; permanent delete of a session deletes them.
- Notes state lives above ChangesPanel / FilesPanel, which unmount on a side-pane kind change (`src/renderer/projects/ProjectsView.tsx` around 2586).

Markers on commented lines (shared part and Changes here; Files preview views in 059)
- A note icon at the line number of the first commented line and a narrow strip along the whole range. Neither enters the selection or the quote.
- The file header shows the number of its notes; in Changes also when the file is collapsed.
- Pressing a marker expands the list and focuses that note. Several notes on the same line: one icon with a number; pressing it selects all of them in the list.
- Markers are reachable by keyboard; the accessible name has the note number and the beginning of its text.
- A marker disappears when its note is inserted or deleted and returns with Restore. It moves with its code (line numbers corrected by stale matching). A "Code changed" note has no line marker, only the header count with a warning icon.
- Whole-file notes have no line marker, only the header count.

Not in v1: choosing lines by keyboard, JSON key paths, removing single references from a multi-file note.

## Acceptance criteria

- Phase 0 result (per harness: Claude Code, omp) is recorded in the log; multi-line insertion does not submit the prompt.
- In Changes, mouse selection + Cmd+L opens the note field; Enter adds, Cmd/Ctrl+Enter adds and inserts, Shift+Enter inserts a newline, Esc cancels.
- A selection across several files yields one note with several references; no selection yields a whole-file note; an empty note inserts the reference only.
- Paths: a test with a session running in a repository subfolder: a changed file inside that subfolder gives a path relative to it, a changed file elsewhere in the repository gives the absolute path; fixtures use folder names that differ from any hardcoded default.
- Inserted text matches the format above, with correct old/new line numbers from `@@` headers, removed lines marked, long selections shortened, control characters sanitised.
- Insertion never sends Enter, keeps existing draft text, and follows the per-status table (including omp needs_input with an empty input line inserting anyway).
- The list bar shows in Changes and Files panes of a session only; edit, jump to code, delete one / selected / all, Insert selected, Restore after delete, Clear and insertion all behave as specified.
- Diffs freeze during selection / open note field and refresh afterwards; "Changed, refresh" works; Shift+Left/Right does not collapse while text is selected.
- Stale detection marks and annotates notes as specified.
- Notes survive tab change, session change and restart; archive keeps, permanent delete removes them. No schema change.
- Tests cover insertion text building (line numbers, removed lines, shortening, sanitising), status gating, stale matching, and persistence, each failing if the behaviour broke.
- UX: the flow is operable by keyboard except selecting a code fragment (choosing lines by keyboard is not in v1; by keyboard alone a note can be added for the whole file); the note field and list bar are accessible (labels, focus order, visible focus).
- Markers: the first commented line shows a note icon at its line number and the range a narrow strip, neither part of the selection or quote; the file header shows its note count, also when the file is collapsed; pressing a marker expands the list and focuses the note; several notes on one line give one icon with a number that selects them all in the list; markers are keyboard reachable with an accessible name of note number plus the beginning of its text; a marker disappears on insertion or delete, returns with Restore and follows its code; a "Code changed" note and a whole-file note have only the header count (the former with a warning icon).
- Stale check also runs after each refresh of a shown file with notes (opened files only); a test covers it.
- Jump: a note whose file left Changes opens it in the session's Files pane; a deleted or moved file shows "File not found" and opens nothing, in Changes and Files; a multi-file note's reference opens a menu of all its places.
- UX: Cmd+L (Linux Ctrl+Shift+L, handled only with focus in the Changes pane or the popover) with a selection or an open file opens a popover note field anchored at the end of the selection (no selection: at the open file's header) and moves focus to its textarea. The popover does not cover the selection, stays inside the pane, flips above when there is no room below, follows the selection on scroll and resize and sticks to the pane edge when the anchor scrolls out; the textarea is 3 to 8 rows, then scrolls.
- UX: Esc closes the popover, returns focus to the element that was focused when the chord was pressed and keeps the text selection. After Enter the selection is cleared, the popover closes and focus is on the header button of the file that held the selection (the first file header if that file is gone). After Cmd/Ctrl+Enter focus is in the harness; if insertion is blocked the note is still added, the notes stay and the bar shows the reason.
- UX: an empty textarea is valid: Enter and Cmd/Ctrl+Enter add a reference-only note without an error, and the hint shows "Empty note adds the reference only".
- UX: the textarea has the accessible name "Review note"; the popover shows the list of references (path:range, path as in Requirements > Paths) and the hint "Enter add · Cmd/Ctrl+Enter add and insert · Shift+Enter newline · Esc cancel" with platform keys from `src/renderer/ui/shortcutHint.ts`; "Add review note" is in `src/shared/shortcuts.ts` and in the shortcut list.
- UX: the list bar is one line fixed at the bottom of both Changes and session Files, rendered by one shared component, exposed as region "Review notes"; it is absent when there are no notes and nothing to restore. A chevron expands the list upwards, at most 40% of the pane height with own scrolling; the diff keeps at least 120 px. Tab order: chevron, "Insert" ("Insert selected (n)" with a selection), "Clear", "Delete selected (n)" (only with a selection), "Restore" (only when available), then the list as one tab stop with roving tabindex.
- UX: the list is `role="grid"` with `aria-multiselectable`, rows and gridcells (reference, text, trash). Up/Down move between rows, Left/Right between cells, Enter acts on the focused cell (jump / edit inline / delete), Enter on a focused row or double-click edits, Delete deletes the focused or selected rows only with focus in the list and not during inline edit; Cmd/Ctrl+click and Shift+click select. After a delete focus goes to the next row, or to a bar button when the list is empty.
- UX: inline edit: Enter saves, Esc restores the old text, Shift+Enter inserts a newline, empty text is allowed, and focus returns to the edited cell.
- UX: a note row shows number, references, the first line of the text and a trash icon; activating a reference jumps to the code. A multi-file note shows "a.ts:10-12 +1" with the full list in the tooltip and the accessible name; activating it opens a small menu (existing Menu component) listing all places and choosing one jumps there; a single-place reference jumps at once. Long text is cut with an ellipsis, references are cut in the middle, the full text is in a tooltip.
- UX: after insertion the bar shows "Inserted n notes · Restore", after Clear "Cleared n notes · Restore", after a delete "Deleted n notes · Restore", with "1 note" in the singular in every message. The message has no timeout and stays until a new note is added. Restore returns the notes to their positions, moves focus to the first restored row (list expanded) or to Insert, and announces "Restored n note(s)" politely (singular "1 note").
- UX: the trash icon is an icon-only button with an accessible name and a tooltip, deletes without confirmation, and Restore is the undo.
- UX: a note whose code changed shows the text "Code changed" plus a warning icon in its row (not colour only). It can still be inserted, and its reference ends with "(code changed since this comment)". Its jump goes to the old line range when the file exists.
- UX: jumping to a file that is no longer in Changes opens it in the session's Files pane; for a deleted or moved file "File not found" is shown and announced, nothing opens, with the same text in both panes. In a frozen diff the jump scrolls within the frozen content. With no changed files the normal "No changes" state shows and the bar stays.
- UX: when insertion is blocked, the bar shows the message in an `aria-live="polite"` area and keeps the notes: "Answer the agent first" for needs_input, "Session is not ready for input" for starting / ended / lost. For "maybe needs input" the bar shows the warning "Agent may be waiting for input" with a warning icon and the insertion proceeds. After a successful insertion focus is in the harness and the message is announced.
- UX: in a frozen diff, a file that changed shows a "Changed, refresh" button reachable by keyboard; an unchanged file shows nothing.
- UX: the diff shows two narrow line-number gutter columns (old / new) with `user-select: none`, so a mouse selection and the quoted code never contain line numbers.
- UX: a `ui_state` save failure shows the toast "Notes could not be saved" through the existing Toasts and the notes stay in memory.
- UX: markers: a note icon beside the line number of the first commented line and a narrow strip along the range, both distinguishable without colour, outside the selection and the quote; the file header shows the number of its notes, also when collapsed. Pressing a marker expands the list and focuses the note; several notes on one line show one icon with a number, and pressing it selects all of them in the list. Markers are keyboard reachable with an accessible name of note number plus the beginning of its text. A marker disappears on insertion or delete, returns with Restore and moves with its code; a "Code changed" note has no line marker but a header count with a warning icon; a whole-file note has the header count only.
- UX: all new UI text is in `src/renderer/projects/strings.ts` in short plain English, with "Cmd/Ctrl+Enter" written uniformly and platform keys from `shortcutHint`; texts sent to the agent are not translated; only theme tokens are used (no hard-coded colours); focus is visible on every control; interactive targets are at least 24x24 px; icon buttons have names and tooltips.

## Architectural decisions

- Notes core is shared and renderer-level state above the side-pane panels, persisted through `ui_state`; chosen so tab change does not lose notes and no migration is needed.
- Insertion reuses the `insertIntoHarness` route (no Enter), extended to multi-line text only after phase 0 passes: it is the go / no-go for 058 and 059.
- Freezing diffs instead of live-updating protects the user's selection; the note stores the code text at chord time, so stale matching is by exact text.
- Blocking insertion on needs_input protects an open approval dialog; omp needs the screen check because its status never leaves needs_input.
- Source of line numbers is the diff `@@` header; the DTO is extended rather than parsing the text in the view.
- Markers belong to the shared core (058) so Files (059) reuses them; each view supplies where its marker sits. The extra stale check after refresh keeps markers on the right line.
- Jump to a file no longer in Changes reuses the reveal-in-Files route instead of a new viewer.
- Sessions only; workspace/project Files and Changes are out of scope.
- Linux and Cursor live checks are deferred by the user.

## UX/UI decisions

Layout
- Note field: small popover anchored at the end of the selection in the diff (no selection: at the open file's header). Multi-line textarea (3 to 8 rows, then scrolls), list of references (path:range; path relative to the session's folder, absolute when the file is outside it), hint "Enter add · Cmd/Ctrl+Enter add and insert · Shift+Enter newline · Esc cancel" plus "Empty note adds the reference only", platform keys from `src/renderer/ui/shortcutHint.ts`. It does not cover the selection, stays inside the pane, flips above when there is no room, follows the selection on scroll and resize and sticks to the pane edge when the anchor scrolls out.
- List bar: one-line bar fixed at the bottom of Changes and session Files ("3 notes · Insert · Clear"), one shared component. A chevron expands it; the list grows upwards, at most 40% of the pane height, own scrolling; the diff keeps at least 120 px. Hidden when there are no notes and nothing to restore.
- Note row: number, references, first line of the text, trash icon. Pressing the reference jumps to the code. Long text is cut with an ellipsis, references in the middle; full text in a tooltip.
- Diff line numbers: two narrow gutter columns (old / new), `user-select: none`.

States
- After insertion "Inserted n notes · Restore"; after Clear / delete "Cleared n notes · Restore" / "Deleted n notes · Restore"; singular "1 note" everywhere. Stays until a new note is added, no timeout.
- Multi-file note: row shows "a.ts:10-12 +1", full list in tooltip and accessible name. Pressing the reference opens a small menu (existing Menu component) listing all places; a single-place reference jumps at once.
- "Code changed": text plus warning icon in the row, not colour only. It can still be inserted, the reference ends with "(code changed since this comment)". Jump goes to the old line range when the file exists.
- Jump when the file is no longer in Changes: opens it in the session's Files pane. Deleted or moved file: "File not found", announced, nothing opens; same text in both panes.
- Frozen diff: "Changed, refresh" button at a changed file, nothing for an unchanged one; jump scrolls within the frozen content. No changed files: the normal "No changes" state, the bar stays.
- Blocked insertion: message in the bar, aria-live polite: "Answer the agent first" (needs_input), "Session is not ready for input" (starting / ended / lost); notes stay. "Maybe needs input": "Agent may be waiting for input" with a warning icon, insertion proceeds.
- Insertion success: focus to the harness; the message is announced.
- `ui_state` save failure: toast "Notes could not be saved" through the existing Toasts; notes stay in memory.

Interaction and keyboard
- Cmd+L (Linux Ctrl+Shift+L, handled only with focus in the Changes pane or the popover; `KeyL` is unused in `src/shared/shortcuts.ts`) acts when there is a selection or an open file. In `shortcuts.ts` and the shortcut list as "Add review note".
- Focus goes to the textarea. An empty textarea is valid: Enter and Cmd/Ctrl+Enter add a reference-only note, no error.
- After Enter: selection cleared, popover closes, focus on the header button of the file that held the selection (first file header if gone). After Cmd/Ctrl+Enter: focus in the harness; if insertion is blocked the note is added, notes stay and the bar shows the reason. After Esc: focus to the element focused when the chord was pressed, text selection kept.
- Bar Tab order: chevron, Insert ("Insert selected (n)"), Clear, "Delete selected (n)" (only with a selection), Restore (only when available), then the list as one tab stop with roving tabindex.
- List: ARIA grid (not listbox, because a row holds interactive content): `role="grid"`, `aria-multiselectable`, rows, gridcells (reference, text, trash). Up/Down between rows, Left/Right between cells, Enter acts on the cell (jump / edit inline / delete), Enter on a focused row or double-click edits, Delete deletes the focused row or the selected ones, only with focus in the list and not during inline edit. Cmd/Ctrl+click and Shift+click select. After a delete focus goes to the next row, or to a bar button when the list is empty.
- Inline edit: Enter saves, Esc restores the old text, Shift+Enter newline, empty text allowed, focus returns to the edited cell.
- Restore: focus to the first restored row (list expanded) or to Insert; "Restored n note(s)" announced politely.
- Trash: destructive icon-only button, accessible name, tooltip, no confirmation; Restore is the undo.

Markers
- Note icon beside the line number of the first commented line, narrow strip along the range; outside selection and quote; not colour only.
- File header shows the number of its notes, also when collapsed.
- Pressing a marker expands the list and focuses the note; several notes on one line = one icon with a number, pressing it selects all of them in the list.
- Keyboard reachable; accessible name has the note number and the beginning of its text.
- Disappears on insertion or deletion, returns with Restore, moves with its code. A "Code changed" note: no line marker, header count with a warning icon. Whole-file note: header count only.

UI text: `src/renderer/projects/strings.ts` (not `src/renderer/ui/strings.ts`), short plain English (no i18n library), "Cmd/Ctrl+Enter" written uniformly. Texts sent to the agent belong to the format and are not translated.

Accessibility: textarea aria-label "Review note"; icon buttons named with tooltips; bar is a region "Review notes"; visible focus; targets at least 24x24 px; theme tokens only.

Reuse: Button, Icon from `src/renderer/ui`; Tooltip (`src/renderer/ui/Tooltip.tsx:6`), Banner (`src/renderer/ui/Banner.tsx:5`, role `status` for messages), Menu (`src/renderer/ui/Menu.tsx:88`) for the reference menu, Toasts (`src/renderer/ui/Toasts.tsx`); Restore-without-confirmation pattern as in `ArchivedProjectsView.tsx`; platform keys via `withChord` (`src/renderer/ui/shortcutHint.ts`).

Decisions (also in the log)
- D1: popover at the selection — keeps the note next to the code and leaves the diff layout unchanged.
- D2: one shared bar in both panes — one list per session, so Files (059) shows the same state.
- D3: grid list with multi-selection — a row holds interactive cells, which a listbox cannot expose; multi-select supports delete / insert of a subset.
- D4: no delete confirmation, Restore as undo — fast flow; recoverable (deviates from the draft ux-conventions row).
- D5: messages do not time out, aria-live polite — the user may look away; screen readers hear the change.
- D6: line numbers outside the selection — quoted code stays clean.
- D7: strings in `src/renderer/projects/strings.ts` — the project has no i18n library.
- D8: "Code changed" as text plus icon — not colour only.
- D9: empty note is valid and adds the reference only — fast flow, matches the requirements.
- D10: after Enter focus goes to the file header button — the diff body has no stable focus target after the selection is cleared.
- D11: bar Tab order with the list as one tab stop (roving tabindex) — short Tab path, arrows inside.
- D12: inline edit contract (Enter saves, Esc restores, Shift+Enter newline, empty allowed) — same keys as the note field.
- D13: Restore moves focus to the first restored row or Insert and announces politely — keeps keyboard users oriented.
- D14: "Code changed" notes insert with the suffix and jump to the old range — the user's context is not lost.
- D15: multi-file reference opens a Menu of places, not cycling — all places visible at once; single place jumps directly.
- D16: limits: list at most 40% of the pane, diff at least 120 px, textarea 3 to 8 rows — measurable layout bounds.
- D17: singular / plural in every count message — correct text for "1 note".
- D18: Linux chord handled only with focus in the Changes pane or the popover — avoids clashing with terminal Ctrl+Shift+L.
- D19: markers with a two-way link to the list (marker opens the note, count in the header) — navigation both ways, not colour only.
