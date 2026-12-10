---
id: 049-feature-session-archive-navigation
title: "After archiving the open session, move to the previous session or the canvas"
status: done
type: feature
depends: [048-feature-archive-session-restore-and-permanent-delete]
relates: []
tracker:
ui: true
---

# After archiving the open session, move to the previous session or the canvas

## Abstract

Today, when the open session is archived (014), the screen leaves the session view and shows the canvas (`ProjectsView.tsx` `DeleteSessionDialog` `onDeleted` sets the open session to null). With the Cmd+Shift+W / Ctrl+Shift+W archive shortcut (048) an engineer archives sessions one after another from the session screen, so each archive should land on the neighbouring session instead of dropping back to the canvas. If the workspace has no other session, the screen shows the project canvas.

## Requirements

- Scope: archiving the session that is open on the session screen and confirming the archive dialog (opened by the shortcut or the menu item; both use the same dialog). Archiving a session that is not the open one changes no navigation.
- The shortcut keeps the confirmation dialog (048): the navigation happens only after the user confirms and the archive succeeds. Cancel or a failure leaves the open session as it is.
- "Previous" means the session directly before the archived one in its workspace's session list order (the order the workspace shows its sessions: canvas tiles and sidebar tree). When the archived session was the first, the next one in that list is used. Only live, non-archived sessions of the same workspace count; sessions of other workspaces are never chosen.
- Landing on the target opens it as if the user had picked it (same open path as picking it in the tree); no new "last viewed" history is kept.
- When the workspace has no other session, the screen leaves the session view and shows the project canvas, as it does today.
- The existing toast / status announcement ("moved to the archive") is kept. The 014 focus rule for the canvas path is kept; when a session opens, focus follows the session view's normal initial focus.

## Acceptance criteria

- Workspace with sessions A, B, C, B open: confirming archive of B opens A; C remains in the list.
- A open (first), confirming archive opens B (the next one, since there is no previous).
- The only session in a workspace open: confirming archive shows the project canvas.
- Sessions in another workspace of the same project are never opened by this navigation.
- Cancel in the archive dialog, or an archive failure, keeps the same session open.
- Archiving a session other than the open one (from the tree or a tile menu) does not change the open view.
- A unit test covers the target-picking logic (previous, first-falls-back-to-next, none, other workspace excluded, archived/ended handling follows what the workspace list shows).
- UX: after the archive confirms, the newly shown session is announced to assistive technology (status message names the archived session and the session now shown, or the canvas), and keyboard focus is inside the new view, never lost on a removed element.
- UX: after a confirmed archive of the open session, the status region shows `"<archived>" moved to the archive. Showing "<target>".` with a neighbour, or `"<archived>" moved to the archive. Showing the project canvas.` without one.
- UX: after navigation to a neighbour session, `document.activeElement` is inside the opened session view (not `body`, not a detached element).
- UX: after navigation to the canvas, focus follows the 014 rule (next tile, else previous, else workspace frame).
- UX: the "moved to the archive" toast is still shown once, with its details action.
- UX: cancelling the archive dialog leaves the status region unchanged and returns focus to where it was before the dialog opened.

## Architectural decisions

- Q1 (architect, resolved from code): "previous" = previous in list order, not last viewed. The app keeps no view history, the neighbour rule matches the existing focus rule after archive (014: next, else previous) and the `previousSession` / `nextSession` cycle (`cycleSessionTarget`), and it is deterministic. Last-viewed would add new state for little gain.
- Q2 (architect, resolved from code and 048): the shortcut still asks for confirmation. 048 specifies that Cmd+Shift+W opens the same confirmation dialog as the menu; the archive is reversible (048), so no confirmation-free path is added.
- Q3 (architect): navigation applies to any confirmed archive of the open session, not only the shortcut, since both go through one dialog and one result handler; two behaviours would surprise.
- Depends on 048: the shortcut, the renamed dialog and restore are delivered there. This task changes only what happens after the dialog's success.

## UX/UI decisions

- D1 Status announcement: one message in the existing visually-hidden `role=status` polite region (`ProjectsView.tsx:2651`, `setAnnouncement`): `"B" moved to the archive. Showing "A".` or `... Showing the project canvas.` One region, one message, so a screen reader hears the archive and the landing together.
- D2 The toast keeps its current text and details action; no new toast content, so the existing pattern stays recognisable.
- D3 Session target: no explicit focus call; focus follows the session view's normal initial focus. The 014 tile-focus code (`ProjectsView.tsx:2841-2847`) must not run when a target session opens, or it would steal focus from the session view.
- D4 Canvas target keeps the 014 rule (next tile, else previous, else workspace frame).
- D5 The dialog closes first, then navigation happens; focus never stays on or returns to the removed dialog or the archived session element.
- D6 No extra visual cue, transition or banner on landing; the status message and toast are enough.
