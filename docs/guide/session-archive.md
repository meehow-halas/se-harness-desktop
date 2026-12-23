# Session archive

Archiving is a soft delete. Archived items keep their output and cost history.

## Archive a session

1. Open the session's menu and choose **Archive session…** (on the session screen: Cmd+Shift+W on macOS, Ctrl+Shift+W on Linux).
2. Read the dialog and confirm. If the session is running, the process is stopped first.
3. The session moves to the archive. Its output stays readable in **project details** (**Archive** tab). For a Claude Code session the stored output holds only what was on the terminal before Claude Code started and its last screen, not the whole conversation (see [Harnesses](harnesses.md#claude-code-runs-fullscreen)).

## Restore or delete an archived session

1. In **project details**, open the **Archive** tab.
2. **Restore** returns the session to its workspace in its ended state. It is not available while its workspace is archived; restore the workspace first.
3. **Delete permanently** removes the session, its stored output and its cost history. This cannot be undone.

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
