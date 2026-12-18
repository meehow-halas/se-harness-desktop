---
id: 076-feature-artifacts-as-agent-context-start-instruction-and-injection
title: "Artifacts as agent context: start instruction and injection"
status: done
type: feature
depends: [074-feature-artifacts-scoped-markdown-store-and-sehd-artifact-commands, 075-feature-artifacts-tab-tree-preview-drag-to-harness-context-toggle]
relates: [077-feature-review-notes-on-artifact-previews, 078-feature-export-artifacts-as-md-or-zip, 016-agent-session-orchestration]
tracker:
ui: true
---

# Artifacts as agent context: start instruction and injection

## Abstract

An agent can only use artifacts if it knows they exist, and the user wants some artifacts to act like rules or AGENTS.md while others stay passive. This task gives Claude Code and omp sessions, at start, a short instruction about `sehd artifact` and the content of the artifacts whose `context` flag is on, within a size limit. It also tells the user in the Artifacts tab when the context changed after the session started.

## Requirements

- At session start, Claude Code and omp get `--append-system-prompt` with:
  - a short instruction: artifacts exist, how to use `sehd artifact` and the `artifact:/<path>` reference, and to change artifacts only when the user asks;
  - the content of the active artifacts: files with `context` on, or under a folder with `context` on, that the session can see (074), in path order, at most 32 KB in total; the active artifacts that do not fit are listed by reference with the instruction to read them before working.
- A folder's `context` flag covers its visible subtree; a node under a folder with the flag on cannot be excluded on its own.
- `sehd artifact context` returns the current active set (references and content within the same limit), so the agent can refresh during a session.
- Changes after the start are not injected automatically. The Artifacts tab (075) of a session shows a notice when the active set or its content differs from what the session got at start.
- Injection only through CLI flags; no user config file is written (PRD constraint).
- Cursor Agent and custom-profile sessions get no instruction and no artifacts; their argv is unchanged.
- Live check: whether the start instruction and the injected context reach subagents (for example seh Architect or Reviewer) in Claude Code and in omp. Record the result for each harness in the log.

## Acceptance criteria

- The start argv of a Claude Code and of an omp session contains the instruction and the active content; inactive and not-visible artifacts are absent.
- With active content over 32 KB, the argv content stays within 32 KB and the rest is listed by reference.
- A node under a folder with `context` on is injected.
- `sehd artifact context` returns the current active set.
- The tab notice appears after an active artifact changes or a flag changes, and is absent when nothing changed since start.
- A Cursor Agent or custom-profile session's argv is unchanged.
- The log holds the subagent check result for Claude Code and omp, from a real run.
- UX: after the `context` flag of an artifact or folder changes in a running Claude Code or omp session, the Artifacts tab shows the banner "Agent context changed since the session started" above the tree, without reload.
- UX: after the content of an active artifact changes in a running session, the same banner is shown, without reload.
- UX: on opening and on focusing the Artifacts tab the state is recomputed; during the first comparison the banner is not shown and the tree is usable at once.
- UX: with no change since start, or after the state returns to the start state, no banner is shown.
- UX: the banner has `role="status"`, shows an icon or text label (not colour alone), has no dismiss button, and its text names the command `sehd artifact context`.
- UX: a further change while the banner is visible does not trigger a new announcement; after the banner disappears and reappears it is announced again.
- UX: the switch of a node under a folder with `context` on has `aria-disabled="true"`, is reachable by Tab, its reason "Included through the parent folder <name>" is linked by `aria-describedby`, and click and Space do not change its state.
- UX: each session compares with its own start snapshot; the tab of an ended session shows no banner.
- UX: a Cursor Agent or custom-profile session, and a workspace or project tab, shows no banner.
- UX: "Could not read the artifact context." is a separate `role="alert"` banner below the 075 banners, without Retry; it disappears after a successful recomputation, and while it is present the "changed" banner is hidden. The session still starts.

## Architectural decisions

- `--append-system-prompt` (both harnesses support it, checked with `--help`) is the only injection channel the PRD allows without user config files.
- On/off flag with a 32 KB budget (Q8): predictable cost. Out of scope, later tasks: a "listed only" mode (name and description, read on demand) if 32 KB proves too small, and live injection on each prompt through the Claude Code `UserPromptSubmit` hook.
- Start-only injection with a visible "changed since start" notice instead of live updates: works the same in both harnesses.
- Do not change the status hooks, the statusline helper or the omp config overlay.
- Version bump: minor proposed at implementation time for user approval; one bump and CHANGELOG entry for the unreleased set (074–078).

## UX/UI decisions

- D1: the "changed since start" notice is an inline banner at the top of the Artifacts tab, above the tree, using the same banner component as 075 (D9); it describes a state, so it has no dismiss button and disappears when the state returns to the start state. It is recomputed live on the change event of the `context` flag or content (074) and on opening and focusing the Artifacts tab. No loading state: until the first comparison the banner is not shown, and the tree is usable at once.
- D2: the notice has `role="status"` with polite announcement and an icon or text label (not colour alone). It is announced when it appears; a further change while it is visible is not re-announced; after disappearing and reappearing it is announced again — a change is not an error and must not interrupt.
- D3: copy: title "Agent context changed since the session started"; body "This session received the context at start. Changes are not applied automatically. Ask the agent to run sehd artifact context to refresh." with the command in monospace. Strings are English only (i18n, no Polish translation, as 075 D12). Backticks in this spec mean monospace and are not part of the text. No copy-command control is a deliberate decision: the user learns the refresh path without a new control.
- D4: a node under a folder with `context` on shows the 075 switch "Include in agent context: <name>" on, with `aria-disabled="true"` instead of native `disabled`, so it stays focusable. The reason "Included through the parent folder <name>" is linked by `aria-describedby`, as "Copy reference" in 075 D9. Click and Space do nothing. The folder's own switch stays active and turning it off removes the subtree — the node cannot be excluded on its own, the UI says why.
- D5: the banner belongs to the session whose tab is shown; each session compares with its own start snapshot. An ended session shows no banner. Workspace and project tabs, and Cursor Agent and custom-profile sessions, show no banner — they got no start injection, so there is nothing to compare against.
- D6: the 32 KB overflow list is not shown in the UI (visible in the agent prompt and in `sehd artifact context`). A failure to compute the active set shows "Could not read the artifact context." as a separate `role="alert"` banner in the same slot above the tree. Order from the top: 075 banners (unsupported, then the load error with Retry), then the 076 error, then the "changed" banner. The 076 error has no Retry and disappears by itself after a successful recomputation; while it is visible the "changed" banner is hidden. The session still starts — injection must not block work.
- D7: reuse the 075 banner, text scope badges and per-node switch without path:line evidence, because 075 is only a spec today; the Implementer gives path:line after 075 is built. No new tokens, components or shortcuts.
