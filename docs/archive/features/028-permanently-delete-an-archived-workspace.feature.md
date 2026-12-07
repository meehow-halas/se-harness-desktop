---
id: 028-permanently-delete-an-archived-workspace
title: Permanently delete an archived workspace
status: done
type: feature
depends: []
relates: [014-session-archive, 019-archive-and-restore-projects-and-workspaces, 015-cost-presentation]
tracker:
ui: true
---

# Permanently delete an archived workspace

## Abstract

Users create workspaces for a quick test and later want them gone for good. Today "Delete workspace…" only moves a workspace to the archive (014), where it stays in the project's Archive list, can be restored (019) and keeps its cost history. This feature adds a permanent delete for an archived workspace, so after it the workspace, its sessions, their stored output and its cost history no longer appear anywhere in the app.

## Requirements

- "Delete workspace…" stays a soft delete into the archive (014, 019); its behaviour and texts do not change.
- In the project details Archive list, the heading of an archived-workspace group gets "Delete permanently…" next to "Restore". It is offered only for an archived workspace.
- "Delete permanently…" opens a confirmation dialog that shows the workspace name and the number of its sessions (including archived ones) and says the action cannot be undone. No typing of the name is required.
- On confirmation the app removes, in one transaction, the workspace and every row of its sessions: sessions, stored output, thumbnails, turns, orchestration links on either side, and all usage records of the workspace. Project cost totals drop by the removed amount.
- The backend refuses a workspace that does not exist or is not archived, and a workspace with a running session; in each case nothing is removed and the reason is returned.
- A failure removes nothing (rollback) and is shown in the dialog with "Try again"; the workspace stays in the list.
- After success the workspace is absent from the tree, canvas, Archive list, global search, cost totals and breakdown, unread markers, badge and tray; per-session in-memory state of its sessions is dropped (as for project hard delete).
- No file on disk is touched: the workspace `directory` and Cursor `.cursor/hooks.json` stay unchanged.
- Other workspaces of the same project, their sessions and their cost records are unchanged.

## Acceptance criteria

- After a permanent delete, no row referring to the workspace or its sessions remains in `workspaces`, `sessions`, `session_output`, `session_thumbnails`, `session_turns`, `agent_links` and `usage_records`.
- A second workspace in the same project keeps all its rows and its costs (test with two workspaces).
- Calling the delete for a live (not archived) workspace, an unknown id, or a workspace with a running session fails with a reason and removes nothing.
- A simulated store error in the middle of the delete leaves every row unchanged.
- The counts call returns the workspace's session count and archived session count.
- The dialog shows the counts and "cannot be undone"; cancelling changes nothing.
- After confirmation the group leaves the Archive list, and the project's cost totals (with "Include archived" on) no longer include the workspace's usage.
- The deleted workspace and its sessions do not appear in the tree, canvas, Archive list, global search or cost breakdown.
- "Delete permanently…" does not appear for live workspaces or for sessions.
- The workspace's directory on disk is unchanged after the delete.
- UX: in the heading row of an archived-workspace group, next to Restore, there is an icon-only trash button with the tooltip "Delete permanently…" and an accessible name containing the workspace name; it is absent for live workspaces and sessions.
- UX: the button uses the existing destructive/danger variant and theme tokens (no new colour literals), and its meaning is clear without colour (icon shape, tooltip, accessible name).
- UX: the tooltip shows on hover and on keyboard focus; Enter or Space opens the confirmation dialog; the icon alone removes nothing.
- UX: Restore and the trash button are at least 24x24 px each and spaced so that 24 px circles centred on them do not overlap.
- UX: the dialog title contains the workspace name; the body shows the session count, the archived count, "This cannot be undone" and that the directory on disk is not touched; there is no name input.
- UX: while counts load the dialog shows "Counting…" and confirm is disabled; when counts fail it shows an error with Retry and confirm stays disabled.
- UX: initial focus in the dialog is on Cancel; Cancel closes the dialog without any delete call.
- UX: while deleting, the confirm button shows "Deleting…", is `aria-busy`, and Cancel and Esc are blocked.
- UX: after a failure the dialog shows the reason with "Nothing was removed", the confirm button reads "Try again", and the workspace stays in the Archive list.
- UX: after success the dialog is closed, the group is gone from the list, focus is on the project details heading, and a status message names the deleted workspace.

