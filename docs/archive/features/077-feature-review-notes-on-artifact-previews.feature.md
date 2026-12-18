---
id: 077-feature-review-notes-on-artifact-previews
title: Review notes on artifact previews
status: done
type: feature
depends: [075-feature-artifacts-tab-tree-preview-drag-to-harness-context-toggle]
relates: [074-feature-artifacts-scoped-markdown-store-and-sehd-artifact-commands, 076-feature-artifacts-as-agent-context-start-instruction-and-injection, 058-feature-session-review-notes-changes, 059-feature-session-review-notes-files]
tracker:
ui: true
---

# Review notes on artifact previews

## Abstract

The user reviews what an agent wrote into an artifact the same way as code in Changes and Files: select a fragment, write a note, and send the numbered notes to the agent. This task brings the 058/059 review notes to the Artifacts tab preview, with notes that point at an artifact reference instead of a disk path, so the agent can revise the artifact on request.

## Requirements

- In a session's Artifacts preview, the user selects a fragment of a markdown artifact and adds a note, as in Files (059).
- Notes are inserted into the harness through the same gate and numbered format as 058/059, never with Enter.
- A note on an artifact references it as `artifact:/<path>` with its line range, not a disk path.
- Stale check against the artifact's current content in the store: same place, moved (new line range), or changed, as 058 does for code.
- Notes behave like 058/059 notes for listing, removing and the inserted marker.
- Same harness rule as 075: where drag is disabled, inserting notes is disabled with the reason.

## Acceptance criteria

- A note on an artifact fragment inserts text with `artifact:/<path>` and its lines, numbered with the other notes, without Enter.
- After an agent changes the artifact, the note shows as moved or changed per the 058 rules.
- The 058 status gate blocks insertion in the same states.
- Notes in Changes and Files behave as before.
- UX: Cmd+L (macOS) / Ctrl+Shift+L (Linux) with a selection in the Artifacts preview opens the note popover with reference `artifact:/<path>:start-end (block)` (formatted Markdown; block as in D2, e.g. a selection from the middle of a paragraph on lines 4-6 to a heading on line 8 gives `:4-8 (block)`, a selection inside one table cell of a table on lines 10-14 gives `:10-14 (block)`) or `artifact:/<path>:start-end` (Source/Raw) and the quote; without a selection with an open artifact it adds a whole-artifact note `artifact:/<path>`.
- UX: With no open artifact, while the preview is loading or in a read error, for a removed artifact, or with a selection not entirely inside the preview region, the chord does nothing and shows no message.
- UX: An artifact note appears in the same "Review notes" list and bar as Changes/Files notes, with the same numbering, deletion and Restore.
- UX: Text inserted into the harness contains `artifact:/<path>` with no disk path and does not send Enter.
- UX: A changed artifact text range shows as moved (new range in row and marker) or as "Artifact text changed" with a warning icon, not colour only; this applies to notes made in Source/Raw and to notes made in formatted Markdown.
- UX: With a selection or open field a changed artifact shows "Changed, refresh" (role=status, keyboard-reachable); pressing it keeps the typed text and the quote.
- UX: A removed artifact shows "This artifact was removed." and its notes stay in the list.
- UX: The preview header shows a "n review notes" button with the count for the current artifact; the marker of the range's first line is keyboard-reachable and has the name "Note <n>: <first 40 characters of the text>" (ellipsis when cut; an empty note gives "Note <n>").
- UX: Jump from the list opens and selects the artifact in the Artifacts tab, opens the view by the D5 rule (a formatted Markdown note in formatted Markdown, a Source/Raw note in Source/Raw), scrolls and highlights the range for 2 s (outline + tint), focus in the preview region.
- UX: Jump to a removed artifact gives "Artifact not found" (announced) and nothing opens.
- UX: In a Cursor Agent / custom-profile session notes can be added and Insert is disabled with the reason "References need Claude Code or omp." as a tooltip and aria-describedby when the button is focused; the "Answer the agent first" / "Session is not ready for input" blocks work as in 058.
- UX: In Changes and Files the shortcut, popover, bar and texts work unchanged.

## Architectural decisions

- Separate task after the tab (Q5 follow-up): the tab ships first; notes reuse the proven 058/059 mechanism with a new reference kind.
- Stale matching reads the store, not the disk: artifacts have no disk file.
- Do not change how notes work in Changes and Files.
- Version bump: minor proposed at implementation time for user approval; one bump and CHANGELOG entry for the unreleased set (074–078).

## UX/UI decisions

