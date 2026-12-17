---
id: 066-feature-manual-linux-vm-test-desktop-integration
title: Manual Linux VM test - install, app lifecycle and desktop integration
status: in progress
type: feature
depends: [064-feature-linux-deb-packaging-and-runtime-dependencies, 065-feature-linux-desktop-integration]
relates: [067-feature-manual-linux-vm-test-sessions-and-harnesses, 068-feature-linux-release-workflow, 070-feature-linux-ubuntu-26-04-alongside-24-04]
tracker:
ui: false
---

# Manual Linux VM test - install, app lifecycle and desktop integration

## Abstract

Manual test plan, run by the user on the existing Ubuntu 26.04 LTS arm64 virtual machine (UTM) on the Apple Silicon Mac. It checks what no CI runner can: installing the deb on a real GNOME desktop, the launcher entry, the sandbox, closing and quitting, background sessions across app restart and logout, tray, badge, notifications, keep-awake, theme and window state, in the Wayland session. This task contains no code work; automated checks of the same features are in 063, 064 and 065. A failed check becomes a new bug task; this task is done when every check passes on one build.

## Requirements

### Rules of this plan

- Manual only. No code, test or workflow changes are made under this task. A failure is filed as a new `bug` task (with `/_planit`) that names the check id, the build and the observation; after its fix, the check is run again on a new build.
- Every check is run on the same build: one `linux-deb-arm64` artifact of one `package.yml` run (064 R7) from the branch that holds 064 and 065. Its run id and app version are recorded in the log before the first check (current build: run 49895652801, app version 0.19.1, built on Ubuntu 24.04; the same deb serves 24.04 and 26.04, 070).
- Result per check, in the log: `T<n> wayland: pass` or `T<n> wayland: fail — <what was seen>`. Commands below are typed in the VM's Terminal unless a step says otherwise.
- Done: every check below has `pass`, on one build.

### VM setup (once; snapshot after S7)

- S1 Hypervisor on the Mac: the user's existing UTM VM, a virtualized (not emulated) arm64 guest. Record its vCPU, RAM and disk (4 vCPU, 8 GB RAM, 40 GB disk recommended), network shared with the host, clipboard sharing optional.
- S2 The guest already runs Ubuntu 26.04 LTS arm64 with the GNOME desktop; nothing is installed in this step. Record how it was installed (ISO file name, and whether `ubuntu-desktop` was added to a server install).
- S3 Log in to the "Ubuntu" session. Record: `lsb_release -d`, `uname -r`, `echo $XDG_SESSION_TYPE` (must print `wayland`), `gnome-shell --version`.
- S4 Check the tray host: `gnome-extensions list --enabled | grep ubuntu-appindicators` prints `ubuntu-appindicators@ubuntu.com`. If it does not, run `gnome-extensions enable ubuntu-appindicators@ubuntu.com` and record that.
- S5 Tools: `sudo apt install -y git curl` and set a git identity (`git config --global user.name test`, `git config --global user.email test@example.invalid`).
- S6 Claude Code: install with Anthropic's native installer (`curl -fsSL https://claude.ai/install.sh | bash`), open a new Terminal, run `claude` once and log in. `claude --version` prints a version.
- S7 Take a VM snapshot named `clean-desktop`.
- S8 Get the build: on the Mac, `gh run download <run-id> -n linux-deb-arm64 -R meehow-halas/se-harness-desktop`, then copy the `.deb` into the VM (shared folder, or `scp`); or download the artifact in the VM's browser from the run page.

### Checks (Wayland session)

