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

The project's menu also opens by right-click on the canvas outside workspaces, and in the view of a project without workspaces. The ContextMenu key or Shift+F10 opens it too when the canvas or the **New workspace** button has focus.

## Sessions in the sidebar tree

- Each workspace row has a chevron before its name. Click it (**Expand <workspace>** / **Collapse <workspace>**) to show or hide the workspace's sessions. Clicking the name selects the workspace and centres its frame.
- A new workspace starts collapsed. Adding its first session expands it once; later sessions do not change that.
- Each session row shows its name, its status (icon and label) and an **Unread** mark. Click it, or press Enter on it, to open the session.
- The three sessions you visited before the open one are numbered **1**, **2** and **3** (1 is the latest) in place of their row icon; with no session open, the last one you visited is 1. A collapsed workspace or project shows the lowest number among the sessions it hides. The command palette shows the same numbers.
- A visit is a session open for 3 seconds, or one you send input to (typing, pasting or inserting text). The history covers all projects and is kept after a restart. Archived and deleted sessions leave the numbers; ended ones keep them.
- The tree and the canvas frame collapse are separate: collapsing a frame on the canvas does not change the tree.
- Opening a session from the tree, the palette or a needs-input button and then returning to the canvas pans the view only when the session's tile is not fully visible. The zoom does not change. Opening a session from its tile leaves the view as it was.
- Keyboard: Up/Down move across projects, workspaces and sessions. Right expands a workspace, Left collapses it, and Left on a session moves to its workspace.

## Reorder projects and workspaces

- Drag a project row or a workspace row up or down in the sidebar. A line shows where it will land. **Escape** cancels.
- Or open the row's menu in the sidebar and choose **Move up** or **Move down**.
- A workspace stays in its project. Session rows cannot be moved.
- The order is only the sidebar's, and is kept after a restart. The canvas does not change: frames keep their place and size.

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
- src/renderer/projects/TreeSessionRow.tsx
- src/renderer/projects/TreeRow.tsx
- src/renderer/projects/canvasView.ts
- src/shared/canvasLayout.ts
- src/main/projects/archiveRestore.ts
- src/main/harness/service.ts
