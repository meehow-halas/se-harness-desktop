# Implementation prompt

## Goal

Close the known gaps of review notes (058 Changes, 059 Files): omp gate, Changes header count button, and the missing shared DOM tests.

## Order

1. Verify with real omp (`--approval-mode=always-ask`, fake `SEHD_HOOK`): which event arrives after a tool approval (`tool_approval_resolved`, `tool_execution_start`?), payload, subagents. Log the result. Decide (b) event, else (a) screen read.
2. omp gate: (b) hook event list `resources/status/omp-hook.ts`, `ompStatus` in `src/main/status/adapters.ts`; tests in `tests/main/statusAdapters.test.ts`, `tests/main/ompHook.test.ts`. Or (a) IPC over `inputLineEmpty` / `omp.json` pattern feeding `ompInputEmpty` in `ChangesPanel.tsx:509` and the Files wiring. DOM gate test per pane.
3. Changes header count as button (`ChangesPanel.tsx` ~1012), mirroring the Files count button; DOM test.
4. DOM tests: multi-file reference menu, popover resize, ProjectsView owner placement, popover anchor at selection start (both panes). Mutation-check each.
5. Follow-up: chip right-click menu (Edit, Delete) in Changes (`ChangesPanel.tsx` DiffBody) and Files (`FilePreviewer.tsx` MarkLayer) via `src/renderer/notes/noteChipMenu.tsx`; footer Edit icon next to trash in `src/renderer/notes/ReviewNotesBar.tsx`; shared footer expanded state (`src/renderer/notes/footerExpanded.ts`, ui_state `review.footerExpanded`, default collapsed). Edit opens the first note of the chip; Delete = footer delete (with Restore). Replace the in-row `NoteTextArea` edit in `ReviewNotesBar.tsx` with the editor from the UX/UI section; reuse the note state and the save/cancel operations; do not change the chip menu items, the shared footer state or the omp/header work. Tests in `tests/renderer/changesNotes.dom.test.ts`, `filesNotesMarks.dom.test.ts`, `filesNotes.dom.test.ts`.
6. Shortcut list group "Review notes" (`src/shared/shortcuts.ts`) and palette action "Show review notes" (`src/renderer/projects/ProjectsView.tsx`, `src/renderer/notes/footerExpanded.ts`); CSS fixes in `src/renderer/styles/sessions.css` (`.changes-diff__marker` overflow) and `base.css` (`.menu__item` radius). Footer Edit button name "Edit note N". Version 0.18.0 (minor), CHANGELOG by the Reviewer. Also footer row CSS (`sessions.css`: focus ring inside the row, list padding and max-height, editing-row radius) and the icon-only changed marker in `ReviewNotesBar.tsx`.
7. Close review round 1: add the `edit` icon to the icon set in `tests/renderer/criteria.dom.test.ts:275`; DOM tests for editor placement (viewport, 320 px pane clamp, 8 px above footer, re-placement on resize and footer expand/collapse, footer and row rects unchanged); DOM test that palette "Show review notes" expands the footer.

## New dependencies

None.

## Existing code to reuse

- `insertGate` (`src/shared/reviewNotes.ts`), `inputLineEmpty` (`src/main/orchestration/wake.ts`), `tests/main/ompHook.test.ts`, `tests/renderer/reviewNotesPersistence.dom.test.ts`, `tests/renderer/changesNotes.dom.test.ts`, the 059 Files count button.

## What not to change

- Palette actions "Add review note" and "Insert review notes" (deferred); the UX rule files; 058 / 059 behaviour beyond the above; Claude Code status mapping; spec files of 058 and 059; the D9 outline of the editing row (kept by the user); the rule files in `.claude/rules/`.
