---
id: 016-agent-session-orchestration
title: Agent-driven session orchestration
status: done
type: feature
depends: [004-projects-and-workspaces, 005-tmux-session-backend, 006-terminal-view-and-session-actions, 008-status-endpoint, 009-claude-code-and-omp-status-adapters, 010-cursor-status-adapter, 011-status-display-aggregation-and-unread]
relates: [002-packaging-and-signing, 003-harness-profiles, 007-background-run-and-app-exit, 012-notifications-badge-and-tray, 013-usage-collection-and-pricing, 014-session-archive, 015-cost-presentation]
tracker:
ui: true
---

# Agent-driven session orchestration

## Abstract

An agent in one session (the orchestrator) can start other sessions (children) in its workspace with a short prompt, read their state, and be woken when a child ends a turn, so it can start dependent work after a dependency is done. It is driven from the agent through a `sehd` CLI, not from new management UI, and runs in the app main process, so it works while the window is closed. This gives seh fan-out (`/_shipit`, multi-key `/_runit`) and plain requests such as "start 2 sessions, one does X, the other Y" in every supported harness, not only in Claude Code Desktop. The app is the broker: children never talk to each other or to the orchestrator.

## Requirements

- Roles: any live session that is not a child may act as an orchestrator; a session started through `sehd session start` is a child of the session whose token made the call. The relation is stored with the child and survives app restart.
- `sehd` CLI: shipped with the app as a real executable (like `sehd-hook`, 008; added to the 002 `asarUnpack` list) and callable by name inside every app session (the app puts its directory on `PATH` in the session environment). It talks to the app over the 008 socket, using its request/response framing, and authenticates with the session's `SEHD_TOKEN`; it reads `SEHD_TOKEN` and `SEHD_SOCKET` from its environment only. Output is JSON on stdout; a refusal exits non-zero with a one-line reason on stderr. Commands:
  - `sehd session start --prompt <text> [--name <name>] [--harness <profile>] [--model <model>]`: starts a child in the orchestrator's workspace and working directory, prints the child's id and name. Harness defaults to the orchestrator's harness profile; any of the three v1 harnesses is allowed. Name defaults to the 005 rule. The prompt is the child's first turn, passed through the profile's initial prompt template (003) as one argument (005; no shell interpretation of the prompt text). When that template is empty, the prompt is delivered by the wake paste once the child first reaches `idle`. `--model` goes through the profile's model template (003).
  - `sehd session list`: the sessions of the caller's workspace with id, name, harness, status (011 set), lifecycle (live, `exited` with code or reason), orchestrator id (or none), start time and time of the last turn end.
  - `sehd session get <id>`: one session of the caller's workspace with the `list` fields; `last_reply` holds the last assistant reply text from the turn-end hook payload: Claude Code `Stop.last_assistant_message` (009), omp `agent_end.messages` (last assistant message, taken by the 009 hook module); Cursor's `stop` payload has no reply text, so Cursor gives `null`. Transcripts are not parsed (013).
  - `sehd session wait [--timeout <s>]`: blocks until the next wake event for the caller, prints the batched events and marks them delivered (they are then not pasted); exits 0 with an empty list on timeout.
