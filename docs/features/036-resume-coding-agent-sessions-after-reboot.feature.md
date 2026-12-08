---
id: 036-resume-coding-agent-sessions-after-reboot
title: Resume coding-agent sessions after reboot
status: implemented
type: feature
depends: []
relates: []
tracker:
ui: true
---

# Resume coding-agent sessions after reboot

## Abstract

A session's harness conversation is lost to the app once its tmux session is gone (reboot, tmux server crash) or the harness exits: the session row stays as exited or lost and cannot continue. This task stores the coding agent's own session id on the session row for Claude Code and omp sessions, and restarts the harness on that conversation in the same session row: automatically when the user opens a session that was lost or exited on its own, and through a Resume action for a session the user ended. For engineers who reboot or close their machine with agent work in progress.

## Requirements

- A new migration, version 14 (the current last is 13 in `src/main/db/migrations.ts`), adds a nullable `agent_session_id TEXT` column to `sessions`. Existing rows keep `NULL`.
- Start of a new session whose profile `builtIn` is `claude-code` or `omp`: the app generates a fresh UUID v4, stores it as `agent_session_id` on the inserted row, and passes `--session-id <uuid>` in the harness launch args. This covers every start path, including child sessions started through `sehd` (016).
- `builtIn` `cursor-agent` and custom profiles (`builtIn` null): no id generated, no flag added, `agent_session_id` stays `NULL`. Launch args unchanged.
- A session is resumable when it is not archived (`deleted_at` null), has ended (status shown as exited, killed or lost), and has a stored `agent_session_id`. A running session, an archived session, or a session without a stored id (cursor-agent, custom profiles, sessions started before this change) is never resumed.
- Lost (tmux session gone, `exit_reason` lost, for example after a reboot) and exited (harness process ended without a user action, `exit_reason` null): opening the session resumes it automatically, with no button. These views show no Resume button.
- Killed (ended by the user with End session, `exit_reason` killed): no automatic resume on open. Resume stays a user action, offered in the session menu and in the ended-session banner.
- Automatic resume on open runs at most once per open: a double click, or opening the view again while a resume is in progress, does not start a second resume.
- If an automatic resume fails, the session stays in its ended state and the failure reason is shown to the user. The app does not retry on its own (no loop); opening the session again later is a new attempt.
- Resume starts a new tmux session for the same session row: same `id`, same name and name source, same workspace, same harness profile, same `tmux_name`. The working directory is resolved as at start: the session's `directory`, else the workspace's, else the project's; it must exist.
- Resume launch args: the profile args, the harness hook args (009) and the model value as at start, plus `--resume <uuid>` with the stored id. Never `--session-id`, never the initial prompt.
- After a successful resume the row is running again: `status` running, `exit_code`, `exit_reason`, `ended_at` cleared, `kill_requested` 0. `created_at` and `agent_session_id` unchanged. A new status token is issued and the status becomes `starting` (009), as for a new session.
- An exited or killed session whose dead tmux session still exists (remain-on-exit): its dead tmux session is replaced by the new one under the same name. The stored scrollback (014) stays until the resumed run ends and stores its own.
- Resume fails with a plain message and leaves the row unchanged (still ended) when: tmux is not allowed (guard), the profile no longer exists or its binary is not found, the profile's `builtIn` is no longer `claude-code` or `omp`, the directory no longer exists, or tmux does not create the session.
- If the harness refuses the id (for example no transcript for it), the new pane exits and the session ends again as usual; the harness's message is in its output. No app-side transcript check.
- Usage and cost (013) for a resumed session go on the same session id. A resumed session's first turn records only that turn: no usage from before the resume is counted again.
- Out of scope: cursor-agent; sessions started before this change; resuming several sessions at once; auto-resume at app start (resume happens only when the user opens a session or uses Resume); changing `src/main/status/router.ts` harness session id handling.
- Versioning: minor bump `0.9.0` → `0.10.0` in `package.json` and `package-lock.json`, with a `CHANGELOG.md` entry under `[0.10.0]` (approved by the user). The Implementer does the bump.

## Acceptance criteria

