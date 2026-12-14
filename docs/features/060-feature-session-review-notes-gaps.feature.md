---
id: 060-feature-session-review-notes-gaps
title: Close the known gaps of review notes in Changes and Files
status: todo
type: feature
depends: [058-feature-session-review-notes-changes, 059-feature-session-review-notes-files]
relates: []
tracker:
ui: true
---

# Close the known gaps of review notes in Changes and Files

## Abstract

058 (Changes, archived) and 059 (Files) shipped review notes with known gaps: omp insertion stays blocked after a tool approval, the Changes header count is not a button, and several shared behaviours have no DOM test. This task closes them for both panes at once, because the bar, the popover and the insertion gate are shared.

## Requirements

- **omp gate.** An omp session whose tool approval was answered must not stay `needs_input`, so insertion is possible again. Both panes use one gate (`insertGate`, `src/shared/reviewNotes.ts:179-190`; `ompInputEmpty` is hardcoded `false` at `src/renderer/changes/ChangesPanel.tsx:509`, and the same call in the Files wiring). Approach, decided by evidence:
  - Evidence so far (verified): the omp hook subscribes only to `agent_start`, `agent_end`, `tool_approval_requested`, `session_shutdown` (`resources/status/omp-hook.ts:9`); `ompStatus` maps `tool_approval_requested` to `needs_input` and nothing returns it to `working` until `agent_end` (`src/main/status/adapters.ts:35-48`). The installed omp binary contains the strings `tool_approval_resolved`, `tool_execution_start`, `tool_execution_end` (`strings /opt/homebrew/bin/omp`), so an event after approval likely exists. Not verified: that it reaches an extension hook through `pi.on`, its payload, and that it fires for subagents.
  - Step 1 of the plan is that verification (real omp, `--approval-mode=always-ask`, a fake `SEHD_HOOK` recording events, answer an approval, record which event arrives and when). Record the result in the log.
  - Approach (b), preferred if step 1 shows an event after approval: add it to the hook's event list and map it to `working` in `ompStatus`; the status is then correct for the whole app (sidebar included), and `ompInputEmpty` stays unused for omp. A subagent's approval-resolved event follows the existing subagent rule (`isSubagent`) in the hook.
  - Approach (a), only if step 1 finds no usable event: read the omp input line at insertion time with the existing machinery (`inputEmptyPattern` in `resources/adapters/omp.json`, `inputLineEmpty` in `src/main/orchestration/wake.ts:167`, the pane via tmux `capture-pane`), expose it to the renderer through an IPC call, and feed `ompInputEmpty`. Step 1 then also checks that the pattern matches the empty input line while an approval prompt is shown; if it cannot be distinguished, stop with the result in the log and ask the user.
  - Claude Code and other harnesses keep their current behaviour; `needs_input` stays blocked for them.
- **Changes header count.** In Changes the per-file count (`src/renderer/changes/ChangesPanel.tsx` ~1012-1015, today a plain `span`) becomes a button named "n review notes" (or "1 review note") that expands the shared list and focuses the file's first note; same as the Files header (059). Decided, not reopened. The "Code changed" warning icon stays.
- **Tests for shared behaviour with no DOM test today** (each must fail if the behaviour breaks):
  - Multi-file reference menu: lists all places of a multi-file note and jumps to the chosen one.
  - Popover resize: the window resize listener re-places the popover.
  - Owner placement: `useReviewNotes` lives in `src/renderer/projects/ProjectsView.tsx` (above the side pane), so a test that renders `ProjectsView` shows that the list, draft and open composer survive a side-pane kind change (Changes, Files, other) and a return, and fails if the state lives in a pane component. The existing `tests/renderer/reviewNotesPersistence.dom.test.ts` covers only the consumer unmounting.
  - Popover anchor: with a multi-line selection the popover is placed at the selection start (the line where it starts), not at the end, in both Changes and Files.
- **Manual in-app checks 3-6 of 058** (058 log, verifier rows) stay with the user; not a code task.

## Acceptance criteria

- omp: step-1 verification is recorded in the log with the event name, payload shape fields used and timing.
- omp, approach (b): a unit test on `ompStatus` shows `needs_input` after `tool_approval_requested` and `working` after the approval-resolved event; a hook test (like `tests/main/ompHook.test.ts`) shows the event is subscribed and sent for the main agent and handled per the subagent rule.
- omp, approach (a) instead: a test shows insertion allowed when the pane's input line is empty and blocked when it holds typed text, with a pane fixture that differs from the pattern's default example; the IPC reads the live pane at insertion time.
- Insertion gate (both panes): a DOM test per pane shows an omp session that went `needs_input` then back to `working` allows insertion, and a Claude Code session in `needs_input` still blocks it with the "needs-answer" message.
- Changes header: the count is a button named "n review notes" / "1 review note"; pressing it expands the list and focuses the file's first note; a DOM test covers it (059 already lists this criterion for Changes; this task is where it is implemented).
- Multi-file reference menu: a DOM test opens the menu for a note with several places, checks every place is listed, picks one and asserts the jump (file shown, place highlighted), in Changes and Files.
- Popover resize: a DOM test changes the pane geometry, dispatches `resize`, and asserts the popover moved (below, above or edge with at least 8 px gap as in 058); it fails when the listener is removed. Covers both panes.
- ProjectsView owner: a DOM test rendering `ProjectsView` keeps the list, draft and open composer across side-pane kind changes in both directions; mutation check: moving the hook into a pane makes it fail.
- Popover anchor: a DOM test per pane with a selection over lines N..M shows the popover positioned from line N (and a reference `path:N-M`), with fixtures where N and M differ from any hardcoded value; it fails if the anchor is the selection end.
- UX: no visible change except the Changes header count becoming an operable button with a visible focus ring, accessible name "n review notes", same look as the Files count button.
- User: manual in-app checks 3-6 of 058 are open and listed for the user in the final review; the task is accepted only with the user's statement on them (they are not blocking the code work).

## Architectural decisions

- One gate fix for both panes: the status source is corrected (b) rather than adding a screen read to the renderer, because it also fixes the omp status elsewhere; (a) is the fallback, not both.
- Verification comes first because the event after approval is unconfirmed; the choice between (a) and (b) is made on its result, not on assumption.
- Tests target the shared pieces (bar, popover, owner), so one test set covers Changes and Files; per-pane tests only where the wiring differs (anchor, gate, header).
- 058 and 059 specs are not changed here. 059 already states the Changes header button and the omp limitation; the omp "Known limitations" line in 059 becomes obsolete when this task is done.

## UX/UI decisions

Reuses 058 / 059 without redefining: Cmd+L (Linux Ctrl+Shift+L), popover, shared bar (region "Review notes"), markers, "Changed, refresh", "File not found", strings in `src/renderer/projects/strings.ts`. The only visible change: the Changes per-file count is a button like the Files one.
