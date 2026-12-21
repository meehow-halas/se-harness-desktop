---
id: 067-feature-manual-linux-vm-test-sessions-and-harnesses
title: Manual Linux VM test - sessions, harnesses, status, side pane and orchestration
status: todo
type: feature
depends: [064-feature-linux-deb-packaging-and-runtime-dependencies, 065-feature-linux-desktop-integration]
relates: [066-feature-manual-linux-vm-test-desktop-integration, 068-feature-linux-release-workflow, 070-feature-linux-ubuntu-26-04-alongside-24-04]
tracker:
ui: false
---

# Manual Linux VM test - sessions, harnesses, status, side pane and orchestration

## Abstract

Manual test plan, run by the user on the same Ubuntu 24.04 arm64 VM as 066. It checks the working core of the app on a real Linux desktop: harness detection through the login shell, Claude Code and omp sessions in tmux, status hooks through `nc.openbsd`, terminal input and clipboard, Linux keyboard chords, in-app shell, Files, Changes, Worktrees, file drop and paste from the GNOME file manager, git status line, costs, archive, orchestration with `sehd`, and sessions surviving an app restart and a reboot, in the Wayland session. This task contains no code work; failures become bug tasks; it is done when every check has passed on that VM, on the build under test or on a later build that holds the fixes. Manual coverage of Ubuntu 26.04 belongs to 070.

## Requirements

### Rules of this plan

- Same rules as 066 "Rules of this plan": manual only; each fail is a new `bug` task via `/_planit` (check id, build, observation) and the check is run again on a build with the fix.
- Build: the `linux-deb-arm64` artifact of one `package.yml` run (064 R7) from the branch that holds 064 and 065; its run id and app version are recorded in the log before the first check. A check rerun after a fix may use a later build of that branch that holds the fix (a CI run or a local Docker deb, as in 066); each result row names its build.
- Result per check, in the log: `T<n> wayland: pass` or `T<n> wayland: fail — <what was seen>`.
- Done: every check below has `pass` on the Ubuntu 24.04 arm64 VM in the Wayland session; the passes may come from different builds (rule above).
- The VM is the one of 066 after its S1–S8, with the deb of the build under test installed as in 066 T1 (a later build is installed the same way before its checks).
- Start the app from Activities, never from a Terminal: harness detection must work with the PATH of the login shell (001), not the PATH of an open Terminal.

### Extra setup (once)

- E1 omp: install omp version 19.4.0 or newer as its project documents, so that `omp --version` works in a new Terminal; complete its first-run login or API key setup.
- E2 Test repository: `mkdir -p ~/work && cd ~/work && git init demo && cd demo && echo hello > README.md && git add . && git commit -m init`.
- E3 A second worktree: `cd ~/work/demo && git worktree add ../demo-wt -b wt-branch`.
- E4 Files to drop and copy: `mkdir -p ~/drop && echo a > ~/drop/one.txt && echo b > ~/drop/"two words.txt"`.

### Checks (Wayland session)

