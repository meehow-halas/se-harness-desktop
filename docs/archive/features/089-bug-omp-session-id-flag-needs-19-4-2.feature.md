---
id: 089-bug-omp-session-id-flag-needs-19-4-2
title: omp sessions exit at once with "unknown flag: --session-id" on omp below 19.4.2
status: in review
type: bug
depends: []
relates: [036-resume-coding-agent-sessions-after-reboot, 088-feature-tool-activity-setting-for-omp-sessions]
tracker:
ui: false
---

# omp sessions exit at once on omp below 19.4.2

## Abstract

The app passes `--session-id <uuid>` to every new omp session (036), but omp accepts that flag only from 19.4.2. On the declared minimum, 19.4.0, and on 19.4.1, the session exits at once and cannot be used. The omp minimum is raised to 19.4.2 and the flag is passed only to versions that accept it, so older omp still starts. For users who run an omp older than 19.4.2.

## Requirements

- Steps to reproduce: use omp 19.4.0 (GitHub release) and start an omp session in the app.
- Actual: the session exits at once with `Error: unknown flag: --session-id`.
- Expected: the session starts and stays running.
- Environment: omp 19.4.0; app version 0.23.0 (from `package.json`); OS unknown.
- The omp minimum version is 19.4.2. 19.4.0 and 19.4.1 show the existing below-minimum warning; they are not blocked.
- A new session gets an agent session id, stored and passed as `--session-id`, only when its profile's `builtIn` is `omp` and the profile's detected version is 19.4.2 or newer. Otherwise: no flag, no stored id.
- A detected version that could not be read counts as older: no flag, no stored id.
- A session without a stored id is not resumable, as in 036 (no Resume, no automatic resume).
- A session that already has a stored id is resumed with `--resume <id>` as today, whatever omp version is detected now. Stored ids are not cleared or rewritten.
- The rule covers every start path, including child sessions started through `sehd`.
- Claude Code behaviour is unchanged, including with a below-minimum or unread version. Cursor Agent and custom profiles are unchanged.
- `docs/guide/harnesses.md` states minimum 19.4.2 for omp and that sessions started on an older omp cannot be resumed.

## Acceptance criteria

- omp profile, detected 19.4.0 or 19.4.1: start argv has no `--session-id`; `agent_session_id` is `NULL`; the rest of the argv (profile args, hook args, config args, model, prompt) is as before.
- omp profile, detected 19.4.2, and a newer one (for example 19.5.0): `--session-id <uuid>` appears exactly once and equals the stored id.
- omp profile, detected version unread: no `--session-id`; `agent_session_id` is `NULL`.
- Claude Code profile, detected version below 2.1.326 or unread: `--session-id <uuid>` is still passed and stored.
- An ended omp session without a stored id is not resumable and a resume call is refused.
- An ended omp session with a stored id resumes with `--resume <id>` and no `--session-id`, with detected 19.4.2 and also with detected 19.4.0.
- Harness status: omp 19.4.0 and 19.4.1 give the warning naming 19.4.2; 19.4.2 and newer are ready.
- A real omp 19.4.0 started by the app stays running (manual check, recorded in the log).
- `docs/guide/harnesses.md` shows 19.4.2 and the resume limit for older omp.

## Architectural decisions

- The gate uses the profile's stored detected version, the same value the warning uses; no extra `--version` run per start. It is probed at app start and on profile edit, so after an omp upgrade or downgrade while the app runs, the old value applies until the next probe.
- The first version with `--session-id` is its own value, separate from the omp minimum: they are equal now, but a later raise of the minimum must not withdraw the flag from versions that accept it.
- Resume is not gated by version: an id stored before a downgrade may name a real conversation, and omp decides. An id stored by a start that failed with this bug names no conversation; its resume ends as 036 describes for a refused id. No migration.
- No UI change beyond the existing warning and the existing absence of Resume.
