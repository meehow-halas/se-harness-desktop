# Projects and workspaces

- A **project** is the top-level group. It has a name, a working directory and a default harness. A project holds workspaces.
- A **workspace** is a frame on the project canvas. It groups parallel sessions. It has a name and a harness.
- A new workspace starts with the harness you choose for it. A new session uses the workspace's harness if it is offered; otherwise the first offered harness is used. Changing a harness applies to new workspaces and sessions only. Existing ones keep theirs.

## Create a project

1. Click **New project** (shown when no project exists yet, and in the projects view).
2. Enter **Name**.
3. Choose **Working directory** with **Browse…**, or type it.
4. Pick **Harness**, then click **Save**.

## Create a workspace

1. Open the project's menu and choose **New workspace**.
2. Enter **Name** and pick **Harness**.
3. Click **Save**.

## Move and resize a workspace

- Drag the workspace frame on the canvas, or use the workspace menu's **Position and size…** (fields **X**, **Y**, **Columns**, **Height (px)**).
- Overlapping frames are refused.

## Edit, archive, delete

- **Edit…** changes name, harness or directory.
- **Archive project…** moves the project, its workspaces and sessions to the archive. Running sessions are stopped first. Cost history is kept. Restore it from **Archived projects**. See [Session archive](session-archive.md).
- **Delete project…** and **Delete workspace…** are in the menus. Unverified: whether these two items are archive or permanent delete (the source has separate archive and permanent-delete dialogs). Archived projects can be deleted permanently from **Archived projects** (**Delete permanently…**). This cannot be undone.

Back to the [guide index](index.md).

## Sources

- src/renderer/projects/objectMenus.ts
- src/renderer/projects/dialogs.tsx
- src/renderer/projects/strings.ts
- src/renderer/projects/ArchivedProjectsView.tsx
- src/renderer/sessions/SessionDialogs.tsx
- src/renderer/projects/ProjectsView.tsx
- src/shared/canvasLayout.ts
- src/main/projects/archiveRestore.ts
- src/main/harness/service.ts