- Scope: `list`, `get` and `wait` read only the caller's workspace; `start` creates only in it. No command can read or change a session of another workspace.
- Limits, enforced by the app: a child cannot start sessions (`start` from a child's token is refused); an orchestrator has at most N live children at once, N from Settings ("Max child sessions per orchestrator"), default 10, range 1–10 (10 is the hard ceiling; Settings can only lower it) (Q1); `start` is refused when the harness profile is unavailable, when tmux is refused (005), or when the caller's harness is not enabled as orchestrator. No confirmation dialog in the app: the user's request to the agent is the consent.
- Cursor child without status hooks: a Cursor Agent child in a directory without the app's `.cursor/hooks.json` entries (010 consent declined or not asked yet) starts without any dialog and shows "Status off" (010 D9); `start` succeeds and prints a warning on stderr that the child's status, and so its wake events, are off. The 010 consent dialog is never opened for a child; consent stays a user action in the project UI (010 D5).
- Wake events: a child's change to `idle`, `error` or `exited` is queued for its orchestrator; a change to `needs_input` (or any other status) is not a wake event (Q2). Events from several children are batched into one wake message.
- Wake delivery (primary): the app types the wake message into the orchestrator's pane (`tmux paste-buffer -p` then Enter) only when the orchestrator is `idle` and its input line is empty (checked with `capture-pane` against a per-harness pattern from the adapter config file: 009 `claude-code.json` / `omp.json`, 010 `cursor.json`; not code). If the input line cannot be classified, it counts as not empty. After the orchestrator becomes deliverable the app waits a short batching window (2 s) before sending. The message is one line, starts with `[sehd]`, names each changed child (name, id, new status, exit code where present) and points to `sehd session list`.
- Wake delivery (secondary): events consumed by a running `sehd session wait` of that orchestrator are not pasted.
- Pending: while events are queued and not deliverable, the orchestrator tile shows "N pending events"; a "Send now" action delivers them at once by the same paste, without the idle check (explicit user choice). It is refused while the input line holds text, so the user's draft is not sent with the events.
- Orchestrator end: when the orchestrator is `exited`, archived or deleted, its queued events are dropped and its children keep running; their relation to it stays.
- App exit and restart: with the window closed the app keeps orchestrating (007). After Quit with "Leave sessions in background" orchestration pauses (no daemon); children keep running in tmux. At next app start, after reconciliation (005, 007), each live orchestrator that had at least one live child at quit gets one wake message saying the app restarted and pointing to `sehd session list`.
- Harnesses: Claude Code must work as orchestrator in this task. omp and Cursor Agent are enabled as orchestrator per harness by a flag in their adapter config file, set only after their wake live check passes; until then `start` from them is refused with a reason naming the harness. Children may run on any of the three harnesses.
- Canvas UI: children start in the orchestrator's workspace frame (004 grid placement, like any new session). A child tile shows a badge "← <orchestrator name>" (the orchestrator's current name). An orchestrator tile shows its live-child count and the pending indicator. No separate frame, no arrows, no new tree nodes (the tree has no session nodes, 004).
- Settings: "Max child sessions per orchestrator" field (default 10, range 1–10; a value above 10 is not accepted; stored in the 001 `settings` table) (Q1).
- Notifications: a child raises no Idle notification (012); its orchestrator is woken instead. Needs input and Error notify as for any session. 016 supplies the child relation to the 012 check.
- Threat model as 008: same-user processes can read a session's env; the token lets a caller act only as its own session, within the limits above.

## Acceptance criteria

