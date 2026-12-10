---
id: 047-feature-new-session-row-layout
title: New sessions fill canvas rows of N tiles
status: todo
type: feature
depends: []
relates: []
tracker:
ui: true
---

# New sessions fill canvas rows of N tiles

## Abstract

On the project canvas a workspace frame lays its session tiles in a grid whose column count follows the frame width. A new workspace frame is one column wide (`NEW_FRAME_COLUMNS`), so every new session lands under the previous one and the frame becomes a tall column. New sessions should instead fill the first row left to right up to N tiles, and only then start a second row. N is a user setting (default 3). For engineers who run many parallel sessions per workspace.

## Requirements

- Setting "Session tiles per row" (N) in Settings > General, integer, default 3, range 1..6 (a value outside it is clamped or rejected like the max-children field). N = 1 keeps today's behaviour. Stored through the existing app settings store.
- Creating a session in a workspace whose frame is a single, completely filled row (tile count == frame columns) and columns < N widens the frame by one column, so the new tile sits right of the previous one in that row. This also applies to a new workspace with no sessions (first session keeps 1 column, the next ones widen up to N).
- A frame that already has more than one row, or whose columns >= N, is never widened by a new session: the tile follows the normal grid order (next free cell, new row when the last row is full). Example: 4 sessions in 2 rows of 2 get the 5th tile in row 3, not as a 3rd tile of row 2.
- A frame whose width the user resized by hand (columns != tile count while in one row, or any multi-row frame) is respected: no automatic widening.
- Widening never overlaps a neighbouring frame. When the wider frame would overlap one, the frame is not widened and the tile takes the normal grid cell (next row). No other frame is moved sideways; existing vertical push-down rules stay.
- Closed/archived sessions leave no tile, so they do not count: a row emptied by a close is a row with fewer tiles; the rule above is evaluated on the tiles present at creation time. Existing frames are not re-laid out when N changes or a session closes.
- Dragged (reordered) tiles: the rules look only at tile count and frame columns, not at the tile order. A dragged tile keeps its position; the new session is appended in grid order.
- Changing N applies to sessions created afterwards only; stored frames keep their geometry.
- Sessions created by an agent (orchestration child sessions) follow the same rule as user-created ones.

## Acceptance criteria

- Empty workspace, N=3: creating sessions 1, 2, 3 gives one row of 3 tiles in a 3-column frame; session 4 starts row 2 (frame not widened).
- N=2: the third session starts row 2; N=1: every session starts its own row (current behaviour).
- Workspace with 4 sessions in a 2x2 frame, N=3: session 5 is placed in row 3 and the frame keeps 2 columns.
- Frame with 2 tiles in a 2-column frame beside a frame that blocks a 3rd column: session 3 goes to row 2, the neighbour is unmoved.
- A hand-resized frame (e.g. 1 tile in a 2-column frame) is not auto-widened.
- The setting persists across restarts, rejects or clamps values outside 1..6, and a changed N affects only later sessions.
- The pure placement decision is unit tested with inputs varying N, tile count, columns and neighbours; the setting field has a test like the max-children one.
- Layout stays within snap/gap geometry (`src/shared/canvasLayout.ts`); no overlapping frames after creation.
- UX: Settings > General shows a labelled number field "Session tiles per row" with a hint that states the range 1..6, the default 3 and that it applies to new sessions only.
- UX: Entering a value outside 1..6 or an empty value and leaving the field (blur or Enter) keeps the last saved value, shows an inline error next to the field linked to it (`aria-describedby`), and does not clamp the entered value silently.
- UX: Pressing Enter or leaving the field with a valid value saves it without a separate Save button; the error clears on the next edit.
- UX: The field is reachable and operable by keyboard alone (Tab, arrow keys step the value, Enter saves) and has a visible focus style.
- UX: When a frame cannot be widened because a neighbour blocks it, the new tile appears in the next row with no message, toast or dialog.
- UX: The field label, hint and error text go through the project's existing settings text pattern and use the same wording style as "Max child sessions per orchestrator".

## Architectural decisions

- Rows are not a stored concept: a frame's rows are `ceil(tiles / columns)` with `columns = columnsFor(width)`. The feature therefore decides only whether to widen the frame on session creation. Alternative (storing per-tile positions) rejected as a data-model change for no gain.
- The decision is a pure function in `src/shared/canvasLayout.ts` (frame, tile count, N, other frames -> new width or unchanged), used by the main process where sessions are created and frames are fitted (`fitFrames` flow in `src/main/projects/ipc.ts`, `src/main/projects/projectStore.ts`), so agent-created sessions get it too and the renderer only displays the stored geometry.
- "Single full row" is the detector of an untouched auto layout; it needs no extra flag and respects manual resizing.
- Setting key follows the existing settings pattern next to max-children in `src/renderer/settings/GeneralView.tsx`; N is read in main from the settings store at creation time.
- Assumptions (backlog open questions): default N=3 as stated in the backlog; setting in Settings > General; incomplete rows are not back-filled; closed sessions and dragged tiles do not trigger re-layout.

## UX/UI decisions

- Reuse the `NumberField` and card pattern used by "Max child sessions per orchestrator" in `src/renderer/settings/GeneralView.tsx`; put the new field in its own card titled "Canvas" (heading with `aria-labelledby`) so it is not mixed with agent orchestration. Reason: consistent with the sibling setting and keeps topics grouped.
- Save on blur or Enter; the validation and serial-save flow mirrors the max-children one (`planMaxChildrenSave`-style plan, error next to the field, last saved value kept). Reason: one behaviour for numeric settings.
- Out-of-range or empty input is rejected with an inline error, not clamped (user decision Q3). Error text states the allowed range, e.g. "Enter a whole number from 1 to 6." Reason: the user sees what was refused; clamping would silently store a different value. The requirement's "clamped or rejected" is resolved to "rejected".
- Hint text: "How many session tiles fill a row before a new row starts. 1 to 6, default 3. Applies to new sessions only." Reason: states range and that existing frames are not re-laid out (no surprise on the canvas).
- States: the field is part of the General view's existing loading (skeleton) and error (banner with Retry) states; no new empty state is needed because the setting always has a default.
- Canvas feedback: widening blocked by a neighbour is silent; the tile simply lands in the next row (user decision Q4). Reason: the fallback is valid layout, not an error; a message would be noise.
- Accessibility: visible label bound to the control, error linked via `aria-describedby`, error not conveyed by colour alone (text present), design tokens only for colours, no new hardcoded colours, focus outline kept.
- No new canvas controls: the effect shows only as tile placement; no row guides, drag handles or animations are added.