## Architectural decisions

- Q1: Two steps, like projects (014/019): archive first, then "Delete permanently…" from the Archive list. A one-click mistake stays recoverable with Restore; permanent loss needs a second deliberate step.
- Q2: Usage records of the workspace are deleted too (as in project hard delete), so no trace of its name remains in cost reports. Keeping costs means leaving the workspace archived.
- Q3: Confirmation is a dialog with counts and no name typing: the workspace is already archived, so this is the second step; typing the name stays reserved for a whole project.
- Reuse the project hard delete shape (counts + one transaction) for a workspace; no schema migration, no new table, no new dependency.
- Only app data is removed; user files are never deleted by this app.
- Cursor hooks cleanup is out of scope (Cursor support is work in progress).
- Out of scope: permanent delete of a single session, permanent delete of a live workspace in one step.

## UX/UI decisions

- D1: "Delete permanently…" is an icon-only trash button (`iconOnly compact`) in the existing destructive/danger variant, placed in `archive-group-row` right after Restore, rendered only when `g.workspaceArchived`. Not shown for live workspaces or sessions. Reason: same pattern as Restore; red signals severity. (ux-conventions)
- D2: Accessible name `Delete workspace <name> permanently`; tooltip (`title`) `Delete permanently…` (the ellipsis announces a dialog). Reason: an icon without text needs a name; the tooltip works on keyboard focus too.
- D3: The dialog is modal; the trash button is disabled while that group's Restore is busy. Reason: no concurrent restore and delete on one workspace.
- D4: Dialog built like `DeleteProjectDialog` without the name field. Title `Delete workspace "<name>" permanently?`. Body: `This permanently removes the workspace, <n> sessions (<a> archived), their stored output and all cost history. This cannot be undone.` plus one sentence that the directory on disk is not touched. Reason: Q3 and the spec requirement for counts.
- D5: States. Loading: `SkeletonRows` "Counting…", confirm disabled. Counts error: error `Banner` with Retry, confirm disabled. Delete error: `Banner` role="alert" `Could not delete the workspace. <reason>. Nothing was removed.`, confirm label becomes "Try again", workspace stays in the list. Reason: spec requires "Try again"; same as the project dialog.
- D6: Buttons `Cancel` (initial focus, so Enter cannot delete by accident) and destructive `Delete workspace permanently`; while deleting `Deleting…`, `aria-busy`, Cancel and Esc blocked (`Modal busy`). Reason: no double submit, safe default.
- D7: After success the dialog closes, the group leaves the list, cost totals refresh, focus moves to the project details heading (as after Restore, `ProjectDetailsView.tsx:165`), and an `aria-live` status says `Workspace "<name>" deleted permanently.` Reason: the focus target is gone.
- D8: Texts are plain English strings in `src/renderer/projects/strings.ts`; the project has no i18n library (stated in that file). Reason: consistency.
- D9: Reuse `Modal`, `Banner`, `Button`, `SkeletonRows`, class `archive-restore`, existing tokens; no new colour literals.
- D10: Colour is never the only carrier of meaning: icon shape, tooltip and accessible name carry it, red reinforces. Reason: WCAG 1.4.1.
- D11: Add a `trash` entry (lucide `Trash2`) to `src/renderer/ui/Icon.tsx`. Reason: no delete icon in the registry; lucide is already a dependency.
- D12: Targets at least 24x24 px and spaced from Restore (WCAG 2.5.8); the Implementer checks the literal sizes in CSS. Reason: two adjacent small targets, one destructive.
- D13: Flow: icon, tooltip, confirmation dialog; Restore first, trash second. Reason: user decision; reversible action before irreversible.