- From a live Claude Code session, `sehd session start --prompt "say hi"` starts a session in the same workspace and working directory, the child receives "say hi" as its first turn, and the command prints its id and name as JSON.
- Without `--harness`, the child uses the orchestrator's harness profile; with `--harness` naming another available v1 profile, it uses that one.
- `sehd session start` with the token of a child is refused (non-zero exit, reason on stderr) and starts no session.
- With the setting at 3, the fourth concurrent `start` from one orchestrator is refused; after one child is `exited`, the next `start` succeeds. With the default setting the eleventh is refused. The Settings field does not accept a value above 10 or below 1 (Q1).
- A child that moves to `needs_input` queues no wake event; its later move to `idle` does (Q2).
- `sehd session list` / `get` from a session in workspace A never return a session of workspace B; `get <id of a B session>` is refused.
- `sehd` without `SEHD_TOKEN`, or with an unknown token, is refused (008 rules) and changes nothing.
- When two children end their turns while the orchestrator is `working`, the orchestrator receives exactly one `[sehd]` message naming both, after it becomes `idle`.
- While text is typed in the orchestrator's input line, no message is pasted and the tile shows "N pending events"; "Send now" delivers the batch.
- While `sehd session wait` runs in the orchestrator, a child turn end makes it print that event and exit 0, and the same event is not pasted afterwards.
- With the window closed, a child turn end still wakes the orchestrator.
- After Quit → "Leave sessions in background" and restart, an orchestrator with live children gets one restart wake message; children kept running.
- After the orchestrator is ended, its children keep running and no message is pasted into its dead pane.
- A child tile shows "← <orchestrator name>" and updates after the orchestrator is renamed; the orchestrator tile shows its live-child count.
- `start` from omp or Cursor Agent is refused with a reason naming the harness until its adapter config enables orchestration; with the flag on, it works as for Claude Code.
- `last_reply` is the last reply text for a Claude Code child (`Stop.last_assistant_message`) and for an omp child (`agent_end.messages`), and `null` for a Cursor Agent child; no transcript file is read.
- A Cursor Agent child started in a directory without the app's hook entries starts with no dialog, shows "Status off", and `start` prints the warning on stderr.
- A child whose profile has an empty initial prompt template receives its prompt by paste when it first reaches `idle`.
- A hidden child moving to `idle` raises no desktop notification; moving to `needs_input` raises one (012).
- Live checks during implementation, results recorded in the log: (1) paste-buffer wake into idle Claude Code, omp and Cursor Agent: a multi-word one-line message arrives as one turn; behaviour while working and with typed input; the per-harness empty-input pattern; (2) initial prompt in interactive mode for all three harnesses (`--help` shows a positional prompt for each; the check confirms the first turn runs), including a prompt that starts with `-` (whether `--` ends options for each CLI) and, for omp, one that starts with `@`; the built-in templates (003) are adjusted to the result; fallback if a harness fails: the first prompt is delivered by the wake paste once the child first reaches `idle`; (3) `sehd session wait` as a background command in Claude Code CLI and interactive omp; (4) last-reply text from omp `agent_end.messages` in a live omp session (optional; `null` if not usable); (5) Claude Code `Stop.last_assistant_message` on the tested version 2.1.326 (the field is in the PoC record `brainstorming/poc/events.log`). omp and Cursor orchestration flags are switched on only for a harness whose check (1) passed.
- UX: A child tile header shows a Badge "← <orchestrator name>" between the name and the status Badge, with the full text in the tooltip; after the orchestrator is renamed the text updates, and after the orchestrator ends it reads "← <name> (ended)".
- UX: An orchestrator tile footer shows "· N children" for N ≥ 1 live children and nothing for 0; the 015 cost slot keeps its 56 px.
- UX: With events pending, the orchestrator tile footer shows "N pending events" ("1 pending event" for one) with an icon and a "Send now" button; with none pending, neither is shown. Neither relies on colour alone.
- UX: "Send now" is also an item in the tile "⋯" menu while events are pending, is reachable by keyboard through the menu (ContextMenu / Shift+F10), and the footer button has tabindex="-1", so the canvas stays one tab-stop group.
- UX: The tile primary accessible name includes ", child of <orchestrator name>", ", N children" and ", N pending events" when they apply, and the badge, count and "Send now" add no nested interactive element inside the primary tile button.
- UX: A polite live region announces "N pending events for <name>" when events become pending and "Events sent to <name>" after delivery; announcements are not repeated for each child within the 2 s batching window.
- UX: A failed "Send now" shows the toast "Could not send events to <name>. <reason>" and the pending indicator stays.
- UX: Settings > General has a number field "Max child sessions per orchestrator" (min 1, max 10, default 10) with the hint "How many live child sessions one agent can run at once. 10 is the maximum. Applies to new sessions only."; an invalid value shows "Enter a whole number from 1 to 10." and the last saved value is kept; it saves without a Save button and shows "Could not save this setting. Try again." on failure.
- UX: The sidebar tree shows no session, child or orchestrator node and no frame or arrow connects orchestrator and children.

## Architectural decisions

- The app is the broker: se-harness fan-out needs only spawn, list/get and wake; children never wait on or report to siblings, so no inter-session message bus (user decision).
- Wake by bracketed paste into an idle orchestrator with an empty input line, batched, with a visible pending state; `sehd session wait` is an optional secondary path for harnesses that run background commands (user decision 1).
- No daemon: orchestration lives in the main process and pauses while the app is quit; one restart wake covers missed events (user decision 2; requirements.md §10 B rejected a custom daemon).
- CLI first, over the 008 socket and token. An MCP layer is not part of this task (user decision 3: optional thin layer later).
- App-enforced limits (child cannot spawn, per-orchestrator cap) regardless of what a skill asks; `/_shipit` keeps its own `--max 4` (user decision 6).
- Relation shown on the canvas only (badge and count), no tree or frame changes (user decision 5).
- se-harness changes (detecting `SEHD_SOCKET`, mapping `start_session` / `list_sessions` / `get_session` / `wake_when_done`) are a separate task in the se-harness repo (`docs/backlog/se-harness-desktop-session-fanout.md`); this task defines the `sehd` contract they call.
- `last_reply` from the turn-end hook payload, not from transcripts (013 rule kept; user decision 2026-12-01).
- A Cursor child without hooks starts with "Status off" and a stderr warning, never a consent dialog (user decision 2026-12-01).
- Children raise no Idle notification; the wake replaces it (user decision 2026-12-01).
- Do not change user harness config files; the initial prompt and any injection go only through CLI arguments or session environment (008).