- Migration: on a database at the previous last version, applying migrations adds `sessions.agent_session_id` (nullable TEXT); existing rows read `NULL`; the migration version is one above the previous last.
- Claude Code start: launching a new session with a `claude-code` profile runs argv containing `--session-id <uuid>` exactly once, where `<uuid>` is a valid UUID equal to the row's `agent_session_id`; two starts get two different ids.
- omp start: same as Claude Code for an `omp` profile: `--session-id <uuid>` once in argv, equal to the stored id.
- Cursor Agent and custom profile start: argv contains neither `--session-id` nor `--resume`; `agent_session_id` is `NULL`.
- Resume of a Claude Code session: argv contains `--resume <stored uuid>` and does not contain `--session-id`; it contains the hook args; it does not contain the initial prompt.
- Resume of an omp session: argv contains `--resume <stored uuid>` and does not contain `--session-id`.
- Resume runs in the resolved session directory (session, else workspace, else project).
- After resume the session list shows the same session id and name with status running; no new session row exists for the workspace.
- Reboot scenario: a Claude Code (and an omp) session is running; the tmux server is gone (reboot simulated by killing the app's tmux server); the app reconciles and the session shows as lost; opening the session starts it with `--resume <stored uuid>` in the same directory, without any button press, and the row is running again with the same id and name.
- Exited case: a session whose harness exited on its own (dead pane present, `exit_reason` null) is resumed when opened, without any button press; the dead tmux session is replaced, the new pane runs the resume command.
- No Resume button: the view of a lost or exited session with a stored id shows no Resume button.
- Single run: a double click on a lost or exited session, or opening its view again while its resume is in progress, starts exactly one resume (one tmux create, one `--resume` argv).
- Auto-resume failure (how the reason is shown: see the UX/UI decisions): when the automatic resume fails, the row stays ended with its previous exit fields, the failure reason is visible to the user, and no further resume is attempted until the user opens the session again.
- Resume is not offered, not started on open, and is refused by the main process for: a running session, an archived session, a session with `agent_session_id` `NULL`.
- Resume failure (missing directory, missing profile, binary not found, profile no longer claude-code/omp, tmux create failure): the call returns an error with a plain message and the row stays ended with its previous exit fields.
- Cost after resume: in a resumed Claude Code session, the first turn's usage record equals that turn's usage only (no record carries usage from before the resume).
- Statusline counters after resume: whether Claude's statusline counters reset or continue after `--resume` is verified against a real resumed Claude Code session, not assumed, and `src/main/usage/claudeTurns.ts` handles the observed behaviour; the observation is recorded in the task log.
- Ended-by-user: a session ended with End session (`exit_reason` killed) is not resumed when opened; it offers Resume in the session menu and in the ended-session banner, and Resume resumes it like an exited one.
- sehd child start: a `claude-code` session started through `sehd` (016) has `--session-id <uuid>` in argv equal to its stored `agent_session_id`.
- `package.json` and `package-lock.json` version is `0.10.0`; `CHANGELOG.md` has a `[0.10.0]` entry naming this task.
- UX: the view of a lost or exited session with a stored id shows no Resume button; opening it shows "Resuming session…" with `role="status"` and `aria-busy="true"` until the resume ends.
- UX: while a resume runs, the stored screen stays visible and no second resume control is enabled; double click or re-opening shows no second progress element.
- UX: after a successful resume the view shows the live terminal and keyboard focus is in the terminal.
- UX: when a resume fails, the view shows the ended content plus an error banner (`role="alert"`) with the reason, no Retry button, and no further resume starts until the user opens the session again.
- UX: a session ended with End session shows, after opening, the banner "This session was ended. The output is read-only." with a Resume button, and the session menu has a Resume item; neither starts a resume without a user action.
- UX: Resume (button and menu item) is absent for a running session, an archived session, a session without a stored id, and in the lost and exited views.
- UX: while a manual Resume runs, the Resume button has `aria-busy="true"` and cannot be pressed again; on failure the reason appears in an error banner and the button is usable again.
- UX: the Resume button and menu item are keyboard operable (Tab, Enter/Space; menu arrows) and have the accessible name "Resume".

## Architectural decisions

- The agent session id is generated by the app, not read from hooks, so it exists before the harness first reports and survives a reboot in the database. `--session-id` (claude, omp) is the only way both harnesses accept an id chosen by the caller.
- Resume reuses the session row and `tmux_name` (`seh-<id>`) instead of creating a new session: the user sees one session with one history and one cost line. The previous tmux session is always gone (lost) or dead (exited), so the name is free once a dead one is removed.
- The id flags are added by the session service per `builtIn`, next to the existing hook args; harness profiles and their user-editable args are not changed.
- Automatic resume on open only for lost and exited sessions: the user did not choose to stop them, so opening one means continuing it. A session the user ended stays ended until the user asks for Resume.
- Resume goes through the same start queue as starts (`SessionService.start`), so it never races a start or another resume.
- Do not change `src/main/status/router.ts` harness session id logic; the stored id is the contract, the router's in-memory id stays as it is.
- Do not change how cursor-agent sessions start.

## UX/UI decisions

- Lost and exited views (stored id, not archived): opening resumes automatically; no Resume button in LostView or the ended banner for these — the user asked for "open and it is back".
- While an auto-resume runs: text "Resuming session…" in `role="status"` with `aria-busy="true"`; the stored screen (Preview) stays visible so the view does not blank; on success the live terminal replaces the view and focus moves to the terminal.
- No second resume action while one runs (`isDisabled` + `aria-busy` on menu items and banner); re-opening or double click joins the run in progress, the UI adds no second call.
- Failure: the view stays ended; the stored screen and the project-details link come back; `Banner tone="error"` `role="alert"` with the plain reason "Could not resume this session: <reason>" and a line that opening the session again tries again. No Retry button, no timer, no retry loop; a new attempt only on a new open.
- Killed (End session): opening shows the read-only output with the existing `endedBannerText` "This session was ended. The output is read-only."; no auto-resume. Resume is a default-variant Button in the banner and a Resume item in the session menu, shown only for killed, stored id, not archived; hidden (not disabled) otherwise.
- Manual Resume keeps the label "Resume" with `aria-busy` while running; the failure reason goes in the same error Banner (`role="alert"`); the session stays killed; focus stays on the Resume button.
- No confirmation dialog: resume is not destructive.
- Reuse: `src/renderer/ui/Button.tsx`, `Banner.tsx`, `Menu.tsx` / `RowMenu.tsx`; `src/renderer/sessions/SessionTile.tsx` (`endedBannerText`, Preview); `LostView.tsx`; `SessionDialogs.tsx` (error Banner pattern).