- T1 Install (wayland). `sudo apt install -y ./se-harness-desktop_<version>_arm64.deb`. Expected: install succeeds; the apt output does not contain "Skipping the installation of the AppArmor profile"; `tmux -V` prints `tmux 3.6a`; `command -v nc.openbsd` prints a path; `test -f /etc/apparmor.d/se-harness && echo ok` prints `ok`; `dpkg -s se-harness-desktop | grep Version` shows the build's version.
- T2 Launcher (wayland). Open Activities, type "SE Harness", start it. Expected: the entry has the app icon; the window opens on the canvas; the Dock shows one SE Harness icon with a running indicator (not a generic icon and not a second entry). Right-click the Dock icon, "Pin to Dash", quit with tray > "Quit" and start from the pinned icon: same result.
- T3 Sandbox (wayland). With the app running: `pgrep -fa "/opt/SE Harness/se-harness" | grep -c -- --no-sandbox` prints `0`. (Chromium stops at start when it cannot sandbox and `--no-sandbox` is absent, so a running app without the flag is sandboxed.)
- T4 Single instance (wayland). With the window open, start the app again from Activities. Expected: no second window; the existing window is shown.
- T5 Tray (wayland). Expected: a white SE Harness glyph is in the top bar. Switch Settings > Appearance between Light and Dark: the glyph stays visible in both. Click it: the menu shows "No sessions need attention", a separator, "Show window", "Quit".
- T6 First close (wayland). On a fresh profile (first run after install), with one Claude Code session running (create a project with any folder, start a session), close the window with its close button. Expected: dialog "Sessions keep running" with "The app stays in the tray. To stop the app, use Quit in the tray menu." and buttons "Cancel" and "Close window". "Close window": the window closes; the tray icon stays; `pgrep -f "/opt/SE Harness/se-harness"` prints process ids. (The dialog is shown once per profile: T2–T5 quit only through tray > "Quit", never with the window's close button. If the window was closed before T6, delete `~/.config/SE Harness` with the app quit, or restore snapshot `clean-desktop` and redo T1.) Reopen with tray "Show window" and close again: no dialog the second time.
- T7 Show window (wayland). With the window closed, tray > "Show window". Expected: the window appears on the canvas with the same project and workspace selected and the session still running (its tile updates).
- T8 Reopen by launching (wayland). With the window closed, start the app from Activities. Expected: the window appears; `pgrep -fa "/opt/SE Harness/se-harness" | grep -vc -- --type=` prints `1` (one main process; Chromium child processes carry `--type=`).
- T9 Quit and Leave (wayland). With a Claude Code session running, tray > "Quit". Expected: dialog "Quit SE Harness?" with "Cancel", "End all sessions", "Leave sessions in background". "Cancel": nothing changes. Quit again, "Leave sessions in background": the app exits and its tray icon disappears; `pgrep -a tmux` still shows a tmux server. Start the app: the session is listed with "Unknown", reattaches when opened, shows its current screen, and its status updates after the next prompt; the Banner "Restored 1 session(s)." is shown.
- T10 Quit from the palette and End all (wayland). Open the command palette, run "Quit SE Harness", choose "End all sessions". Expected: the app exits; on the next start the session shows as ended (read-only output).
- T11 Quit with no live session (wayland). With no running session, tray > "Quit". Expected: the app exits at once, no dialog.
- T12 Test notification (wayland). Settings > Notifications. Expected: the line "No tray icon? On GNOME, turn on the AppIndicator extension." is shown; no "Desktop notifications are not available" Banner; "Send test notification" shows a GNOME banner "Test notification" / "Notifications work." and the line "Test notification sent.".
- T13 Session notification and click (wayland). Start a Claude Code session, give it a prompt that takes at least 10 s (for example "count from 1 to 30 slowly, one number per line, then stop"), switch to another app window (Terminal) before it ends. Expected: one notification "<session name> is idle" when it ends. Click it: the SE Harness window is shown with that session open in the viewport. Record whether the window was raised directly or GNOME showed '"SE Harness" is ready' first; both count as pass when the session is shown after the window gets focus.
- T14 Badge (wayland). Leave the session of T13 unread (do not open it). Expected: either the Dock icon shows the number 1, or the window title is "(1) SE Harness"; record which. Open the session: the number disappears (title back to "SE Harness").
- T15 Tray content (wayland). While a session works, the tray glyph has the working shape (dots); after it ends unread, the check shape. The tray menu then lists "<session name> (<workspace>) — Idle, unread"; choosing it shows the window with that session open.
- T16 Keep awake (wayland). Settings > General: check "Keep the system awake while agents are working". Start a long prompt. Expected: the status line "Currently keeping the system awake."; `gnome-session-inhibit --list` or `systemd-inhibit --list` lists an inhibitor from SE Harness or Electron. After the session goes idle: "Not active: no session is working." and the inhibitor is gone. Uncheck the setting.
- T17 Theme (wayland). In the app's Settings set the Theme setting to System. Switch GNOME Settings > Appearance between Light and Dark. Expected: the app follows within a second, terminal colours included.
- T18 Window state (wayland). Resize the window, close it, "Show window". Expected: the size is restored. The position is not checked: on Wayland the compositor chooses it.
- T19 Logout with live sessions (wayland). With a Claude Code session running and the window open, log out from the GNOME menu. Expected: logout is not blocked by a dialog. Log in, start the app: the session is listed as live (tmux survives logout with Ubuntu's default `KillUserProcesses=no`) and reattaches.
- T20 Uninstall and reinstall (wayland). `sudo apt remove -y se-harness-desktop`. Expected: `/opt/SE Harness` is gone, the Activities entry is gone, `~/.config/SE Harness` still exists. Reinstall with T1's command: the app starts with the earlier projects.

## Acceptance criteria

- The log holds the environment (S1 guest, S2 install record, S3 output, hypervisor, artifact run id, app version) before the first result.
- Each check T1–T20 has a `pass` result in the log, all on one build.
- Each `fail` seen during the run links the bug task filed for it, and is followed by a `pass` on a later build that holds the fix.

## Architectural decisions

- Q1 arm64 VM on the Apple Silicon Mac with the arm64 deb (064 Q3): native speed, same package format as CI; x64 is covered by the automated CI install and sandboxed smoke of 064.
- Q2 The user's existing UTM Ubuntu 26.04 LTS arm64 VM, no 24.04 VM (user decision 2026-12-17): 26.04 is supported alongside 24.04 (070) with one deb per arch for both; 24.04 install is covered by the CI install jobs (064, 070).
- Q3 Wayland only: Ubuntu 26.04 GNOME has no Xorg session (070 Q6). Xorg on 24.04 is not verified manually under this plan.
- Not in this plan: the libnotify Banner with a missing notification service and the macOS Banner — covered by DOM tests in 065, since GNOME always runs a notification service. Cursor Agent — WiP by user decision (2026-12-03 and 2026-12-04, `docs/archive/feature-log/010-cursor-status-adapter.log.md`). Sessions, harnesses, files and orchestration — 067.
