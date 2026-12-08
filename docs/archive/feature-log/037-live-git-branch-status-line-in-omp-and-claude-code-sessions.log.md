# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-08 | architect | user decision | Q1: show the branch line in omp and Claude Code sessions (not Cursor). |
| 2026-12-08 | architect | user decision | Q2: status key `seh-git-branch`; text `branch: <name>`; detached HEAD `branch: detached <sha7>`. |
| 2026-12-08 | architect | user decision | Q3: open. Provisional: the user's own Claude statusline is not overridden; no branch line and no refreshInterval then (coordinator's decision, not answered by the user). |
| 2026-12-08 | architect | spec | Spec and prompt written; title, type feature, ui false and spec confirmed through the launching skill.<br>omp: `ctx.ui.setStatus` + `fs.watch` on the git dir holding HEAD; Claude: reuse the 013 statusline helper + `refreshInterval: 1` (src/main/status/harnessArgs.ts:25, resources/status/claude-statusline.sh).<br>depends: none; no new dependency; minor bump expected. |
| 2026-12-08 | architect | user decision | Q4: minor version bump approved ("Yes, bump minor"); the Implementer does not ask again. Q3 stays open with the spec's default. |
| 2026-12-08 | implementer | start | Worktree off: work in launch checkout. Status in progress. Phases: omp, claude-statusline, usage check. |
| 2026-12-08 | implementer | consultant | C2.1, C2.2 (omp): fixed (stop function clears timer, closes prior watcher). C1.1, C1.2 (statusline): fixed. C1.3: not fixed, current_dir read by sed does not decode JSON escapes (v1 limit). |
| 2026-12-08 | implementer | fix | C1.3 fixed: current_dir read past escaped characters and unescaped (`\\`, `\"`, `\/`). New test: directory name with a quote and a backslash. Then `\uXXXX` and surrogate pairs decoded too, in awk (POSIX): octal escapes into `printf %b`. Test: escaped and raw names. CHANGELOG line added by implementer on request (Unreleased, Changed). |
| 2026-12-08 | implementer | implementation | Files: resources/status/omp-hook.ts, resources/status/claude-statusline.sh, src/main/status/harnessArgs.ts, tests/main/ompHook.test.ts, tests/main/statuslineArgs.test.ts, package.json and package-lock.json (0.11.0). Tests: ompHook, statuslineArgs, claudeStatusline pass (33). Not run live: omp 19.4.8 and Claude Code 2.1.339 sessions, linked worktree in statusline, usage check (phase 3). |
| 2026-12-08 | reviewer | review | Review started (in review). Tests ompHook, statuslineArgs, claudeStatusline, claudeTurns pass (42). No open ❌; waiting for user acceptance. Not verified live: omp 19.4.8, Claude Code 2.1.339, linked worktree, refresh usage check. Q3 still open. |
| 2026-12-08 | reviewer | review | Final review accepted by user ("Tak, akceptuję"). No open ❌. ⚠️ Not verified live: omp 19.4.8, Claude Code 2.1.339, linked worktree, refresh usage check; Q3 open. Status done. |
| 2026-12-08 | architect | proposed spec | Update request (user): "tak, wyłączyć git branch w stopce omp i ostylować nasze. zaktualizuj w takim razie 037".<br>Proposed spec and prompt below; spec/prompt files unchanged until user approval. Open: Q5 (reopen + move from archive), Q6 (overlay), Q7 (text, colour). |

### Proposed spec (2026-12-08, pending approval)

````markdown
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
````

### Proposed prompt (2026-12-08, pending approval)

````markdown
# Implementation prompt

## Goal

omp and Claude Code sessions started by the app show `⑂ <name>` (or `⑂ detached <sha7>`) in a muted colour for the session's project. The line updates after a checkout made in another shell, with no user message. In omp sessions the app starts, omp's own git footer segment is hidden through a per-run `--config` overlay. Spec: `docs/features/037-live-git-branch-status-line-in-omp-and-claude-code-sessions.feature.md`.

