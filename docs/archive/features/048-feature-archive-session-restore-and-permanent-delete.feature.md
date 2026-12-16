---
id: 048-feature-archive-session-restore-and-permanent-delete
title: "Archive session: restore and permanent delete"
status: done
type: feature
depends: []
relates: []
tracker:
ui: true
---

# Archive session: restore and permanent delete

## Abstract

"Delete session" already moves a session to the archive (014) but is named as a deletion and cannot be undone. Rename it to "Archive session" and make it reversible: an archived session can be restored from the Archive tab in project details, or deleted permanently from there. On the session screen the action gets a shortcut with a confirmation dialog. For engineers who archive sessions by mistake or want to clear the archive.

## Requirements

- Rename "Delete session" to "Archive session" everywhere the user sees it: session menu items (tile and sidebar), dialog title, dialog button, progress and error text, status announcements, palette entries, docs/guide text that names it. Behaviour of the action itself does not change (a running session is stopped first, cost history and stored output are kept).
- The archive confirmation dialog no longer says the session cannot be restored; it says it can be restored from the project's Archive tab. The confirm button is not destructive-styled (reversible), as for Archive project (019).
- Archived sessions list: the existing Archive tab in project details (no new view). Each archived session row gets two actions: **Restore** and **Delete permanently**.
- Restore: no confirmation. The session returns to its workspace in the tree and on the canvas, in its ended (read-only) state; its output and cost history are intact. If its workspace is archived, the session is not restorable on its own: Restore is unavailable for it (the workspace restore brings it back with the workspace, as today). Restoring into a workspace at its session limit (045) must not be blocked or archive another session; the session limit counts live sessions only, so behaviour follows the existing limit rules (assumption, see decisions).
- Delete permanently: confirmation dialog in the style of 028 (explicit irreversible wording, Cancel has the initial focus, destructive button). It removes the session, its stored output and its cost rows from the database; it cannot be restored afterwards. Only an archived session can be deleted permanently.
- Shortcut on the session screen: Cmd+Shift+W (macOS), Ctrl+Shift+W (Linux) opens the same confirmation dialog as the menu item for the open session. The shortcut appears in the shortcut list (018) and next to the menu item as a hint. It does nothing outside a session screen.
- Shortcut change: Cmd+Shift+W no longer means "back to canvas". `backToCanvas` becomes Cmd+W (macOS, shift not allowed) and Ctrl+W (Linux; assumption by pattern Cmd to Ctrl, see decisions). Terminal chord handling in `src/renderer/terminal/chords.ts` must match, so the keys never reach the harness.
- The new session archive/restore/delete notifies the renderer like other session changes (`sessions:changed`) so the tree, canvas, archive tab and counts refresh.

## Acceptance criteria

- No user-visible text says "Delete session"; the menu, dialog and button say "Archive session".
- Archiving a session moves it to the Archive tab; Restore there returns it to its workspace in the tree and canvas with output and cost history intact.
- An archived session in an archived workspace has no Restore action.
- Delete permanently asks for confirmation, then the session, its stored output and its cost rows are gone from the database and the Archive tab; cancel changes nothing; a failure shows an error and leaves the session archived.
- Cmd+Shift+W / Ctrl+Shift+W on a session screen opens the archive confirmation; confirming archives the session; Cancel closes it with no change. Cmd+W on macOS returns to the canvas; Cmd+Shift+W no longer does.
- Linux: Ctrl+W returns to the canvas, Ctrl+Shift+W opens the archive dialog.
- The shortcut table (`src/shared/shortcuts.ts`) has a test for the new and changed bindings on both platforms, including that the old backToCanvas chord no longer matches it.
- Main-side tests: restore of a session (state, workspace, rejection for an archived workspace) and permanent delete (rows removed, rejection for a non-archived session).
- UX: the Archive tab rows expose Restore and Delete permanently as labelled buttons with accessible names containing the session name; the permanent-delete dialog is keyboard operable with Cancel focused first and announces its result.
- UX: each archived session row in the Archive tab has an icon-only Restore button and an icon-only red Delete permanently button, each with a tooltip and an accessible name containing the session name; rows of non-archived (ended) sessions have neither.
- UX: a session in an archived workspace shows Delete permanently but no Restore button.
- UX: Restore runs without a dialog; on success the row disappears and a status message names the session; on failure an alert with the reason and "Try again" shows and the row stays.
- UX: the Delete permanently dialog names the session, says that the output and cost history are removed and that this cannot be undone, has Cancel focused on open, and the confirm button is destructive-styled.
- UX: while a restore or delete request is in flight, its buttons are disabled and `aria-busy` (no double submit); after a successful delete, focus is on the project details heading and a status message is announced.
- UX: the archive dialog title and button read "Archive session", the body mentions restoring from the Archive tab, the confirm button is not destructive-styled, and Cancel has the initial focus.
- UX: the Archive tab empty text and date label say "archived", not "deleted", for sessions.
- UX: the session menu item "Archive session" shows the Cmd+Shift+W (Ctrl+Shift+W on Linux) hint, and the shortcut list has the Archive session entry and the new Back to canvas chord.

