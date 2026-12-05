---
id: 019-archive-and-restore-projects-and-workspaces
title: Archive and restore projects and workspaces
status: done
type: feature
depends: []
relates: [014-session-archive, 004-projects-and-workspaces, 015-cost-presentation]
tracker:
ui: true
---

# Archive and restore projects and workspaces

## Abstract

Today a workspace can only be moved to the archive with no way back (014), and a project can only be deleted permanently. Users want to put finished projects and workspaces out of sight without losing them, and bring them back later. This feature adds archiving a whole project and restoring an archived project or workspace, together with the sessions archived with it.

## Requirements

- Archive project: a new action on the project (tree node menu; project details top bar). After a confirmation that lists running sessions (same shape as the 014 workspace dialog), it stops running sessions (storing their output first, 014), and soft-deletes the project, its live workspaces and their live sessions with one shared `deleted_at` timestamp. Usage records stay. The project leaves the tree, canvas, aggregates, unread markers, badge and tray at once.
- Delete project permanently (014 hard delete) stays and remains a separate action; it also works on an archived project.
- Archived projects list: reachable from the sidebar, lists every archived project (name, archive date, number of workspaces and sessions), each with "Restore" and "Delete permanently…". Loading, empty and error states.
- Restore workspace: from the 014 Archive list in project details, the archived-workspace group gets a "Restore" action. It clears `deleted_at` on the workspace and on the sessions archived together with it (same `deleted_at` value). Sessions archived on their own earlier stay archived.
- Restore project: clears `deleted_at` on the project and on the workspaces and sessions archived together with it (same timestamp). Workspaces and sessions archived before the project stay archived and still appear in its project details Archive list.
- Restored sessions come back as ended sessions (their process was stopped on archive); they show their status text and stored output as other ended sessions do. Restore never starts a process.
- A restored workspace keeps its saved frame geometry when that spot is free on the canvas; otherwise it is placed at the first free position (existing placement rule) and the new geometry is saved.
- Restore is idempotent and safe: restoring an item that is no longer archived changes nothing and reports that; a failed restore changes nothing (one transaction).
- Dialog and toast texts that say a workspace "cannot be restored" (014) are updated; the session delete text keeps saying a single session cannot be restored (session restore is out of scope).
- Cost totals with "Include archived" off (015) exclude archived projects and include restored ones again after restore.

## Acceptance criteria

- Archiving a project with running sessions: after confirmation, no tmux session of that project remains, the project is absent from the tree and canvas, and its project, workspaces and sessions rows share one non-null `deleted_at`; usage records and stored output are unchanged.
- Cancelling the archive project dialog changes nothing.
- The archived projects list shows the archived project; "Restore" brings it back to the tree with the workspaces and sessions that were live when it was archived; a workspace archived before the project stays in its Archive list.
- Restoring an archived workspace brings back the workspace and only the sessions archived with it; a session archived on its own earlier stays archived.
- Restored sessions show as ended with their stored output; no new process or tmux session is started.
- A restored workspace whose saved rectangle overlaps a live frame is placed at a free position and does not overlap any frame; one whose rectangle is free keeps it.
- A failed restore (simulated store error) leaves every row unchanged and shows the reason.
- "Delete permanently…" on an archived project removes all its rows (014 hard delete criteria still hold).
- 014 workspace delete dialog no longer says the workspace cannot be restored; the session delete dialog still says the session cannot be restored.
- Project totals with "Include archived" off change when a project is archived and again when it is restored.
- UX: "Archive project…" is in the project node menu and the project details top bar, separate from and next to "Delete project…"; its dialog lists running sessions (up to 10, then "and <k> more"), has "Cancel" as initial focus and a non-destructive "Archive project" button.
- UX: the archive project dialog and toast do not say "cannot be restored"; they say it can be restored from "Archived projects".
- UX: the sidebar has an "Archived projects" entry; its list shows per project the name, archive date, workspace count and session count, with "Restore" and "Delete permanently…", and has visible loading, empty ("No archived projects.") and error (Banner with "Retry") states.
- UX: an archived-workspace group heading in the project details Archive list has a "Restore" button; after restore the group disappears from the list and the workspace appears in the tree and on the canvas.
- UX: a successful restore shows a toast (role="status") naming the item and the restored workspace and session counts; a failed restore shows a Banner (role="alert") with the reason and "Try again", and the item stays in the list.
- UX: restoring an item that is no longer archived shows "<name> is not archived any more." and changes nothing visible.
- UX: restored sessions show their status text (exited / killed / lost) and have no "running" indicator.
- UX: "Restore" and "Delete permanently…" buttons have accessible names that include the item name, are native buttons of at least 24 px, and are reachable by keyboard.
- UX: after a project or workspace is restored, focus moves to its tree node when it is visible, else stays on the list heading.

## Architectural decisions

- Soft delete stays on `deleted_at` (014); "archived together" is identified by an equal `deleted_at` value written in one call. No new table and no schema migration.
- Restore of a single session is out of scope (not requested); 014's "cannot be restored" stays true for sessions.
- Restore never restarts processes: a stopped session cannot be resumed by tmux, and restarting a harness is a separate action.
- Hard delete must find archived projects: its lookups must not filter out rows with `deleted_at` set.
- 014 UX decision "No Restore or Undo control" is superseded for workspaces and projects by this task.