The first round (branch line, watcher, Claude refresh) is already in the working tree. This round changes the text and colour and adds the omp overlay.

## Order

1. Text and colour in both places: `⑂ <name>` / `⑂ detached <sha7>`; omp through the hook context's theme when present, plain otherwise; Claude helper with SGR 2 and reset. Update the existing tests' expected text; do not drop cases.
2. omp overlay: read the effective `statusLine.leftSegments`, `statusLine.rightSegments`, `statusLine.showHookStatus` with the session's omp command, env and project cwd (2 s timeout); build the overlay (lists containing `git`, without `git`, order kept); write it content-named under `userData`; add `--config=<path>` to the omp args. Tests: run the arg / overlay builder with a fake omp command (an external-boundary stub that prints JSON), with a list that is not omp's default, and with the no-git, `showHookStatus: false`, failing, timing-out and malformed cases.
3. Live check in omp 19.4.8: footer without git segment and the user's other segments in order; `~/.omp/agent/config.yml` unchanged; resume of an omp session still starts. Claude Code 2.1.339: dim line, update after checkout.

## Things to verify (not confirmed)

- Whether the 19.4.8 hook context has a theme API (for example `ctx.ui.theme.fg('dim', text)` or a `muted` colour) and whether `setStatus` renders it.
- That a `--config` overlay wins over the project layer (`<cwd>/.omp`) as well as the global one.
- That `--config` and `--hook` work together in one run, and that `--prepaint` being skipped with an overlay (omp `--help`) causes no visible problem.
- How a session's omp command is resolved from its harness profile (custom path, wrapper), so the read uses the same binary and env (`OMP_PROFILE`).
- Where launch args are built (`src/main/main.ts:315`, `harnessHookArgs` is synchronous) and how resume (036) reruns the command, so the overlay file exists then.

## New dependencies

None. No YAML library: the overlay holds two flat keys and can be written as JSON-compatible YAML flow lists. The omp module uses node built-ins only. The sh helper must not need `jq`.

## Existing code to reuse

- `resources/status/omp-hook.ts` — the hook module, `branchLine`, `startBranchWatch`, `fieldsOf`, `isSubagent`.
- `src/main/status/harnessArgs.ts` — `harnessHookArgs`, `claudeSettingsJson`, `shellQuote`, `ompHookModulePath`.
- `resources/status/claude-statusline.sh` — the 013/037 helper.
- `src/main/usage/userStatusline.ts` — the user's command (read-only).
- `tests/main/ompHook.test.ts`, `tests/main/statuslineArgs.test.ts` — extend these. Do not delete or weaken existing cases.

## What not to change

