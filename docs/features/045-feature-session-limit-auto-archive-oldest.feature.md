---
id: 045-feature-session-limit-auto-archive-oldest
title: Session limit per workspace with automatic archiving of the oldest session
status: implemented
type: feature
depends: []
relates: []
tracker:
ui: true
---

# Session limit per workspace with automatic archiving of the oldest session

## Abstract

A workspace should not collect an unlimited number of sessions. A session limit is set globally (default 30), may be overridden per project, and per workspace. When adding a session would exceed the effective limit, the oldest active session in that workspace is archived without confirmation. For the desktop app user who starts many sessions.

## Requirements

- Global setting: session limit, integer 0–100, default 30.
- Project: inherits the global value or sets its own (0–100). Workspace: inherits the project value or sets its own (0–100). Clearing an override returns to inheritance.
- Effective limit = workspace override, else project override, else global.
- 0 means no limit: nothing is archived automatically.
- Only active (non-archived) sessions count toward the limit.
- "Oldest" = oldest by creation time (`createdAt`), i.e. the bottom of the sidebar list (newest first, 042).
- When a new session is added and active count + 1 would exceed the limit, archive the oldest active sessions in that workspace until the count after adding is at most the limit. No confirmation.
- Applies to every session-creation path, wherever the session is started from.
- Lowering the limit does not archive anything retroactively; the rule runs only when a session is added.
- The range 0–100 is enforced in the UI and in the main-process save; an out-of-range or non-integer value is rejected.

## Acceptance criteria

- Limit 30, 30 active sessions in a workspace: adding the 31st archives the oldest active session, without confirmation.
- Archived sessions do not count: with 30 active and 5 archived, adding one archives one.
- Limit 0: no session is archived however many exist.
- Workspace override beats project, project override beats global; clearing an override restores inheritance.
- Values below 0, above 100 or non-integer are rejected in the UI and by the main-process save.
- Lowering the limit below the current count archives nothing until the next session is added; then enough oldest sessions are archived to end at the limit.
- Archived sessions stay restorable like any other archived session (014).
- UX: Settings > General has a "Session limit" card with a number field labelled "Session limit per workspace", range 0–100, step 1, showing the global value (default 30).
- UX: the project details Overview tab has a "Session limit" section with a project field and one field per active workspace; each field is empty while it inherits and then shows the inherited value as placeholder plus the text "Inherited from project: N" or "Inherited from global: N", naming the real source of the value.
- UX: each project and workspace field has a "Use inherited" button, shown only while an override is set; pressing it clears the override, the field returns to the inherited display, and focus moves to that field.
- UX: every field (global, project, workspace) saves on Enter or blur; a value below 0, above 100 or non-integer shows an error next to the field, linked to it (`aria-describedby`), the typed text stays visible, and nothing is saved (the last saved value is kept).
- UX: the project Overview "Session limit" section shows a text message when the project has no active workspace (only the project field remains), shows a loading state while settings load, and updates its workspace rows when a workspace is added or archived while the screen is open.
- UX: the hint under each field says that 0 means no limit and that the oldest sessions are archived without confirmation when a new session exceeds the limit; lowering the limit archives nothing at once.
- UX: a save failure shows an error banner with the field reverted to the last saved value; no success toast is shown for a successful save.
- UX: when a new session causes automatic archiving, a toast names the workspace and the number of archived sessions, with correct singular/plural text ("Archived 1 oldest session in <workspace> (limit 30)" / "Archived 3 oldest sessions in <workspace> (limit 30)"), in the `Toasts` live region, visible for the standard toast duration (4 s, `Toasts.tsx:32`) and with a "Show archive" action that opens the project's Archive tab (when that tab is already open, it only refreshes the list); the sidebar list no longer shows the archived rows.
- UX: all new text goes through `src/renderer/projects/strings.ts`; no new colour literals; every field has a visible label and is operable by keyboard alone (Tab, Arrow Up/Down, Enter saves).

## Open questions

- Decided (user): a running (live) session is skipped when picking the oldest to archive; the oldest non-running session is archived.
- Decided (user): when every session in the workspace is running, the oldest of all sessions is archived, so the new session is never blocked.
- Open: none.

## Architectural decisions

- The rule lives in the main process, in the session creation path, so every entry point is covered; the UI only edits settings.
- Archiving reuses the existing soft delete (014), so rows, usage and output stay.
- Risk: automatic archiving without confirmation can surprise the user; mitigated by archives being recoverable.

## UX/UI decisions

- Global field: a "Session limit" card in Settings > General, next to "Agent orchestration", using the existing `NumberField` (`src/renderer/ui/Forms.tsx`) the same way as "Max child sessions per orchestrator": saved on blur or Enter, invalid value keeps the last saved one with the error next to the field. Reason: one pattern for numeric settings.
- Project and workspace fields: in the project details Overview tab (no workspace details screen exists), one "Session limit" section: the project field first, then one row per active workspace. Reason: both overrides are edited in one place, and the project screen is where workspaces are already listed.
- Inheritance: an override-free field is empty, shows the inherited value as placeholder, and a text line "Inherited from project: N" or "Inherited from global: N" (text, not colour alone; see D8). With an override set, a "Use inherited" button next to the field clears it. Reason: clearing must be distinct from typing 0, which means no limit; an emptied text box alone is ambiguous.
- Save trigger (D6): all fields save on Enter or blur; an invalid text stays in the box with the error, nothing is saved, the last saved value is kept. Reason: one behaviour across all three levels, no lost input.
- Toast (D7): plural-aware text, shown in the `Toasts.tsx` live region for 4 s (`Toasts.tsx:32`); "Show archive" when the Archive tab is already open only refreshes it. Reason: reuse the existing toast, avoid a no-op navigation.
- Inherited text (D8): names the real source, "Inherited from project: N" or "Inherited from global: N". Reason: a workspace under a project without override inherits from global, so a combined label misleads.
- Use inherited (D9): the button is shown only while an override is set; after pressing it, focus moves to the field. Reason: the button disappears, so focus would otherwise be lost.
- Overview states (D10): no active workspaces shows a text message and only the project field; a loading state while settings load; the workspace list follows changes while the screen is open. Reason: no empty or stale section.
- Order (D11): the project field comes first, then workspaces in the sidebar order; Tab follows the same order. Reason: matches the inheritance hierarchy and the order users already know.
- Validation: range 0–100 integers, error text next to the field and linked to it; the main-process rejection is shown the same way. Hint under each field: 0 means no limit; the oldest sessions are archived without confirmation; lowering the limit changes nothing until the next session is added.
- Auto-archive feedback: no confirmation dialog (spec). After the archiving, a toast reports the workspace and the count, with a "Show archive" action to the project's Archive tab for restoring. Reason: the action is silent by requirement, so the user must be able to learn what happened and undo it via restore (014) afterwards.
- States: settings load with the existing loading/error/retry states of General; a failed save reverts the field and shows an error banner; no success message.
- Accessibility: visible labels, `aria-describedby` for hint and error, keyboard-only operation, the toast announced politely through the existing `Toasts` live region (no extra `role`), "Use inherited" has a text label; targets at least 24 px.
- UI text: English strings in `src/renderer/projects/strings.ts`, no hardcoded JSX text.
- Reuse: `NumberField`, `Button`, `Banner`, `Toasts` (`src/renderer/ui`), `GeneralView` card layout, Archive tab of `ProjectDetailsView`.
- Out of scope for UX: whether a running session is skipped when picking the oldest (Q5, still open; the toast and fields do not depend on it).
