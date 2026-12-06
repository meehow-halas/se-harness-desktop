# Getting started

Install the app first: see [Install](install.md). Then:

1. Install the harness you want to use (see [Harnesses](harnesses.md)) so its command is on your `PATH`.
2. Install tmux 3.4 or newer (see [Troubleshooting](troubleshooting.md)).
3. Open SE Harness.
4. Open **Settings > Harnesses** and check that the profile shows **Ready**. A new project needs at least one harness profile.
5. Click **New project**. Enter a **Name**, choose a **Working directory** (**Browse…**), pick a **Harness**, then click **Save**.
6. In the project, choose **New workspace**. Enter a **Name** and a **Harness**, then click **Save**. The workspace appears as a frame on the canvas.
7. In the workspace, choose **New session…** (or use the empty frame's **New session** button).
8. Pick the **Harness**, optionally type a **Session name**, then click **Start session**. The session opens as a terminal.
9. Press **Cmd+W** (Linux: **Ctrl+Shift+W**) to go back to the canvas. The session keeps running.

Next: [Projects and workspaces](projects-and-workspaces.md), [Sessions](sessions.md), [Keyboard shortcuts](keyboard-shortcuts.md).

Back to the [guide index](index.md).

## Sources

- src/renderer/projects/strings.ts
- src/renderer/projects/objectMenus.ts
- src/renderer/projects/dialogs.tsx
- src/renderer/sessions/SessionDialogs.tsx
- src/renderer/settings/HarnessesView.tsx
- src/renderer/app/CloseHintDialog.tsx
- src/shared/shortcuts.ts
- src/main/harness/service.ts