Evidence: 058 and 059 are docs/archive/features/058-*, 059-*; code: src/shared/reviewNotes.ts, src/renderer/notes/* (NoteComposer, ReviewNotesBar), src/renderer/files/FilePreviewer.tsx, src/renderer/files/markdownPreview.ts, src/shared/shortcuts.ts.

Reuses 058 (popover, "Review notes" bar, grid list, messages, empty-note rules, reference menu, markers), 059 (freeze, jump, header counter, focus rules) and 075 (FilePreviewer/markdownPreview, harness banner, "This artifact was removed.") without redefining them.

- D1: Shortcut Cmd+L (Linux Ctrl+Shift+L), action "Add review note", works with a selection or an open artifact in the Artifacts tab preview of a session. Same session notes bar as Changes/Files, one list per session. Applies to artifacts of every scope shown in the tab. The chord does nothing and shows no message (as 059) when no artifact is open (empty tab or only a folder selected), the preview is loading or in a read error, the artifact was removed, or the selection is not entirely inside the preview region. An open empty artifact allows a whole-artifact note. `<path>` is the string 075 "Copy reference" gives for the node, whatever the scope; the scope's display name never changes it.
- D2: References in popover, list and inserted text: formatted Markdown `artifact:/<path>:start-end (block)` (see the block rule below) plus quote; Source/Raw `artifact:/<path>:start-end` plus quote; whole-artifact note `artifact:/<path>`. No disk path. Block = one markdown-it block with a line map: paragraph, heading, list item, table (whole), code fence (whole, with fence lines), blockquote paragraph. A selection that cuts through a block includes the whole block; start-end runs from the first selected block's first line to the last selected block's last line. Examples: selection from the middle of a paragraph (lines 4-6) to a heading (line 8) gives 4-8; a selection inside one table cell (table lines 10-14) gives 10-14; a selection inside a code fence (lines 20-30 with fences) gives 20-30; one list item (lines 12-13) gives 12-13. `(block)` is literal text in the reference, not a state suffix.
- D3: State "Artifact text changed" (warning icon + text, not colour only) instead of "Code changed"; the ` (code changed since this comment)` suffix of the inserted text is unchanged (shared with Changes/Files). Same / moved / changed come from `checkStale` (`src/shared/reviewNotes.ts:135`): exact quote lines found at the same place = same, at exactly one other place = moved, otherwise changed. Applies to Source/Raw notes and to formatted Markdown notes (their quote is the source text of their block line range, stored at creation). Moved: range in row and marker update silently.
- D4: Freeze as 059: with a selection or open field the preview does not refresh; a changed artifact shows "Changed, refresh" (role=status, keyboard-reachable). "Changed, refresh" pressed with an open field keeps the typed text and the remembered quote and reference, clears the selection and shows the new content; Esc (cancel) unfreezes and refreshes by itself. Reference and stale check run again at Insert. Removed: preview "This artifact was removed." (075 D7), notes stay.
- D5: Jump from the list opens the Artifacts tab, selects the artifact, scrolls and highlights 2 s (outline + tint), focus in the preview region. View rule: a note made in formatted Markdown opens in formatted Markdown, a note made in Source/Raw opens in Source/Raw (its RefKind markdown or lines). Whole-artifact and "Artifact text changed" notes place nowhere: only the artifact opens and focus goes to the preview region. Removed artifact: "Artifact not found" (announced), nothing opens.
- D6: Markers and "n review notes" counter in the preview header as 059 (marker in the character cell of the range's first line, 2 px bar, note numbers, not colour only, keyboard-reachable). Whole-artifact and "Artifact text changed" notes: counter only. Marker name: "Note <n>: <first 40 characters of the text>", with an ellipsis when cut; an empty note gives "Note <n>".
- D7: Harness without references (Cursor Agent, custom profile; same condition as 075 D9): notes can be added, Insert (and Cmd/Ctrl+Enter) disabled with the reason "References need Claude Code or omp." (the reason shows as a tooltip and is linked by aria-describedby when the button is focused); the 075 banner stays. Other 058 gate blocks unchanged: "Answer the agent first", "Session is not ready for input", "Agent may be waiting for input".
- D8: Inserting never presses Enter; after Cmd/Ctrl+Enter focus in the harness, after Enter in the popover focus in the preview region, Esc in the open popover keeps the selection and returns focus to the preview region (as 059). Keyboard-only fragment selection out of scope for v1; whole-artifact note works with keyboard only.
- D9: The tab stays read-only: notes neither create nor change artifacts, no new edit controls (075 D10).
- D10: Strings in `src/renderer/projects/strings.ts`, English; only existing tokens and components (Popover/NoteComposer, ReviewNotesBar, Menu, Tooltip, Toasts).
