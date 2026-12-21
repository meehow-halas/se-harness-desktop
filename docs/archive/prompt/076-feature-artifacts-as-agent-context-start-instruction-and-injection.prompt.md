# Implementation prompt

## Goal

Claude Code and omp sessions start with the artifact instruction and the active artifacts (32 KB budget); `sehd artifact context` returns the current set; the Artifacts tab shows when the context changed since start; the subagent check is done and logged.

## Order

1. Active-set computation (flags, folder coverage, visibility, path order, 32 KB budget with overflow list) and `sehd artifact context`.
2. Start argv for Claude Code and omp; remember per session what was injected.
3. "Changed since start" notice in the Artifacts tab.
4. Live subagent check in Claude Code and omp; record the result in the log.

## New dependencies

None.

## Existing code to reuse

- `src/main/status/harnessArgs.ts` — per-harness start arguments.
- `src/main/main.ts` — session launch, where harness arguments and env are assembled.
- The 074 store and the 075 tab.
- 075 UI parts: the banner component, text scope badges and the per-node `context` switch (reuse for the notice and the disabled-on state).

## What not to change

- Status hooks (`claudeSettingsJson`, omp hook module), the statusline helper, `src/main/status/ompOverlay.ts`.
- Argv of Cursor Agent and custom-profile sessions.
