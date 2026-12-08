---
id: 037-live-git-branch-status-line-in-omp-and-claude-code-sessions
title: Live git branch status line in omp and Claude Code sessions
status: done
type: feature
depends: []
relates: []
tracker:
ui: false
---

# Live git branch status line in omp and Claude Code sessions

## Abstract

omp reads the git branch for its footer only at startup and on agent events, not when `HEAD` changes. After a `git checkout` in another shell, the footer keeps showing the old branch until the next user message. Claude Code shows no branch at all. The app adds a status line to omp and Claude Code sessions that shows the current git branch of the session's project and updates after a checkout without a user message. In omp sessions the app starts, omp's own git footer segment is hidden, so the app's line is the only branch shown, and the line is styled to read as part of the status bar. It is for engineers who switch branches outside the session and need to see which branch the agent works on.

## Requirements

### Common

- Text: `⑂ <name>` on a branch, `⑂ detached <sha7>` on a detached HEAD (`<sha7>` = first 7 characters of the commit id) (Q2, changed by Q7). The `branch:` prefix is gone.
- The line is drawn in a muted colour (Q7): see the omp and Claude Code sections. No fixed RGB colour, so it reads on light and dark themes.
- The branch comes from the repository state, never from the harness's own footer.
- The project directory may be the repository root, a subdirectory, or a linked worktree (`.git` is a file with `gitdir: <path>`). Each case shows that checkout's branch.
- Outside a git repository, or when the git state cannot be read: no branch line, no error output, no crash. The session works as before.
- Nothing is written to `~/.omp`, `~/.claude`, a project's `.omp` directory or other user config. Injection only through CLI flags, the session environment, or files in the app's own data directory that those flags point to (PRD constraint).
- No new runtime dependency (for example `jq` or a YAML library). The omp module uses node built-ins only.
- Cursor and other harnesses: out of scope (Q1).

### omp

- On `session_start`, the hook in `resources/status/omp-hook.ts` sets the status line with `ctx.ui.setStatus('seh-git-branch', <text>)` (Q2). This was checked in an experiment with omp 19.4.8.
- Muted colour: the hook colours the text with the muted / dim colour of omp's theme when the hook context offers a theme API. Without one the text is plain, with no raw ANSI codes (Q7).
- During the session, the hook watches the git directory that holds this checkout's `HEAD` (`fs.watch` on the directory, filtered to `HEAD`). It does not watch the `HEAD` file itself, because git replaces `HEAD` by rename. On a change it sets the status line again, with no user message.
- Cheap: one watcher per session, no polling, no process spawned per change. Several events for one checkout update the line once. An unchanged branch does not call `setStatus` again.
- The watcher is closed on `session_shutdown` and does not keep the omp process alive.
- No `ctx.ui`, or the directory cannot be read or watched: no status line, other hook behaviour unchanged.
- An omp subagent (same process, its own copy of the module) does not start a second watcher and does not set the status.
- omp's own git footer segment is hidden in omp sessions the app starts (Q6):
  - Before launch, the app reads, read-only, the effective `statusLine.leftSegments`, `statusLine.rightSegments` and `statusLine.showHookStatus` with the session's own omp command and environment, in the project directory (`omp config get <key> --json`), so the global layer, the project layer and an `OMP_PROFILE` all count.
  - When a list contains `git`, the app passes `--config=<overlay>` next to `--hook`. The overlay sets only the lists that contain `git`, each equal to the effective list without `git`, other entries in the same order. It sets no other key.
  - The overlay file lives in the app's data directory (Electron `userData`), is named by its content, and stays there, so a rerun of the session's command (resume, 036) finds it.
  - No overlay, and omp's git segment stays, when: no list contains `git`; `showHookStatus` is `false` (the app's line would not show, so the user would see no branch); or the read fails, times out (2 s), or returns something that is not a list of strings. The session still starts; the read never delays the launch by more than the timeout.
  - omp started outside the app is not affected.
- Existing hook behaviour is unchanged: `message_end` usage collection, `before_agent_start` prompt forwarding, and forwarding of `agent_start`, `agent_end`, `tool_approval_requested` and `session_shutdown` to `sehd-hook` with the same arguments and data.

### Claude Code

