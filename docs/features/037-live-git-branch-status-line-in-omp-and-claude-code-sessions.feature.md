---
id: 037-live-git-branch-status-line-in-omp-and-claude-code-sessions
title: Live git branch status line in omp and Claude Code sessions
status: todo
type: feature
depends: []
relates: []
tracker:
ui: false
---

# Live git branch status line in omp and Claude Code sessions

## Abstract

omp reads the git branch for its footer only at startup and on agent events, not when `HEAD` changes. After a `git checkout` in another shell, the footer keeps showing the old branch until the next user message. Claude Code shows no branch at all. The app adds a status line to omp and Claude Code sessions that shows the current git branch of the session's project and updates after a checkout without a user message. It is for engineers who switch branches outside the session and need to see which branch the agent works on.

## Requirements

### Common

- Text: `branch: <name>` on a branch, `branch: detached <sha7>` on a detached HEAD (`<sha7>` = first 7 characters of the commit id) (Q2).
- The branch comes from the repository state, never from the harness's own footer.
- The project directory may be the repository root, a subdirectory, or a linked worktree (`.git` is a file with `gitdir: <path>`). Each case shows that checkout's branch.
- Outside a git repository, or when the git state cannot be read: no branch line, no error output, no crash. The session works as before.
- Nothing is written to `~/.omp`, `~/.claude` or other user config. Injection only through CLI flags or the session environment (PRD constraint).
- No new runtime dependency (for example `jq`). The omp module uses node built-ins only.
- Cursor and other harnesses: out of scope (Q1).

### omp

- On `session_start`, the hook in `resources/status/omp-hook.ts` sets the status line with `ctx.ui.setStatus('seh-git-branch', <text>)` (Q2). This was checked in an experiment with omp 19.4.8.
- During the session, the hook watches the git directory that holds this checkout's `HEAD` (`fs.watch` on the directory, filtered to `HEAD`). It does not watch the `HEAD` file itself, because git replaces `HEAD` by rename. On a change it sets the status line again, with no user message.
- Cheap: one watcher per session, no polling, no process spawned per change. Several events for one checkout update the line once. An unchanged branch does not call `setStatus` again.
- The watcher is closed on `session_shutdown` and does not keep the omp process alive.
- No `ctx.ui`, or the directory cannot be read or watched: no status line, other hook behaviour unchanged.
- An omp subagent (same process, its own copy of the module) does not start a second watcher and does not set the status.
- omp's own `⑂ <branch>` footer segment stays as omp renders it: there is no verified API to change it.
- Existing hook behaviour is unchanged: `message_end` usage collection, `before_agent_start` prompt forwarding, and forwarding of `agent_start`, `agent_end`, `tool_approval_requested` and `session_shutdown` to `sehd-hook` with the same arguments and data.

### Claude Code

- The app already passes a `statusLine` through `--settings` (013, `src/main/status/harnessArgs.ts`). That command, `resources/status/claude-statusline.sh`, records usage through `sehd-hook` and then runs the user's own statusline command from `~/.claude/settings.json`.
- When the user has no statusline command of their own: the statusline prints the branch line for the directory in `workspace.current_dir` of the statusline JSON on stdin, and the `statusLine` setting has `refreshInterval: 1`. The user checked that without `refreshInterval` Claude Code 2.1.339 does not redraw the line after a checkout, and with it the line updates (feat-a, then main).
- When the user has their own statusline command: their output is shown unchanged, no branch line is added, and no `refreshInterval` is added, so their command runs as before (Q3, open: see below).
- Usage recording from statusline snapshots (013, `src/main/usage/claudeTurns.ts`) stays correct when the line refreshes every second: no duplicated or lost turn records.
- No change to `~/.claude/settings.json` (read-only, as in 013).

### Open questions (decided provisionally, to be confirmed by the user)

- Q3: Claude Code with the user's own statusline: the app does not override it and adds no branch line. This was the coordinator's decision, not answered by the user. Alternative: print the branch line in addition to the user's output.

## Acceptance criteria

- omp session started by the app in a git repository: the status line shows `branch: <b>`, where `<b>` equals `git rev-parse --abbrev-ref HEAD` at session start.
- omp: after `git checkout <other>` in another shell, the status line equals `branch: <other>` within about one second, with no user message.
- Claude Code session, user without their own statusline: the line shows `branch: <b>` at start and `branch: <other>` within about two seconds after `git checkout <other>` in another shell, with no user message.
- Claude Code session, user with their own statusline command: the statusline output is exactly that command's output, and the `--settings` JSON has no `refreshInterval`.
- Linked worktree (both harnesses): the line shows that worktree's branch, and a checkout in the worktree updates it.
- Detached HEAD (both harnesses): the line shows `branch: detached <sha7>`.
- Session started outside any git repository (both harnesses): it starts and works normally, shows no branch line, and prints no error.
- omp: after `session_shutdown`, no watcher remains open for that session. A subagent run does not open a second watcher.
- Existing omp hook events still reach `sehd-hook` with the same arguments and data. `tests/main/ompHook.test.ts` keeps its tests and is extended for `session_start` and the watcher; its registered-events check is updated to include `session_start`, not removed.
- Claude Code usage records (013) for a turn are the same with the one-second refresh as without it. `tests/main/statuslineArgs.test.ts` is extended, not weakened.

## Architectural decisions

- omp: the fix lives in the existing hook module loaded with `--hook`. The only verified way to show text is `ctx.ui.setStatus`, so the branch is an extra status line, not omp's footer segment.
- omp: the branch is read from the `HEAD` file in the git directory (`.git` directory or `gitdir:` file, walking up from the project directory). This avoids starting a `git` process on every change and keeps the module free of anything beyond node built-ins.
- omp: a directory watch rather than a file watch, because git replaces `HEAD` by rename and a file watch would lose it.
- Claude Code: the existing 013 statusline command and `--settings` injection are reused. There is no second statusLine and no user-file write. Claude Code has no event for a branch change, so `refreshInterval: 1` is what makes the line redraw.
- Claude Code: the user's own statusline keeps priority over the app's branch line (Q3, provisional).
- No new dependency.