## UX/UI decisions

- Actions and wording. "Archive project…" (non-destructive, no red) is added to the project node menu above "Delete project…" and to the project details top bar before "Delete project…" (which keeps its destructive style and permanent meaning). "Restore" is a plain secondary button; "Delete permanently…" is destructive and opens the existing 014 hard delete dialog unchanged.
- Archive project dialog. Same shape as the 014 workspace dialog. Title "Archive project "<name>"?". Body: "<n> running sessions will be stopped:" with names (up to 10, then "and <k> more"), omitted when none run. Then: "The project, its <w> workspaces and <s> sessions move to the archive. Cost history is kept and output stays readable. You can restore it from Archived projects." Buttons "Cancel" (initial focus), "Archive project". While running: both disabled, "Archiving…", aria-busy. Failure: Banner role="alert" "Could not archive "<name>". <reason>. Sessions already stopped stay stopped and keep their output." with "Try again". Success: dialog closes, toast (role="status") ""<name>" moved to the archive" with action "Open Archived projects".
- Archived projects list. A sidebar entry "Archived projects" below the project tree (native button, count badge when there are any) opens a page in the right viewport (tree stays), 40 px top bar like project details: "Back to canvas", h1 "Archived projects". Rows, newest archive first: name, "archived <short date and time>" (full ISO in tooltip), "<w> workspaces, <s> sessions", then "Restore" and "Delete permanently…". Row actions are real buttons with names "Restore <name>" and "Delete permanently <name>". Not a tab, not part of the tree.
- Archived projects states. Loading: skeleton rows, aria-busy. Empty: "No archived projects. Projects you archive appear here." Error: Banner "Could not load archived projects. <reason>" with "Retry". The list updates when a project is archived, restored or deleted while the page is open.
- Restore workspace. In the project details Archive list, the non-interactive group heading "<name> (archived workspace)" gets a "Restore" button on the same row (name "Restore workspace <name>"). No confirmation (non-destructive and reversible by archiving again). While restoring: button disabled, "Restoring…", aria-busy. Success: group leaves the list, toast ""<name>" restored with <m> sessions", with action "Show on canvas" (selects the frame). Sessions archived on their own stay listed under their workspace heading.
- Restore project. "Restore" on a row of the archived projects list, no confirmation, same busy/success behaviour. Toast ""<name>" restored with <w> workspaces and <s> sessions", with action "Open project". The row leaves the list. Workspaces and sessions archived earlier stay in its project details Archive list.
- Restore outcomes. Not archived any more: toast (role="status") ""<name>" is not archived any more." and the list refreshes. Failure: Banner role="alert" "Could not restore "<name>". <reason>. Nothing was changed." with "Try again"; the item stays in place. A restored frame that had to move is not announced separately; the user sees it at its saved or first-free position.
- Restored sessions. Shown as ended sessions in the tree, tile and stored-output viewer, with status text (exited (<code>), killed, lost) as in 014; no "running" state and no start control is added by this task.
- Text updates. The 014 workspace delete dialog drops "It cannot be restored in this version." and says "...move to the archive. You can restore the workspace from the project details Archive list."; its toast stays. The session delete dialog keeps "It cannot be restored in this version." The 014 UX decision "Undo and restore. None in v1" no longer holds for workspaces and projects.
- Focus and announcements. After archive project: focus to next sibling project node, else previous, else the tree container (014 tree delete rule). After restore: focus to the restored node in the tree when visible, else it stays on the "Restore" trigger's list heading (h1 of the page, tabindex -1) when the row is gone. Polite live region repeats the toast text. Dialogs trap focus, Esc = Cancel, focus returns to the trigger or per the rule above when it is gone.
- Accessibility and reuse. Native buttons, targets at least 24 px (28 preferred), visible focus, contrast 4.5:1, state by text not colour only, tokens only. Strings centralised in `src/renderer/projects/strings.ts`, no i18n library. Reuse Modal, Button, Banner, Badge, toast, Tree (004), top bar and skeleton pattern of ProjectDetailsView and ArchiveList (014), `DeleteWorkspaceDialog` shape for the archive dialog, and the 014 hard delete dialog as is. New feature components: ArchiveProjectDialog, ArchivedProjectsView.
- Project details tabs (user approved, revised). Three tabs in a segmented control: Overview (facts), Costs (project cost section, Include archived on by default, paged), Archive (search, status filter and the full-width archive list). Clicking a session row opens its stored output in a wide dialog (user asked for a dialog; the list keeps the full width). No Output tab. Tabs follow the tab pattern: roving tabindex, arrow keys, Home/End.
- Archive list layout (revised after review). The Archive section of project details has a search box (name or harness) and a status filter above the list. Each workspace is one collapsible group, collapsed by default, with a summary line ("12 sessions · 9 exited, 2 killed, 1 lost"); the expanded state is kept per project. A group shows its sessions as a dense table (session, harness, status, date, cost) with a sticky header, scrolling inside the list. Groups show 25 rows, then "Show N more (M left)". A filter with no match shows "No sessions match the filter." and "Clear filter". The stored output opens in a dialog from a session row (see Project details tabs above), sized to its longest output line, capped by the window; it has no "Back to list" button.
