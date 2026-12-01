---
id: 008-status-endpoint
title: Status endpoint
status: implemented
type: feature
depends: [005-tmux-session-backend]
relates: [002-packaging-and-signing, 009-claude-code-and-omp-status-adapters, 010-cursor-status-adapter, 013-usage-collection-and-pricing, 016-agent-session-orchestration]
tracker:
ui: false
---

# Status endpoint

## Abstract

Harness hooks need one safe local channel to report status and usage events to the app. This feature adds a unix socket endpoint, the shared `sehd-hook` helper that every harness hook calls, and per-session tokens so an event can only change the session it belongs to. Adapters (009, 010) and usage (013) build on it.

## Requirements

- Endpoint: unix socket `<userData>/run/status.sock`; directory mode `0700`.
- Helper `sehd-hook <harness> <event>`: reads JSON from stdin and sends it to the socket with the session token; takes `SEHD_TOKEN` (the session token) and `SEHD_SOCKET` (the socket path) from the session environment; every hook calls it in this form, with the harness name as the first argument; always exits quickly and never blocks the harness (prints `{}` when the harness expects a JSON reply).
- Session status variables: 008 owns their contract: names `SEHD_TOKEN` (the per-session token), `SEHD_SOCKET` (the socket path) and `SEHD_HOOK` (the path of the `sehd-hook` helper), and their per-session values. 008 generates the values at session start and gives them to the 005 spawn, which only passes them into the session environment (`env` prefix).
- Token: 256-bit random per session, passed only in the session environment; never written to files or command arguments.
- Token → session map: an event changes only the session mapped to its token; a `session_id` in the payload never selects the target. The first harness `session_id` is stored; a different one later is logged.
- Limits: payload > 1 MB → 413; invalid JSON → 400; missing or unknown token → 401; token invalidated when the session becomes `exited`.
- Events are delivered to an in-process event bus that adapters subscribe to by harness and event name.
- Request and response: besides one-way events, the endpoint takes a request that gets one JSON response on the same connection, under the same token, size and JSON rules. 008 owns this framing; 016 defines the `sehd` commands that use it.
- Hooks must not modify user config files; injection only through CLI flags or session environment.

## Acceptance criteria

- No token → 401; unknown token → 401.
- An event with session A's token changes only session A, even when its payload names session B.
- After session A is `exited`, its token → 401.
- Payload > 1 MB → 413; malformed JSON → 400.
- The socket directory is `0700` (`stat`) and not readable by another user.
- `sehd-hook` with no app running exits within 1 s with status 0 and does not hang the caller.
- `sehd-hook` prints `{}` on stdout for an event whose harness expects a JSON reply, also when the app is not running.
- After a session's first harness `session_id` is stored, an event with a different `session_id` and the same token is logged and still changes only that session; the stored `session_id` stays the first one.
- An accepted event reaches the event-bus subscribers of its harness and event name, and no subscriber of another harness or event name.
- A request with a valid token gets one JSON response on the same connection; with no or an unknown token it gets 401 and no handler runs.
- `sehd-hook <harness> <event>` reads `SEHD_TOKEN` and `SEHD_SOCKET` from its environment; with `SEHD_SOCKET` pointing to a test socket, the event arrives there.

## Architectural decisions

- Unix socket instead of a TCP/HTTP port (open-risks.md pt 10); Claude HTTP hooks are not used.
- One helper for all harnesses keeps hook commands identical in shape.
- Accepted threat model: same-user processes can read the session env and an agent can spoof its own session's status; no effect on other sessions or files (open-risks.md pt 10).