## UX/UI decisions

- **D1 Child tile badge.** The child's tile header gets an "orchestrator" Badge (shared 003/011 Badge) in the slot between the name and the 011 status Badge; text "← <orchestrator name>", truncated, full text in the tooltip. Not interactive (no nested interactive element in the tile, 006 D1). Follows renames. When the orchestrator is ended, archived or deleted, the badge stays with the last known name plus " (ended)" (the relation survives). Reason: the relation is visible on the canvas only; the tree has no sessions.
- **D2 Orchestrator tile indicators.** Footer (24 px, 006 D1): lifecycle text, then "· N children" (live count, hidden at 0), text not colour only. When events are pending, a second item "N pending events" ("1 pending event") with a clock icon and a "Send now" small Button. The 56 px cost slot (015 D1b) stays at the right edge and never shrinks. When the footer is short, the child count truncates first, then the lifecycle text; the pending indicator, "Send now" and the cost slot are never truncated. "Send now" is a sibling button, not nested in the primary tile button.
- **D3 Tile menu.** "Send now" is also in the tile "⋯" menu (006 D4), only while events are pending. "⋯" keeps tabindex="-1", the canvas stays one tab-stop group (004 D26); the keyboard route to "Send now" is the tile menu (ContextMenu / Shift+F10 on the focused tile). The footer button has tabindex="-1", reachable by mouse and the menu.
- **D4 Accessible name.** Primary tile name: "<name>, <status label>[, unread][, child of <orchestrator name>][, N children][, N pending events]", in that order, each only when it applies. No extra tab stops.
- **D5 Live announcements.** One polite live region (role="status"; reuse 011's if present, else one new) announces "N pending events for <name>" when the count goes 0→n and "Events sent to <name>" after "Send now" or an automatic paste; debounced to the 2 s batching window.
- **D6 Send now result.** After "Send now" the indicator and button disappear and the live region speaks. Failure (pane gone, tmux refused): error toast "Could not send events to <name>. <reason>", the indicator stays. Shared toast. Refused while the input line holds text: the same toast ("the input line has text: send or clear it, then Send now"), the events stay queued.
- **D7 No new tree or frame UI.** No session nodes in the tree, no separate frame, no arrows; the child opens in the same frame via 004 grid placement. The only UI outside tiles is the Settings field (D8).
- **D8 Settings field.** Settings > General gets a section "Agent orchestration" at the end of the General page. One Field, native number input "Max child sessions per orchestrator", min 1, max 10, step 1, default 10. Hint: "How many live child sessions one agent can run at once. 10 is the maximum. Applies to new sessions only." Saved on blur or Enter in the 001 `settings` table, no Save button (like 007). Invalid value (empty, <1, >10, not whole) gives inline error "Enter a whole number from 1 to 10." and the last saved value is kept. Save failure reverts with "Could not save this setting. Try again." Lowering the value does not end running children.
- **D9 Refusals are CLI only.** A refused `sehd` call (limit, child spawning, harness not enabled as orchestrator) shows nothing in the app UI; the reason goes to stderr for the agent. The same holds for the warning of a Cursor child without hooks ("Status off"). Reason: no dialog or toast the user did not ask for.
- **D10 Orchestrator states.** No child count when it has no live children (the badge on its ended children remains). No extra visual state for restart orchestration; the restart wake is a normal pending/sent event. Badge and count render only from known data.
- **D11 Reuse.** Badge, Button, Field, toast and live region from 003/004/006/011; tile header/footer slots (006 D1), tile menu (006 D4), canvas keyboard model (004 D26), shared status label map (011). No new shared components; only extensions of SessionTile (orchestrator badge, footer items) and one Settings section. Strings are centralised (no i18n library, 003).
