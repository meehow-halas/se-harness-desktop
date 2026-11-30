# se-harness-desktop — PRD

> Note for agents: a section that reads `TBD — not stated by the user` is no constraint. Treat it as "nothing stated" and never report a conflict with it. Report a conflict only against a stated non-goal or a stated scope line. Do not fill a `TBD` section yourself.

Headings stay in English so tools and agents find them. Section content is written in `agents.contentLanguage` from `harness.config.json` (`conversation` = the conversation language).

## Purpose

Desktop app (Electron) for running several AI agent sessions in parallel. Users organize work into projects and workspaces. Each session is a terminal with one harness. Agents keep working in the background while the user is away, and the app shows each session's status and cost and lets the user return to any session at any time.

## Users

Software engineers, mainly.

## Scope

- Projects and workspaces, each with a default harness.
- Sessions as terminals (PTY), one harness per session. Supported harnesses: omp, Claude Code, Cursor Agent.
- Sessions keep running in the background; closing the view hides the terminal without stopping the process.
- Per-session status and cost, aggregated up to workspace and project level.
- Unread marking for sessions whose status or output changed since last viewed.
- Session archive.

## Non-goals

None stated

## Success metrics

TBD — not stated by the user

## Constraints

TBD — not stated by the user

## Key flows

TBD — not stated by the user

## Glossary

TBD — not stated by the user

## Open questions

TBD — not stated by the user