- `~/.omp`, a project's `.omp`, `~/.claude/settings.json` and any other user file: never written. `omp config set` is never called.
- The data and arguments the omp hook sends to `sehd-hook` for its existing events.
- The user's own Claude statusline output and its refresh behaviour (no `refreshInterval` when they have a command).
- Any omp setting other than the two segment lists.
- `asarUnpack` in `package.json` already covers `omp-hook.ts` and `claude-statusline.sh`. Do not move these files.
- Cursor launch arguments.
- Versioning: 0.11.0 is unreleased and has the `CHANGELOG.md` `[Unreleased]` entry for 037 (minor approved, Q4). Extend that entry; do not bump again.
````

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-08 | architect | user decision | Q5: reopen 037: files moved back from docs/archive to docs/features, docs/prompt, docs/feature-log; status todo. User: "Tak, przenieś". |
| 2026-12-08 | architect | user decision | Q6: hide omp git footer segment via per-run --config overlay built from effective config (lists without git), with the listed exceptions. User: "Tak, ukryj". |
| 2026-12-08 | architect | user decision | Q7: text `⑂ <name>`, detached `⑂ detached <sha7>`; omp muted theme colour, plain-text fallback; Claude Code SGR 2. User: "tak". |
| 2026-12-08 | architect | user decision | Q8: proposed spec and prompt approved as a whole. User: "Tak, zatwierdzam". |
| 2026-12-08 | architect | spec | Spec and prompt overwritten with the approved proposal (Q8), read back: status todo.<br>omp: hide git segment via --config overlay from effective `omp config get` (Q6); text `⑂ <name>` / `⑂ detached <sha7>`, muted (Q7).<br>depends: none; no new dependency; extend 0.11.0 CHANGELOG entry, no new bump (Q4). Q3 still open. |
| 2026-12-08 | implementer | start | Round 2 (Q6, Q7). Worktree off: work in launch checkout. Status in progress. Phases: text+colour, omp overlay. |
| 2026-12-08 | implementer | user decision | Q9: omp 19.4.8 uses leftSegments/rightSegments only with preset custom; overlay sets statusLine.segmentOptions.git (showBranch/Staged/Unstaged/Untracked false) instead, reads only showHookStatus. User: "Tak, segmentOptions". |
| 2026-12-08 | implementer | blocked | Phase 1 text+colour: `⑂ <name>` / `⑂ detached <sha7>`; omp `ui.theme.fg('muted')` (verified in 19.4.8), plain fallback; Claude SGR 2 + reset. Consultant continue.<br>C1.1, C1.2 (awk \u decode in claude-statusline.sh, round-1 code, malformed/lone-surrogate input): skipped, valid JSON unaffected.<br>Phase 2 overlay (Q9): src/main/status/ompOverlay.ts, harnessArgs async with launch (sessionService.ts, main.ts). Live: git segment hidden (preset default and custom), overlay over project layer, ~/.omp/agent/config.yml unchanged. Consultant continue.<br>C2.2 fixed: temp + rename. C2.1 skipped: read ≤2 s per spec, ~70 ms measured.<br>Stop: full vitest fails on untouched code, also on clean HEAD: tests/main/projectStore.test.ts (frame geometry 272≠784), tests/renderer/criteria.dom.test.ts (IconName set). Status stays in progress.<br>Files: resources/status/omp-hook.ts, resources/status/claude-statusline.sh, src/main/status/ompOverlay.ts (new), src/main/sessions/sessionService.ts, src/main/main.ts, tests/main/ompHook.test.ts, tests/main/statuslineArgs.test.ts, tests/main/ompOverlay.test.ts (new), tests/main/sessions.test.ts. Not run live: Claude Code 2.1.339 dim line, omp resume in the app. |
| 2026-12-08 | implementer | implementation | Resumed after 039 (stale tests) done. Full vitest: 1792 passed. One earlier full run failed tests/main/agentResume.test.ts "pane-died of another pane" (STUB_SLEEP 1 timing under load); passes 5/5 alone and in the next full run; its service has no status port, so the async harnessArgs is not involved.<br>Launch checkout (worktree off). Files as in the previous row; Q9 overlay replaces the spec's segment-list overlay (spec text not updated). |
| 2026-12-08 | reviewer | review started | Round 2 review started (in review). Launch checkout (worktree off). |
| 2026-12-08 | reviewer | review | Tests ompHook, statuslineArgs, ompOverlay, sessions, claudeStatusline, claudeTurns pass (110); typecheck OK.<br>Open for user (Q10): spec omp overlay reqs/AC (feature.md:41-44, 64-65) not met as written; implemented per Q9 (segmentOptions.git, src/main/status/ompOverlay.ts:16); spec text not updated.<br>⚠️ CHANGELOG.md:9 still says `branch: <name>`; not live: Claude Code dim line, omp resume in app; Q3 open. Status in review, waiting. |
| 2026-12-08 | reviewer | user decision | Q10: Q9 supersedes feature.md:41-44 and AC :64-65 (⚠️, not ❌); Architect updates spec text later. User: "Tak, akceptuję". |
| 2026-12-08 | reviewer | review | Final review accepted by user ("Tak, akceptuję"). No open ❌. Tests 110 pass, typecheck OK.<br>⚠️ omp overlay per Q9/Q10, spec text pending Architect; CHANGELOG.md:9 still `branch: <name>`; not live: Claude Code dim line, omp resume in app; Q3 open.<br>Status done; git ops disabled, changes uncommitted in launch checkout. |