## Architectural decisions

- The list stays in the project details Archive tab: it already has grouping, filter, stored-output viewer and workspace restore/delete (019, 028); a new view would duplicate it.
- Session restore and permanent delete follow the existing workspace restore (`src/main/projects/archiveRestore.ts`) and hard delete (`src/main/projects/workspaceHardDelete.ts`) patterns and IPC shape in `src/shared/api.ts`; permanent delete is limited to archived sessions so a live session is never removed.
- Shortcut conflict resolved by the user: Cmd+Shift+W / Ctrl+Shift+W moves from `backToCanvas` to archive session.
- Assumption (Q1, architect): Linux `backToCanvas` becomes Ctrl+W by the Cmd to Ctrl pattern. Risk: plain Ctrl+W is "delete word" in shells and editors, and `chords.ts` states plain Ctrl+letter on Linux is a terminal control code. Recommendation: the Implementer implements as instructed, but the Reviewer/user should confirm; a safer alternative is a different Linux chord for backToCanvas.
- Assumption (Q2, architect): restoring a session does not count against or trigger the session limit (045), which counts live sessions.

## UX/UI decisions

- D1: Archive tab session rows get a last column "Actions" (visually-hidden header) in the existing `DataTable` (`ProjectDetailsView.tsx` ~l.395) with two icon-only compact buttons: Restore (icon `restore`) and Delete permanently (icon `trash`, `destructive`). Shown only on rows with `s.archived`. Matches the workspace row buttons and the red icon-only destructive pattern with tooltip and confirmation. (ux-conventions)
- D2: Accessible names and tooltips include the session name. Restore: `aria-label="Restore session <name>"`, title "Restore session". Delete: `aria-label="Delete session <name> permanently"`, title "Delete permanently". A bare "Restore" cannot be told apart across rows.
- D3: Restore is not rendered for a session whose workspace is archived (`g.workspaceArchived`); the workspace Restore in the group row covers it. Delete permanently is still shown there (Q4).
- D4: Restore has no confirmation. In flight: button disabled, `aria-busy`, title "Restoring…". Success: the row leaves the list (reload via `sessions:changed`), focus moves to the workspace group toggle, polite status `Session "<name>" restored to <workspace>.`. Failure: `Banner tone="error" role="alert"` above the table with the reason and "Try again"; the row stays.
- D5: Permanent-delete dialog modeled on `DeleteArchivedWorkspaceDialog` (new `DeleteArchivedSessionDialog` in `SessionDialogs.tsx`). Title `Delete session "<name>" permanently?`. Body: deletes the session, its stored output and its cost history; cannot be undone (text in `strings.ts`). Cancel has the initial focus (`dialog-cancel`); the confirm button is destructive "Delete permanently". No count loading (one session). While deleting both buttons are disabled, confirm has `aria-busy`, Modal busy. Failure: inline `role="alert"` Banner, the session stays archived. Esc and Cancel close with no change.
- D6: After a successful delete: close the dialog, focus the page heading (as for workspace delete), reload the list, status `Session "<name>" deleted permanently.` The trigger row is gone, so focus must not be lost.
- D7: Archive confirmation dialog (menu and Cmd+Shift+W): title `Archive session "<name>"?`; body says a running session is stopped first, output and cost history are kept, and it can be restored from the project's Archive tab. Confirm "Archive session" with default (non-destructive) styling, Cancel has the initial focus. Progress "Archiving…", error "Could not archive the session. <reason>".
- D8: Archive tab wording: empty state "Nothing archived yet. Archived sessions and workspaces appear here with their output."; the date label of an archived session changes from "deleted" to "archived" (`archiveDateOf` ~l.43-44 and the "deleted"-only branch ~l.411); the status announcement after archiving says "Session archived". No user-visible "deleted" for a reversible action.
- D9: Shortcut UX: Cmd+Shift+W / Ctrl+Shift+W appears as a hint on the menu item (`shortcutHint.ts`) and in the shortcut list (018) as "Archive session"; `backToCanvas` shows its new chord there. It opens the dialog only on a session screen and does nothing while another dialog is open (no stacking). After Cancel focus returns to where it was.
- D10: Reuse `Button` (`iconOnly`, `compact`, `destructive`), `Icon` (`restore`, `trash`), `Modal`, `Banner`, the `archive-restore` class and existing tokens. No new colours or components.
