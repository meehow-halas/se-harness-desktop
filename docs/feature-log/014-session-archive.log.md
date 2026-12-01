# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-11-30 | architect | spec | First spec and prompt. Part of the v1 split 001–015 derived from brainstorming/requirements.md §11. |
| 2026-11-30 | architect | user decision | Q1: v1 scope comes from brainstorming/requirements.md (§11 + §2–9) with decisions from brainstorming/open-risks.md, brainstorming/feasibility.md and brainstorming/poc-prompt.md; docs/prd.md is the frame. User: "tak, oraz z @brainstorming/poc-prompt.md" |
| 2026-11-30 | architect | user decision | Q2: v1 split into 001–015 approved. User: "Tak, zatwierdzam" |
| 2026-11-30 | architect | decisions | Soft delete via deleted_at, hard project delete with confirmation and Cursor hook cleanup; no restore in v1 (architect choice, not stated). Pending Q3: scrollback retention in archive (spec keeps none until answered). depends: 004, 005. relates: 006, 010, 013, 015. |
| 2026-11-30 | architect | proposed spec | Proposed change for Q3. Replace requirement "Scrollback in the archive: pending Q3. Until answered, archived sessions keep no scrollback." with "When a session ends (exit, end, delete), the app stores its last scrollback (`capture-pane -e -p -S -`) with the session, limited to 5 MB per session; above the limit the oldest lines are dropped. Archived and ended sessions show this scrollback read-only in project details." Add acceptance criteria: stored scrollback after delete is shown read-only in project details; output above 5 MB keeps the newest lines and the stored size is at most 5 MB. |
| 2026-11-30 | architect | user decision | Q3: archive keeps the last scrollback of an ended session (capture-pane -e -p -S -), 5 MB per session, oldest lines truncated, read-only in project details. User approval: "Tak, 5 MB" |
| 2026-11-30 | architect | spec | Spec updated for Q3 (requirement, two acceptance criteria, capture-timing decision: before kill or from the dead pane; lost sessions have no scrollback) and prompt order updated; read back from docs/features/014-session-archive.feature.md. Status stays todo. |
| 2026-11-30 | designer | user decision | User approval: "Tak, zatwierdzam" (whole UX proposal, defaults C1–C3, C5, C7, C8 approved) |
| 2026-11-30 | designer | user decision | Q1: Archive section always visible, independent of the 015 filter. User: "Tak (rec.)" |
| 2026-11-30 | designer | user decision | Q2: One 010 D11 dialog per hooks file, "File <i> of <n>". User: "Tak (rec.)" |
| 2026-11-30 | designer | user decision | Q3: Type-to-confirm on hard delete of a project. User: "Tak (rec.)" |
| 2026-11-30 | designer | decision | D1: Delete menu items last, after a separator, destructive by token and text, with "…"; no Delete key — avoids accidental loss. |
| 2026-11-30 | designer | decision | D2: Session delete always confirms; no undo, no restore in v1 — confirmation is the only safeguard. |
| 2026-11-30 | designer | decision | D3: Cancel is the initial focus in every delete dialog — 006 D13 pattern (unlike 007 Quit dialog). |
| 2026-11-30 | designer | decision | D4: Workspace dialog lists running sessions (max 10) — spec requires the list. |
| 2026-11-30 | designer | decision | D5: Hard delete requires typing the project name — only irreversible action, removes cost history (user answer Q3 "Tak (rec.)"). |
| 2026-11-30 | designer | decision | D6: Hard-delete order: confirm, end sessions, one transaction, then 010 D11 dialogs — a failed delete must not remove hooks. |
| 2026-11-30 | designer | decision | D7: Failures keep state: step 2 aborts before data removal, step 3 rolls back. |
| 2026-11-30 | designer | decision | D8: Focus and live announcement after delete — focus must not fall to body. |
| 2026-11-30 | designer | decision | D9: Project details in the viewport with top bar and sections, no tabs — consistent with 006 and 004 D29. |
| 2026-11-30 | designer | decision | D10: Archive section independent of the 015 filter (user answer Q1 "Tak (rec.)") — filter governs only costs. |
| 2026-11-30 | designer | decision | D11: Archive list grouped by workspace, native buttons, status as text. |
| 2026-11-30 | designer | decision | D12: Viewer read-only region, tabindex 0, no input, shared ANSI renderer, chunked rendering — 5 MB needs chunking. |
| 2026-11-30 | designer | decision | D13: Truncation line only when truncated (needs a storage flag). |
| 2026-11-30 | designer | decision | D14: Viewer states: loading, none selected, no stored output (lost: 006 thumbnail with note), error with Retry. |
| 2026-11-30 | designer | decision | D15: Narrow layout (<720 px) stacks list and viewer — same breakpoint as 006 D6. |
| 2026-11-30 | designer | decision | D16: Remaining tiles move up after a delete; other frames stay (C3 default). |
| 2026-11-30 | designer | decision | D17: Archived items leave 011/007 aggregates and counts at once (C5 default); notes in 011 and 007 logs. |
| 2026-11-30 | designer | decision | D18: Cost region reserved in project details and a 56 px slot per archive row for 015 — no layout change later. |
| 2026-11-30 | designer | decision | D19: Reuse of shared components; new feature components listed. |
| 2026-11-30 | designer | decision | D20: Several hooks files: one 010 D11 dialog per file, "File <i> of <n>", separate consent (user answer Q2 "Tak (rec.)"). |
| 2026-11-30 | designer | decision | D21: 004 criterion "no Delete" becomes "no Delete until 014" (C1 default); 014 adds the menu items; also C2 (lost: 006 thumbnail plus "No full output was stored for this session.", "Open project details" opens with that session selected) and C7 (confirmation also for session delete) recorded here. |
| 2026-11-30 | architect | prompt | Consistency review against the spec: step 4 did not state the hard-delete order; now confirmation → end sessions (scrollback stored first) → one transaction → close and toast → hooks removal one file at a time with own consent, never undoing the delete; steps add delete dialogs, focus rules, project details, archive list and viewer; tests and reuse list (components, HooksDiff Remove mode, no Restore/Undo) aligned. User: "1. rekomendacja; 2. zleć przegląd; 3. ustal" |
| 2026-11-30 | architect | user decision | Q4: review finding D5 (014 item) applied as recommended. User approval: "zatwierdzam rekomendacje" |
| 2026-11-30 | architect | spec | D5 applied, read back (status todo). Frontmatter only: depends [004, 005] → [004, 005, 006, 010]; 006 and 010 removed from relates (now in depends). Reason: reuses the 006 ANSI renderer and the 010 hooks removal dialog. User approval: "zatwierdzam rekomendacje" |
| 2026-11-30 | architect | user decision | Q5: the Archive list also shows ended sessions that are not yet archived (with their status text); opening one from the list shows its stored output. User approval: "Tak (rec.)" |
| 2026-11-30 | architect | spec | Q5 applied, read back (status todo). Added requirement and AC: Archive list lists ended, not-yet-archived sessions with status text, selecting shows stored output. UX Archive list "Ended, not-yet-archived sessions are not listed; their stored output is reached through \"Open project details\" from the 006 view." → listed under their live workspace heading with "ended <date>"; the 006 D15 button opens the list with that session selected (006 D15 updated to match). Prompt step 3 updated. User approval: "Tak (rec.)" |
| 2026-11-30 | architect | spec | Q5 follow-up (decision A, 005 Q5), read back (status todo). Architectural decision "captured before the tmux session is killed (end, delete) or while the dead pane remains" → captured from the dead pane (natural exit or End session, which stops only the process) and on delete before the tmux session is removed. User approval: "Zostaw pane (rec.)" |
| 2026-11-30 | architect | spec | Cosmetic fix applied, read back (status todo). Scrollback requirement adds storage: table `session_output`, one row per session, `body` TEXT, `truncated` flag. Prompt step 3 names them. User approval (launch): "Also approved: the blocking and cosmetic fixes listed below" |
| 2026-11-30 | architect | user decision | Q6 (item 1): a session whose tmux session no longer exists is `lost`; `killed` means a kept dead pane (End session). User approval: "odpowiedz 1, 2, 3, 4: tak" |
| 2026-11-30 | architect | spec | Q6 (item 1) applied, read back (status todo). Architectural decision "a session lost to a tmux server kill or reboot has no scrollback to store" → "a session whose tmux session no longer exists (tmux kill-session, server kill or reboot) is `lost` (005) and has no scrollback to store". User approval: "odpowiedz 1, 2, 3, 4: tak" |
| 2026-11-30 | architect | spec | Architect fix (launch), additions only, read back (status todo). New requirement "On delete, the tmux session is removed after the scrollback is stored."; AC "not in `tmux ls`" kept. Prompt step 1 adds the same step. Frontmatter: depends += 013 (usage records must exist for totals), 013 removed from relates; prompt reuse "usage records (013) if present" → "usage records (013)". |
