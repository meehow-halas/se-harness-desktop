# Implementation prompt

## Goal

Sessions started without a name get a one-time name from their first qualifying prompt (initial prompt at start, else first hook-reported prompt); user names and Rename behaviour unchanged. See `docs/features/021-session-auto-name-from-first-prompt.feature.md`.

## Order

1. Data: per-session name source (`default` | `auto` | `user`) with a migration; existing rows become `user`. Start with a given name and Rename set `user`. Ask the user before applying the migration (project rule on schema changes).
2. Pure name derivation + qualifying-prompt check, with unit tests (length cut, word boundary, multi-line, `/`, `[sehd]`, empty).
3. Auto-name at start from the initial prompt (005 / 016 `sehd session start`), so `sehd` prints the derived name.
4. Auto-name from hooks: Claude Code `UserPromptSubmit` and Cursor `beforeSubmitPrompt` payload `prompt`; omp: verify which omp hook event carries the user prompt and send only that text from the omp hook; if none exists, document it and leave omp on the default name.
5. Push the new name through the existing rename update path to the renderer, `sehd session list` and other name consumers; check tile, bar, child badge.

## New dependencies

None.

## Existing code to reuse

- `src/main/sessions/sessionStore.ts` — `rename`, `countForWorkspace` (numbering stays)
- `src/main/sessions/sessionService.ts` — start flow with `initialPrompt`, rename flow
- `src/main/sessions/ipc.ts` — rename IPC and session DTO
- `src/main/status/adapters.ts`, `src/main/status/monitor.ts`, `src/main/status/router.ts` — hook event intake (payload already parsed there)
- `resources/status/omp-hook.ts` — omp events sent to `sehd-hook`
- `src/main/db/migrations.ts` — migration list

## What not to change

- Rename dialog, F2, tile menu, New session dialog (006 D12, D21)
- Default-name rule "<harness> <n>" and its per-workspace numbering (005)
- tmux session names
- Status mapping of `UserPromptSubmit`, `beforeSubmitPrompt`, `agent_start` (009, 010)
- `resources/status/sehd-hook` envelope and the 008 socket contract
- User harness config files (hooks only via CLI flags / session env)