- The app already passes a `statusLine` through `--settings` (013, `src/main/status/harnessArgs.ts`). That command, `resources/status/claude-statusline.sh`, records usage through `sehd-hook` and then runs the user's own statusline command from `~/.claude/settings.json`.
- When the user has no statusline command of their own: the statusline prints the branch line for the directory in `workspace.current_dir` of the statusline JSON on stdin, dim (SGR 2, reset after the line) (Q7), and the `statusLine` setting has `refreshInterval: 1`. The user checked that without `refreshInterval` Claude Code 2.1.339 does not redraw the line after a checkout, and with it the line updates (feat-a, then main).
- When the user has their own statusline command: their output is shown unchanged, no branch line is added, and no `refreshInterval` is added, so their command runs as before (Q3, open: see below).
- Usage recording from statusline snapshots (013, `src/main/usage/claudeTurns.ts`) stays correct when the line refreshes every second: no duplicated or lost turn records.
- No change to `~/.claude/settings.json` (read-only, as in 013).

### Open questions (decided provisionally, to be confirmed by the user)

- Q3: Claude Code with the user's own statusline: the app does not override it and adds no branch line. This was the coordinator's decision, not answered by the user. Alternative: print the branch line in addition to the user's output.

## Acceptance criteria

- omp session started by the app in a git repository: the status line shows `⑂ <b>`, where `<b>` equals `git rev-parse --abbrev-ref HEAD` at session start.
- omp: after `git checkout <other>` in another shell, the status line equals `⑂ <other>` within about one second, with no user message.
- omp, effective `leftSegments` containing `git` (for example `["pr","git","model"]`, not omp's default): the session's argv has `--config=<path>`, and that file sets `statusLine.leftSegments` to `["pr","model"]` and no other key; `rightSegments` is in the file only when it contains `git`. Live: the footer shows no git segment and the user's other segments in their order.
- omp: no list contains `git`, or `showHookStatus` is `false`, or the read fails or times out: the argv has no `--config`, and the session starts.
- omp: `~/.omp` and the project's `.omp` are byte-identical before and after a session; omp started in a plain terminal still shows its git segment.
- omp: the branch text uses the theme's muted colour when the hook context has a theme API, and is plain text otherwise.
- Claude Code session, user without their own statusline: the line is `ESC[2m⑂ <b>ESC[0m` at start and shows `⑂ <other>` within about two seconds after `git checkout <other>` in another shell, with no user message.
- Claude Code session, user with their own statusline command: the statusline output is exactly that command's output, and the `--settings` JSON has no `refreshInterval`.
- Linked worktree (both harnesses): the line shows that worktree's branch, and a checkout in the worktree updates it.
- Detached HEAD (both harnesses): the line shows `⑂ detached <sha7>`.
- Session started outside any git repository (both harnesses): it starts and works normally, shows no branch line, and prints no error.
- omp: after `session_shutdown`, no watcher remains open for that session. A subagent run does not open a second watcher.
- Existing omp hook events still reach `sehd-hook` with the same arguments and data. `tests/main/ompHook.test.ts` keeps its tests and is extended for `session_start`, the watcher and the new text; its registered-events check is updated to include `session_start`, not removed.
- Claude Code usage records (013) for a turn are the same with the one-second refresh as without it. `tests/main/statuslineArgs.test.ts` is extended, not weakened.

## Architectural decisions

- omp: the fix lives in the existing hook module loaded with `--hook`. The only verified way to show text is `ctx.ui.setStatus`, so the branch is an extra status line, not omp's footer segment.
- omp: omp's git segment is hidden with a per-run `--config` overlay, because omp 19.4.8 has no API to change or refresh it (`ui.setFooter` is a no-op stub, no segment registration, a SIGWINCH does not refresh it). Leaving it would show two branches, one of them stale.
- omp: the overlay is derived from the effective setting read with omp's own `config get`, because an overlay list replaces the user's list (checked: `--config` with `leftSegments` replaces, not merges). A fixed list would drop the user's own layout; parsing the config layers in the app would need a YAML library and miss the project layer and profiles.
- omp: the branch is read from the `HEAD` file in the git directory (`.git` directory or `gitdir:` file, walking up from the project directory). This avoids starting a `git` process on every change and keeps the module free of anything beyond node built-ins.
- omp: a directory watch rather than a file watch, because git replaces `HEAD` by rename and a file watch would lose it.
- `⑂` matches the glyph omp uses for its own git segment, so the line reads as part of the status bar; muted colour keeps it secondary to the harness's own segments.
- Claude Code: the existing 013 statusline command and `--settings` injection are reused. There is no second statusLine and no user-file write. Claude Code has no event for a branch change, so `refreshInterval: 1` is what makes the line redraw.
- Claude Code: the user's own statusline keeps priority over the app's branch line (Q3, provisional).
- No new dependency.