- T1 Harness detection (wayland). Settings > Harnesses. Expected: tmux is found with its version and no tmux Banner; Claude Code and omp show "Ready" with their versions (both installed under the home directory, found through the login-shell PATH).
- T2 Claude Code session and statuses (wayland). Create project "demo" with directory `~/work/demo`, default harness Claude Code; start a session; send a prompt. Expected: the terminal shows Claude Code and takes typing; status goes Starting → Working → Idle on the tile, in the tree and in the session header; when Claude Code asks for a permission (prompt: "create the file x.txt with the text x"), the status is Needs input until answered.
- T3 omp session and statuses (wayland). In the same workspace start an omp session; send a prompt. Expected: status goes Working → Idle; omp's own status line shows the app's hook line.
- T4 Status hooks with a different `nc` (wayland). Run `sudo apt install -y netcat-traditional && sudo update-alternatives --set nc /bin/nc.traditional`; `readlink -f "$(command -v nc)"` prints `/bin/nc.traditional`. Start a new Claude Code session and send a prompt. Expected: its status still goes Working → Idle (the hooks use `nc.openbsd`, 064 R5). Then `sudo update-alternatives --set nc /bin/nc.openbsd`.
- T5 Terminal input and clipboard (wayland). In the Claude Code session: select text by dragging (tmux selection) and release; paste into gedit with Ctrl+V: the text arrives. Hold Shift and drag to select in the terminal, press Ctrl+Shift+C, paste into gedit: the text arrives. Copy a line in gedit, press Ctrl+Shift+V in the session: the line is inserted without Enter. Shift+Enter inserts a newline without sending. Ctrl+click on an `https://` link in the output opens the default browser. Ctrl+Shift+F opens terminal search.
- T6 Keyboard chords (wayland). Open the shortcut list (Ctrl+Shift+/). Expected: every chord shown uses Ctrl or Ctrl+Shift (no Cmd, no ⌘ glyph). Press each chord of the list once in a state where it applies; each does what its row says. Ctrl+W in a session returns to the canvas. Ctrl+` moves focus between the session and the side pane. Record any chord that GNOME takes first (for example a system shortcut) as a fail.
- T7 In-app shell (wayland). Open the shell of the session (shell button or its chord from the list). Expected: a bash prompt in `~/work/demo`; `echo $SHELL` prints `/bin/bash`; `echo $PATH` contains the same entries as a new GNOME Terminal (`~/.local/bin` included if present there).
- T8 Files pane (wayland). Open Files for the session. Expected: the tree lists `README.md`; preview of `README.md` shows its text. In the in-app shell run `echo new > live.txt`: `live.txt` appears in the expanded folder within 2 s without Refresh. Right-click a folder > "Open in terminal": the shell shows that folder.
- T9 Changes pane (wayland). With `live.txt` from T8, open Changes. Expected: `live.txt` is listed with its diff. Commit it from the Options menu with message "test": the list empties and `git -C ~/work/demo log -1 --format=%s` prints `test`. Select a diff line and press Ctrl+Shift+L: a review note is added; Insert puts it into the session input.
- T10 Worktrees (wayland). Open Worktrees. Expected: `demo` (main) and `demo-wt` are listed; choosing `demo-wt` opens the Terminal in `~/work/demo-wt`.
- T11 Drop and paste files from the file manager (wayland). Open `~/drop` in Files (Nautilus). Drag `one.txt` onto the session's terminal: its absolute path is inserted, no Enter. Drag both files: both paths, `two words.txt` quoted as the app quotes it on macOS. In Nautilus select `one.txt`, Ctrl+C, then Ctrl+Shift+V in the session: its absolute path is inserted. Copy plain text and Ctrl+Shift+V: the text is inserted.
- T12 Git status line (wayland). In the Claude Code session in `~/work/demo`, the status line shows the branch name (`master` or `main`, whichever `git init` created); after `git -C ~/work/demo switch -c other` it shows `other` on the next update.
- T13 Costs (wayland). After T2 and T3, open the project's Costs. Expected: the Claude Code session has a cost above 0; the omp session has an estimate marked as such; workspace and project totals equal the sum of their sessions.
- T14 Archive, restore and search (wayland). Archive the omp session (Ctrl+Shift+W); it leaves the canvas and appears in the project's Archive tab with its output; Restore puts it back. The command palette search finds the Claude Code session by a word of its output.
- T15 Orchestration with sehd (wayland). In the Claude Code session ask: "Run `sehd session list` and show me the output." Expected: JSON with the workspace's sessions. Then ask: "Run `sehd session start --prompt 'say hi and stop' --name child` and then `sehd session wait`." Expected: a session "child" appears in the workspace, runs, goes Idle; the wait returns; the orchestrator continues. omp orchestration is off by product decision (PRD open question) and is not tested.
- T16 Background across app restart (wayland). Give the Claude Code session a prompt that runs at least 60 s. While it works, tray > "Quit" > "Leave sessions in background". Start the app within 30 s. Expected: the session is listed, shows Unknown, then Working or Idle from its next hook event without any action (the hook and `sehd` paths under `/opt/SE Harness` still exist after a restart, 064 Q2); `sehd session list` from that session still answers.
- T17 Resume after reboot (wayland). With a Claude Code and an omp session alive, reboot the VM. Start the app. Expected: both sessions are offered for resume as `docs/guide/sessions.md` describes (036); resuming starts each harness on its previous conversation (the earlier prompts are visible in the harness).

## Acceptance criteria

- The log holds the environment (066 S3 output, hypervisor), the artifact run id and the app version before the first result. The S1 guest settings and the S2 install record are not required (066 Q8).
- Each check T1–T17 has a `pass` result in the log on the Ubuntu 24.04 arm64 Wayland VM, on the build under test or on a later build of that branch that holds the fixes; each result names its build.
- Each `fail` links its bug task and is followed by a `pass` on a later build that holds the fix.

## Architectural decisions

- Q1 Split from 066 by area (core sessions and side pane here, desktop integration and lifecycle in 066) so each run fits one sitting; both use the same VM.
- Q4 Same rules as 066 as amended (user decision 2026-12-21, 066 Q2, Q6, Q8): Ubuntu 24.04 arm64 VM, 26.04 manual coverage in 070; passes from different builds count. Accepted risk, as in 066: a fix is rerun only on the checks it touches, not with all other checks on one build.
- Q5 Wayland only, as 066 Q3: Xorg on 24.04 is not verified manually under this plan (070 Q7); T5 and T11 no longer repeat on Xorg.
- Q2 Cursor Agent is not tested: it is WiP and hidden from harness choices by user decision (2026-12-03, 2026-12-04, `docs/archive/feature-log/010-cursor-status-adapter.log.md`); its Linux status is "not applicable until Cursor work resumes".
- Q3 omp orchestration wake is not tested: the PRD keeps it off until wake delivery is verified on macOS; it is not a Linux item.
- Features with no platform-specific code (projects and workspaces, status aggregation and unread, session limit, archive of projects, cost queries, review-note storage, history search) are covered on Linux by the unit suite on the Linux CI runner (063) and by the smoke use above; they get no separate manual check.
