# Troubleshooting

## tmux is missing or too old

- Message: "tmux is not installed." or "tmux X is older than the required 3.4."
- Fix: install or update tmux. macOS: `brew install tmux`. Ubuntu/Debian: `sudo apt install tmux`. Then start the session again.

## Status hooks or `sehd` fail on Linux (netcat)

- Symptom: `sehd` exits with "nc is not installed", or the status hooks send nothing and sessions show **Unknown**.
- Cause: the socket client is `nc.openbsd`, or `nc` when `nc.openbsd` is missing. A different netcat variant behind `nc` (for example `netcat-traditional`) is not supported.
- Fix: `sudo apt install netcat-openbsd`. The deb installs it; this only matters if it was removed. Then start the session again.

## Harness not found

- Settings > Harnesses shows **Unavailable** with "Command not found on PATH".
- Fix: install the harness (`omp`, `claude` or `cursor-agent`) so the command is on `PATH` for the app, then check again.
- Starting a session shows "<harness> is unavailable. Check Settings > Harnesses."

## Harness version below minimum

- Settings > Harnesses shows **Warning**: "Version X is below the minimum Y". Update the harness. See [Harnesses](harnesses.md).

## No project can be created

- "Add a harness profile in Settings > Harnesses before creating a project." Add or restore a built-in profile.

## Project directory not found

- "Directory not found. Edit to choose another folder." Edit the project and pick a folder that exists.

## Session shows lost

- "This session ended and has no live terminal." The tmux session is gone. Its stored output is in project details.

## Session status is not updating

- A session shows **Unknown** until its first status update. Status comes from the harness hooks.
- Unverified: other causes. Check that the harness runs and that the session is not **Status off** (Cursor Agent).

## Notifications do not appear (macOS)

- The settings page shows: "macOS is not allowing notifications from ..." Allow them in System Settings > Notifications, then use **Send test notification**.

## Notifications do not appear (Linux)

- The settings page shows: "Desktop notifications are not available. Install libnotify and a notification daemon." See [Notifications](notifications.md#if-linux-cannot-show-notifications).

## Sessions keep running after closing the window

- This is expected. Use **Quit** from the app menu (macOS) or the tray menu (Linux), then choose **End all sessions** to stop them.

## No tray icon (Linux)

- Cause: GNOME shows tray icons only with the AppIndicator extension.
- Fix: enable Ubuntu AppIndicators:

  ```bash
  gnome-extensions enable ubuntu-appindicators@ubuntu.com
  ```

- To reach a running app with no tray, launch it again: the running app shows its window.

## Window position is not restored (Linux, Wayland)

- On Wayland the compositor places windows, so only the window size is restored. Ubuntu 26.04 always runs Wayland: it has no GNOME Xorg session.

Back to the [guide index](index.md).

## Sources

- src/main/harness/service.ts
- src/main/harness/versions.ts
- src/main/sessions/sessionService.ts
- src/renderer/sessions/SessionDialogs.tsx
- src/renderer/sessions/LostView.tsx
- src/renderer/projects/strings.ts
- src/renderer/settings/NotificationSettings.tsx
- src/renderer/status/display.ts
- src/renderer/app/CloseHintDialog.tsx
- src/renderer/app/QuitDialog.tsx
- src/main/notify/attentionUi.ts
- src/main/singleInstance.ts
