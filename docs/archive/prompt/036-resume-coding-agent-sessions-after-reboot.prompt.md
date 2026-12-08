# Implementation prompt

## Goal

Claude Code and omp sessions store an app-generated agent session id and start with `--session-id <uuid>`; an ended, non-archived session with a stored id is resumed in the same session row with `--resume <uuid>`, also after a reboot: automatically on open for lost and exited sessions, via a Resume button for killed (user-ended) ones. Version 0.10.0.

## Order

1. Data: migration 14 (`agent_session_id`), session store read/insert/resume-reset of the row (`src/main/sessions/sessionStore.ts`), DTO field or a derived `resumable` flag in `src/shared/api.ts`.
2. Start: id generation and `--session-id` for `claude-code` / `omp` in `SessionService.startOne` (`src/main/sessions/sessionService.ts:153`); tests on argv and stored id per builtIn, including a cursor-agent negative.
3. Resume in main: `SessionService.resume(id)` through the start queue; replace a dead tmux session; reset the row; status token + `started`; IPC + preload (`src/main/sessions/ipc.ts`). Tests: argv contract, refusal cases, row unchanged on failure, reboot scenario (lost via reconcile, then resume).
4. Cost: make sure a resumed Claude session's first turn does not re-count earlier usage (`src/main/usage/claudeTurns.ts` keeps the last snapshot per app session id in memory; verify how Claude's statusline counters behave after `--resume`).
5. UI: auto-resume on open for lost / exited sessions (no Resume button there), guarded against a second run while one is in progress, failure reason shown and no retry loop; Resume button in the session menu and ended-session banner only for killed sessions. Details per the UX/UI decisions section the Designer adds (`src/renderer/sessions/sessionMenu.ts`, `SessionTile.tsx`, `LostView.tsx`). Keep the single-run guard in main too (start queue), not only in the renderer.
6. Version 0.10.0 in `package.json` / `package-lock.json`, `CHANGELOG.md` `[0.10.0]` entry.

## New dependencies

None (`node:crypto` `randomUUID` is already used).

## Existing code to reuse

- `src/main/sessions/sessionService.ts` — `startOne` (env, command build, tmux create, status port), `resumeSurvivors` (cwd resolution), `startQueue`.
- `src/main/sessions/command.ts` — `buildSessionCommand`.
- `src/main/sessions/tmuxServer.ts` — `createSession`, `killSession`, `hasSession`.
- `src/main/db/migrations.ts` — migration 6 / 12 pattern for `ALTER TABLE sessions ADD COLUMN`.
- `src/renderer/sessions/sessionMenu.ts` — `menuActionsFor` per status.

## What not to change

- `src/main/status/router.ts` — harness session id handling.
- Cursor Agent start path and `src/main/status/harnessArgs.ts` hook args.
- Harness profile args and `src/main/harness/profiles.ts` built-in seeds.
- Existing migrations 1–13.
