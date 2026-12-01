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
- Desktop notifications, a dock/launcher badge and a tray icon for sessions that need the user.
- Session archive.
- Agent-driven orchestration: an agent in one session can start child sessions in its workspace, read their state and be woken when they finish a turn.

## Non-goals

None stated

## Success metrics

TBD — not stated by the user

## Constraints

- Platforms: macOS (arm64) and Linux; Windows is out of v1.
- Internal distribution: macOS builds are ad-hoc signed, no notarization.
- Requires system tmux >= 3.4.
- Harness hooks never modify user config files; injection only through CLI flags or session environment.

## Key flows

- Create a project and workspace with a default harness, start sessions in the workspace frame on the canvas.
- Open a session tile to work in its terminal; go back to the canvas while the agent keeps working.
- Close the window or quit with "Leave sessions in background"; return later and reattach.
- See at a glance (tree, canvas, badge, tray, notifications) which sessions need input, and jump to them.
- Review cost per session, workspace and project, including archived items.
- Ask an agent to fan out work into child sessions and continue when they finish.

## Glossary

- Harness: the terminal program a session runs (omp, Claude Code, Cursor Agent), configured as a harness profile.
- Project: top-level group with a default harness and working directory; holds workspaces.
- Workspace: a frame on the project canvas that groups parallel sessions.
- Session: one harness process in tmux, shown as a tile; live, ended (exited / killed) or lost.
- Status: what the agent is doing (starting, working, needs input, idle, error, exited, unknown), reported by harness hooks.
- Unread: a session whose status or output changed since the user last viewed it.
- Archive: soft-deleted sessions and workspaces, kept with their output and cost history.
- API price equivalent: cost computed from public API prices, not what the user was billed.
- Orchestrator / child: a session that started other sessions through `sehd`, and the sessions it started.

## Open questions

- Linux (Ubuntu 24.04 desktop) packaging, notifications, badge and tray verified only in a container; manual check before the first release.
- Wake delivery by paste into the orchestrator pane not yet verified for omp and Cursor Agent; their orchestration stays off until it is.
- Tray icon variants may be hard to tell apart at 16–22 px.
