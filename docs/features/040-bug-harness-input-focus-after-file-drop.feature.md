---
id: 040-bug-harness-input-focus-after-file-drop
title: Focus stays in the harness input after dropping a file from Files
status: todo
type: bug
depends: []
relates: []
tracker:
ui: true
---

# Focus stays in the harness input after dropping a file from Files

## Abstract

Dragging a file from the session Files panel onto the harness (Split view) inserts its path into the harness input, but focus is not moved there. The user must click the input before typing. After a drop the caret must be in the harness input, as it is after "Insert path into session".

## Requirements

- Steps to reproduce: open a session in Split view, drag a file row from the Files panel onto the harness pane, drop.
- Expected: the path is inserted and the keyboard focus is in the harness input (the user can type at once).
- Actual: the path is inserted, but focus stays on the dragged Files row (or another element), not in the harness input. Exact focused element: unknown.
- Environment: desktop app, session Split view, macOS; other platforms unknown.
- After a drop with a Files drag, focus goes to the harness terminal input.
- A drop that is ignored (OS file drop, or a drag without the Files type) does not change focus.
- Inserted text and drop-target highlight behave as before.

## Acceptance criteria

- After dropping one or several files from Files onto the harness, the cursor is in the harness input and typing goes there.
- Focus does not move to any other element (Files row, shell pane, body).
- Dropping an OS file or an unrelated drag does not steal focus and does not insert text.
- A test covers the drop handler: focus is requested on the harness terminal after a valid Files drop, and not after an ignored drop.
- UX: After a valid Files drop (one or several files), document.activeElement is inside the harness terminal input on the next frame, and a typed character appears there.
- UX: After the drop, the Files row and the shell pane are not focused.
- UX: After an ignored drop (OS file, or drag without the Files type), focus stays on the element focused before the drop, and no text is inserted.
- UX: The drop-target highlight disappears on drop, whether valid or ignored.

## Architectural decisions

- Reuse the focus approach of the existing insert-into-harness action (focus the harness terminal after paste, deferred one frame so it wins over the browser's post-drop focus handling). Same behaviour for both entry points, no new mechanism.
- Scope is the drop handler only; no change to drag source, insert text format or layout.

## UX/UI decisions

- D1: After a valid Files drop, focus goes to the harness terminal input, deferred one frame via requestAnimationFrame (same as "Insert path into session", src/renderer/projects/ProjectsView.tsx:703) — one behaviour for both entry points; the deferral wins over the browser's post-drop focus handling.
- D2: An ignored drop (OS file drop, or no Files drag type) does not change focus and gives no feedback — nothing was inserted, so there is nothing to continue typing into.
- D3: The drop-target highlight is cleared on drop as before (setHarnessDropActive(false)); no outline is added or removed — the requirement keeps highlight behaviour unchanged.
- D4: No new announcement or i18n string; the text is inserted without Enter — focus move is the only change, the user confirms the command.
- D5: Focus goes only to the harness terminal, never to the Files row, shell pane or body; no tabindex change — keeps keyboard order intact.
