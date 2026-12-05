---
id: 010-cursor-status-adapter
title: Cursor status adapter
status: done
type: feature
depends: [005-tmux-session-backend, 008-status-endpoint, 009-claude-code-and-omp-status-adapters]
relates: [003-harness-profiles, 011-status-display-aggregation-and-unread, 013-usage-collection-and-pricing, 014-session-archive]
tracker:
ui: true
---

# Cursor status adapter

> **WiP:** Cursor Agent is hidden from the harness choices (project, workspace and new-session dialogs, `src/renderer/harnessChoices.ts`). It is not an orchestrator (`ORCHESTRATOR_HARNESSES`). Cursor support is not required now: no open items are tracked for it, in this or other tasks, until it is taken up again (user decision 2026-12-04). omp covers the Cursor licence.

## Abstract

Cursor Agent has no per-session hook flag and no "waiting for approval" event, so it needs its own adapter. This feature writes an environment-gated `.cursor/hooks.json` into the project (with the user's consent and a diff preview), maps Cursor hook events to statuses, and detects `needs_input` by reading the terminal only while a tool call is pending.

## Requirements

- Project `.cursor/hooks.json`: each app entry runs `sh -c '[ -n "$SEHD_HOOK" ] && exec "$SEHD_HOOK" cursor <event> || echo {}'`, i.e. the 008 contract `sehd-hook <harness> <event>` with harness `cursor`; no absolute paths, no token. A Cursor started outside the app sends nothing.
- The file is written when a project with a Cursor harness (project, workspace or session) is created or first gets one, after the user sees a diff preview and agrees. An existing file is merged per event (app entries added), never overwritten. Declining leaves the file untouched and the project shows Cursor status as "Status off" (per the approved UX decision K2); the Cursor profile in Settings > Harnesses shows only the version warning.
- Removal: when the project is hard-deleted (014), only the app's entries are removed, after consent. No `.git/info/exclude` entry; committing the file is the user's choice.
- Cursor sessions start interactive (never `-p`) with `--trust`.
- Mapping: `sessionStart` → `starting`; `beforeSubmitPrompt` → `working`; `stop` → `idle`; `sessionEnd` → `exited`. `exited` on kill comes from 005.
- `needs_input` detection: `beforeShellExecution` / `preToolUse` opens a candidate window; `afterShellExecution` / `stop` / `sessionEnd` closes it. Only inside the window, poll `capture-pane -p` (last ~20 lines) every 500 ms against patterns from the adapter config file `resources/adapters/cursor.json`: `Run this command\?`, `Waiting for approval\.\.\.`, `\(esc or n\)`. Match → `needs_input`; match gone → `working`.
- Window open longer than 4 s with no match → weaker "possible waiting" variant of `needs_input`, shown distinctly in the UI.
- Turn end not reported (Q9, same rule as 009 Q4): a session in `working` moves to `idle` only when for 60 s it receives no hook event (no `stop`, no `sessionEnd`) and its tmux output does not change (`window_activity` of its pane unchanged) (Q10); it then moves to `idle` with the annotation "may be out of date" (shown by 011); the next hook event clears it. Inside an open candidate window the 4 s "possible waiting" rule applies instead.
- Provider for usage (Q11): the `model` from the `stop` payload is mapped to a provider by the model-to-provider mapping in the 013 price table; a model not in the mapping gets provider `unknown`.
- Trust dialog: `starting` longer than 10 s → screen read for `Workspace Trust Required` → `needs_input`.
- Version: `cursor_version` from `sessionStart` (and the `--version` output checked by 003) is compared with the list of versions whose dialog patterns are tested; a version that is not on the list shows a warning on the profile, not blocking; the time fallback keeps working. The tested list is a configuration list in `resources/adapters/cursor.json`; each entry is an exact version string as Cursor prints it (for example `2026.11.22-e9042b2`) and matches only that exact string, with no ranges, prefixes or "newer than" rule; its starting values are `2026.11.22-e9042b2`, the version used in the PoC (brainstorming/feasibility.md, brainstorming/poc/cursor-poc/hooks.log), (user decision 2026-12-01: `2026.12.01-2cce722` was added with a fixture to be recorded with the snapshot script; removed on 2026-12-03 because no fixture was recorded; `2026.12.02-5c6ebdc` was added in its place with a live fixture on 2026-12-03).
- Regression: plain `capture-pane` fixtures per tested Cursor version in the repo, a unit test of the matcher, and a manual snapshot script that runs Cursor in tmux, forces a non-allowlisted command and saves a fixture.

## Acceptance criteria

- Creating a project with Cursor shows the diff preview; accepting writes or merges the file; existing unrelated entries remain byte-identical.
- Running `cursor-agent` by hand in that directory without the app env produces no events at the endpoint.
- In a live Cursor session: prompt → `working`, reply → `idle`, approval dialog → `needs_input`, answer → `working`, `/exit` → `exited`.
- The tested list ships with `2026.11.22-e9042b2` and `2026.12.02-5c6ebdc`, each with a stored `capture-pane` fixture on which the matcher tests pass; `2026.12.02-5c6ebdc` gives no profile warning.
- Matcher tests pass on the stored fixtures; text matching a pattern printed outside a candidate window does not change status.
- A window open > 4 s without a pattern yields "possible waiting".
- A `working` session with no hook event and no tmux output change for 60 s and no open candidate window shows `idle` with "may be out of date"; while output keeps changing it stays `working`; the next event clears the annotation (Q9, Q10).
- A Cursor usage record gets its provider from the model name through the 013 price-table mapping; an unknown model gives provider `unknown` (Q11).
- A `cursor_version` not in the tested list shows a profile warning; the match is on the exact string (`2026.11.22-e9042b2` on the list gives no warning, `2026.11.22-0000000` or `2026.11.23-e9042b2` does).
- With a `cursor_version` not in the tested list, the time fallbacks still apply: a candidate window open > 4 s without a match yields "possible waiting", and the 60 s idle rule still moves a silent `working` session to `idle` with "may be out of date".
- An app entry in `hooks.json` invokes the helper with harness `cursor` and the event name (`sehd-hook cursor <event>`).
- UX: After Save of a project or workspace with a Cursor harness and a known directory, the dialog "Set up Cursor status tracking?" opens with a labelled diff region and buttons "Don't set up" and "Add hooks"; initial focus is on "Add hooks"; the project exists whichever is chosen.
- UX: When the directory is unknown at Save, the same dialog opens at the first Cursor session start in that directory, after "Start session" and before attaching; it is asked once per effective directory.
- UX: The consent text names the target path, says hooks run only in sessions started by the app, says other entries are unchanged, and says the app's sessions skip Cursor's workspace trust prompt.
- UX: For a new file the diff shows "New file" with "+" lines; for a merge it shows only changed events with "+" lines marked as added in text, not only by colour.
- UX: The diff region is a keyboard-focusable scroll area with an accessible name.
- UX: "Add hooks" disables both buttons, shows "Adding hooks…" with aria-busy, then closes the dialog and shows the toast "Cursor status tracking is on for <project>".
- UX: "Don't set up" and Esc leave the file untouched, show the toast "Cursor status tracking is off for <project>…", and the dialog is not shown again for that directory.
- UX: After a decline, the session slot shows "Status off" with an icon and tooltip (not "Unavailable"), and the Edit dialogs show a Banner with "Set up…" that reopens the dialog.
- UX: A hooks.json that is not valid JSON shows a role="alert" Banner "Could not read <path>/.cursor/hooks.json. It is not valid JSON (line <n>). The file was not changed…" with "Don't set up" and "Try again"; the file stays byte-identical.
- UX: A write failure keeps the dialog open with a role="alert" Banner "Could not write … The file was not changed." and "Try again".
- UX: No app-side trust dialog exists; a Cursor trust prompt shows Needs input with tooltip "Cursor is asking to trust this folder".
- UX: Needs input shows "Needs input" and a bell icon; the possible variant shows "Maybe needs input" ("Input?" in narrow slots) with outlined icon and dashed border; Starting, Working, Idle and Exited each have text and icon; no status relies on colour alone.
- UX: After 4 s with no pattern match the Badge changes to "Maybe needs input" without Banner, sound or focus change, and returns to "Working" or "Needs input" when resolved.
- UX: A cursor_version outside the tested list shows a "Warning" Badge on the Cursor profile with the text in D9; the profile stays usable.
- UX: Hard-deleting a project (014) shows "Remove status hooks from … ?" with a removed-lines diff, "Keep entries" (initial focus) and "Remove entries"; a failure shows a Banner and does not block deleting the project.
- UX: All new dialogs trap focus, close on Esc, have targets at least 24 px and a visible focus ring.

## Architectural decisions

- Env-gated project file instead of `--plugin-dir`, which does not fire `beforeSubmitPrompt` or `stop` (open-risks.md pt 2).
- Terminal reading only inside a hook-opened window avoids false alarms (open-risks.md pt 1).
- Patterns and tested-version list live in the adapter config file `resources/adapters/cursor.json`, not in code.
- Consent preview needs UI; the Designer owns its look.

## UX/UI decisions

- D1 Consent trigger. A Dialog "Set up Cursor status tracking?" opens (a) after Save of a project, workspace or edit that gives a Cursor harness an effective working directory with no app entries yet, and (b) when the directory is not known at Save (project without a directory) or a session starts in another directory: at the first start of a Cursor session in that directory, after "Start session" (006 D12) and before attaching. Asked once per effective directory. A file that already holds all app entries opens nothing. The project or workspace and the session start whichever answer is given. After (a) focus goes to the new or edited tree node.
- D2 Consent wording. Title "Set up Cursor status tracking?". Body: "<app name> can show what Cursor is doing (working, idle, needs input). To do this it adds hook entries to <path>/.cursor/hooks.json. The entries run only in sessions started by <app name>; Cursor started anywhere else sends nothing. Your other entries are not changed." Then: "Sessions started by <app name> also skip Cursor's workspace trust prompt for this folder." Then: "Whether to commit this file is up to you; <app name> does not change git." Body linked with aria-describedby.
- D3 Diff preview. Read-only monospace region labelled "Changes to .cursor/hooks.json", about 12 lines high, scrollable, tabindex 0. Unified diff: new file shows "New file" with all lines prefixed "+"; a merge shows only changed events with 2 lines of context and the heading "Existing entries are kept as they are". Added lines have "+" and visually hidden "added" text; colours from tokens. Over 200 lines: "Showing the first 200 of <n> lines".
- D4 Choices and focus. Buttons left to right: "Don't set up", "Add hooks" (primary, initial focus). Esc = "Don't set up". While writing: both disabled, "Adding hooks…", aria-busy. Success: dialog closes, toast "Cursor status tracking is on for <project>" (role="status").
- D5 Decline. File not touched. Toast "Cursor status tracking is off for <project>. You can turn it on in the project settings." Remembered per effective directory; no repeated prompt. Project and sessions work normally; the Cursor session slot shows "Status off" (D9). Edit project and Edit workspace dialogs show an info Banner "Status tracking for Cursor is off in this folder." with a button "Set up…" that reopens D1.
- D6 Merge or write error. Existing file cannot be merged: dialog opens in error state, no diff, Banner (role="alert"): "Could not read <path>/.cursor/hooks.json. <reason>. The file was not changed. Fix the file and try again, or continue without status tracking." Reasons: "It is not valid JSON (line <n>).", "The "hooks" entry has an unexpected shape.", "Permission denied.", "The file is read-only." Buttons "Don't set up" and "Try again". Write failure after "Add hooks": "Could not write <path>/.cursor/hooks.json. <reason>. The file was not changed." dialog stays open. Dismissing counts as D5.
- D7 No app trust dialog. `--trust` used silently and disclosed in D2. When "Workspace Trust Required" appears after 10 s of starting, the session shows Needs input (D8) with reason "Cursor is asking to trust this folder" in the Badge tooltip and the open view's status text; the user answers in the terminal.
- D8 Status labels (text and icon, never colour alone). Adapter supplies, 011 renders. Starting: "Starting", hourglass icon. Working: "Working", activity icon. Idle: "Idle", check-circle icon. Needs input: "Needs input", bell icon, filled Badge with stronger weight than Idle. Possible waiting: "Maybe needs input", outlined bell icon, dashed Badge border. Exited: "Exited". Short forms for narrow slots: "Input", "Input?". Icons have text alternatives, static (no spin). Tooltip Needs input: "Cursor is waiting for your approval." Tooltip possible: "Cursor may be waiting for you. The app could not read the prompt."
- D9 Status off and version warning. Declined or failed setup: slot text "Status off" with slashed-circle icon, tooltip "Status tracking for Cursor is off in this folder. Set it up in the project settings." The word "Unavailable" is not used for it. A Cursor version whose exact string is not on the tested list (`resources/adapters/cursor.json`): Cursor profile in Settings > Harnesses shows Badge "Warning" and row text "Cursor Agent <version> has not been tested for status detection. Status may be less accurate." Not blocking; shown per profile; disappears when the version is in the tested list.
- D10 Fallback after 4 s. No message, Banner, sound or focus change. After 4 s with no pattern match the Badge changes from "Working" to "Maybe needs input" (D8); returns to "Working" when the window closes, or becomes "Needs input" on a match.
- D11 Removal at hard delete (with 014). After 014 confirms deleting a project: Dialog "Remove status hooks from <path>/.cursor/hooks.json?" with the D3 diff region (removed lines prefixed "-" with visually hidden "removed"). Body "Only the entries added by <app name> are removed. Your other entries stay." Buttons "Keep entries" (initial focus) and "Remove entries". Failure: D6-style Banner "Could not update …"; project deletion does not wait on it. Component is shared with the consent dialog's diff (mode "Remove").
- D12 Accessibility. Focus trap, Esc cancels, focus returns as in D1; targets at least 24 px (28 preferred); diff region has an accessible name and is keyboard scrollable; status never colour-only; errors role="alert", success role="status"; tokens only.
- D13 UI text. Short plain English; error = what happened + what to do; strings centralized, no i18n library; <app name> from the app name constant.
- D14 Reuse. Button, Dialog, Badge, Banner, Field (003), toast (004/006). New feature components (not shared): CursorHooksConsentDialog, HooksDiff. Statuses render through the 011 slot, not a new component.
