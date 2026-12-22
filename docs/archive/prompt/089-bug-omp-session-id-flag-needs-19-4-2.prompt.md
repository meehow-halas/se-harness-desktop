# Implementation prompt

## Goal

omp below 19.4.2 starts and stays running; omp 19.4.2+ and Claude Code keep `--session-id` and resume. Spec: `docs/features/089-bug-omp-session-id-flag-needs-19-4-2.feature.md`.

## Order

1. Reproduce with a failing test, then gate the id on the detected version at session start.
2. Raise the omp minimum, update the tests that assume 19.4.0 is ready, update the guide.

## New dependencies

None.

## Existing code to reuse

- `src/main/sessions/sessionService.ts` — `agentIdFlagKind` (also used by resume) and the start path
- `src/main/harness/versions.ts` — `MINIMUM_VERSIONS`, `compareVersions`
- `src/main/harness/profiles.ts` — `detectedVersion`
- `tests/main/agentResume.test.ts` — its omp start test uses `detectedVersion: null` and must set a version
- `tests/main/harnessVersions.test.ts`, `tests/main/harnessService.test.ts` — use 19.4.0 as ready

## What not to change

- Resume argv and resume eligibility by stored id (036)
- Claude Code, Cursor Agent and custom profile start argv
- Database schema and existing rows
- Task 088's uncommitted changes in the launch tree (`docs/guide/harnesses.md`, `src/main/main.ts`, `src/main/status/ompOverlay.ts` and others)
