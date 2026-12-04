# Implementation prompt

## Goal

Unix-socket status endpoint, `sehd-hook` helper and per-session token map with the acceptance tests from requirements.md §9. Spec: `docs/archive/features/008-status-endpoint.feature.md`.

## Order

1. Socket server in main with directory permissions, size limit, JSON validation, token map, event bus, and request/response framing (one JSON response per request; handlers registered by later features, 016).
2. Token generation at session start and env injection through the 005 backend (`SEHD_TOKEN`, `SEHD_SOCKET`, `SEHD_HOOK`); invalidation on `exited`.
3. `sehd-hook <harness> <event>` helper, shipped with the app and listed in the 002 `asarUnpack` so it is a real executable file outside `app.asar`; `SEHD_HOOK` points to the unpacked path.
4. Acceptance tests: 401, 413, 400, foreign token, token after exit, `0700`, helper with no app, event bus routing by harness and event name, request/response round trip and 401 without a handler call, `SEHD_SOCKET` honoured.

## New dependencies

None expected (Node `net` and `crypto`).

## Existing code to reuse

- `brainstorming/poc/endpoint.py` — PoC endpoint shape; reference only.
- Session backend from 005.

## What not to change

- User config files (`~/.claude`, `~/.omp`, `~/.cursor`).
- `brainstorming/**`, `docs/prd.md`, `harness.config.json`, `.seh/**`.
