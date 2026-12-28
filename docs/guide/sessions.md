# Sessions

A session is one harness process running in a terminal. Each session runs in tmux, so it keeps running when you close its view.

## Start a session

See [Getting started](getting-started.md), step 7. A session name is optional. If you leave it empty, a generated name is used.

## Name from the first prompt

If you do not name a session, the app names it from the first line of your first prompt:

- Whitespace is collapsed. Control characters are removed.
- At most 40 characters. A longer name is cut at the last word, with `…`.
- A first line that starts with `/` (a harness slash command) or `[sehd]` does not name the session.

## Open, leave and end

1. Open a session tile on the canvas, or choose **Open** from its menu, to see its terminal.
2. Press **Cmd+W** (Linux: **Ctrl+W**) or use **Back to canvas** to close the view. The process keeps running.
3. To stop a session, choose **End session…** in its menu. This stops the process. Its output stays readable (read-only) until you delete the session.
4. To archive a session, choose **Archive session…** (Cmd+Shift+W on macOS, Ctrl+Shift+W on Linux, on the session screen). See [Session archive](session-archive.md).

Other tile actions: **Search history**, **Rename…**, **Send now** (used with orchestration; see [Orchestration](orchestration.md)). Unverified: exact behaviour of **Send now**.

For Claude Code sessions, which run fullscreen, **Search history** does not find the conversation: see [Harnesses](harnesses.md#claude-code-runs-fullscreen). **Settings > Sessions** holds how much sessions print, the max child sessions per orchestrator, the session limit and the screen reader mode (see [Settings](settings.md#sessions)).

## Quit the app

When sessions are running, quitting asks what to do:

- **Leave sessions in background**: sessions keep running. Open the app again to reattach.
- **End all sessions**: stops every session. Their output stays readable.
- **Cancel**: nothing changes.

Closing the window (not quitting) keeps sessions running. The app stays in the dock (macOS) or the tray (Linux).

## Lost sessions

If a session's tmux session is missing, it shows as **lost**: "This session ended and has no live terminal." Its last stored screen is shown when available. Its history is in project details.

## Side pane tabs

You can change the order of the side pane tabs (Terminal, Changes, Files, Worktrees, Artifacts, Tasks):

- Drag a tab left or right. A line shows where it will land. Press Escape to leave the order as it was.
- Or open the tab's menu (right-click, the ContextMenu key or Shift+F10) and choose **Move left** or **Move right**.

The order applies to the whole app: every session, workspace and project pane, also after a restart. A pane that has fewer tabs shows its own in the same order. Shortcuts still open the same tab.

## Requirements

- tmux 3.4 or newer. Without it, sessions do not start. See [Troubleshooting](troubleshooting.md).

Back to the [guide index](index.md).

## Sources

- src/main/sessions/attach.ts
- src/main/sessions/sessionName.ts
- src/main/sessions/sessionService.ts
- src/main/sessions/tmuxServer.ts
- src/renderer/sessions/sessionMenu.ts
- src/renderer/sessions/orchestrationView.ts
- src/renderer/sessions/SessionDialogs.tsx
- src/renderer/sessions/LostView.tsx
- src/renderer/app/QuitDialog.tsx
- src/renderer/app/CloseHintDialog.tsx
- src/shared/shortcuts.ts
- src/main/harness/service.ts
