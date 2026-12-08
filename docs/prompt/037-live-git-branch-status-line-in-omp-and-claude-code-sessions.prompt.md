# Implementation prompt

## Goal

omp and Claude Code sessions started by the app show `branch: <name>` (or `branch: detached <sha7>`) for the session's project. The line updates after a checkout made in another shell, with no user message. Spec: `docs/features/037-live-git-branch-status-line-in-omp-and-claude-code-sessions.feature.md`.

## Order

1. omp: branch read (root, subdirectory, linked worktree, detached HEAD, no repo) and `session_start` with `ctx.ui.setStatus('seh-git-branch', …)`. Then the directory watcher with debounce, change-only updates, unref, close on `session_shutdown`, and the subagent guard. Extend `tests/main/ompHook.test.ts` using real temp git repositories (`git init`, `git checkout -b`, `git worktree add`), not mocked file contents.
2. Claude Code: the branch line in the statusline command when the user has no command of their own, and `refreshInterval: 1` in the `--settings` statusLine only in that case. Extend `tests/main/statuslineArgs.test.ts`: run the real helper with a JSON stdin whose `workspace.current_dir` points to a temp repo, and with and without a user command.
3. Check that 013 usage turns stay correct with one-second snapshots (`src/main/usage/claudeTurns.ts`), live in omp 19.4.8 and Claude Code 2.1.339 sessions in the app: checkout in another shell, worktree, no repo.

## Things to verify (not confirmed)

- Which directory the omp `session_start` context gives for the project (a `cwd` field on `ctx`, or `process.cwd()`). Use the session's project directory.
- Whether an omp subagent gets `session_start`, and whether `isSubagent` (`resources/status/omp-hook.ts:45`) already identifies it then.
- How the sh helper reads `workspace.current_dir` from the JSON without `jq`. If the field cannot be read, fall back to the helper's working directory. Spawning `git` once per refresh in the helper is acceptable.
- Whether repeated identical statusline snapshots change turn closing in `claudeTurns.ts` ("first snapshot after Stop").

## New dependencies

None. The omp module uses node built-ins only. The sh helper must not need `jq`.

## Existing code to reuse

- `resources/status/omp-hook.ts` — the hook module, `fieldsOf`, `isSubagent`, and the existing `pi.on` registrations.
- `src/main/status/harnessArgs.ts` — `claudeSettingsJson` (statusLine injection, `shellQuote`), `harnessHookArgs`, `OMP_HOOK_EVENTS`.
- `resources/status/claude-statusline.sh` — the 013 helper (usage to `sehd-hook`, then the user's command).
- `src/main/usage/userStatusline.ts` — the user's command (read-only).
- `tests/main/ompHook.test.ts`, `tests/main/statuslineArgs.test.ts` — extend these. Do not delete or weaken existing cases.

## What not to change

- `~/.omp`, `~/.claude/settings.json` and any other user file: never written.
- The data and arguments the omp hook sends to `sehd-hook` for its existing events.
- The user's own statusline output and its refresh behaviour (no `refreshInterval` when they have a command).
- `asarUnpack` in `package.json` already covers `omp-hook.ts` and `claude-statusline.sh`. Do not move these files.
- Cursor launch arguments.
- Versioning: the change is under `resources/` and `src/` and adds behaviour, so it is a minor bump. The user approved the minor bump ("Yes, bump minor"; see the log); do not ask again. Follow `CLAUDE.md` Versioning (one bump per unreleased set, `package.json`, `package-lock.json`, `CHANGELOG.md`).
