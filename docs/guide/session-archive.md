# Session archive

Archiving is a soft delete. Archived items keep their output and cost history.

## Archive a session

1. Open the session's menu and choose **Delete session…**.
2. Read the dialog and confirm. If the session is running, the process is stopped first.
3. The session moves to the archive. Its output stays readable in **project details** (**Archive** tab).

A deleted session cannot be restored in this version. The dialog says so, and the source has no session-level restore action.

## Archive a workspace or project

1. Open the workspace menu and choose **Delete workspace…**, or the project menu and choose **Archive project…**.
2. Confirm. Running sessions are stopped first.
3. The workspace or project and its sessions move to the archive.

## Restore a workspace or project

1. Open the project's **Archived projects** page.
2. Click **Restore** on the row. Restore does not start any process.
3. Workspaces can also be restored from the **Archive** tab in project details (**Restore workspace**).

## Delete permanently

From **Archived projects**, **Delete permanently…** removes the project, its workspaces, sessions, stored output and cost history. This cannot be undone.

Back to the [guide index](index.md).

## Sources

- src/renderer/sessions/SessionDialogs.tsx
- src/renderer/projects/ArchivedProjectsView.tsx
- src/renderer/projects/ProjectDetailsView.tsx
- src/renderer/projects/archiveFilter.ts
- src/main/sessions/archiveFlow.ts
- src/main/sessions/archiveIpc.ts
- src/main/projects/archiveRestore.ts
- src/main/projects/hardDelete.ts
