---
id: 030-cycle-sessions-within-the-current-workspace
title: Cycle sessions within the current workspace
status: done
type: feature
depends: []
relates: []
ui: true
---

## Abstract

Next session / Previous session (Ctrl+Tab, Ctrl+Shift+Tab, Cmd+Shift+] / [ on macOS, Ctrl+Shift+] / [ on Linux) cycle through every session of the current project, so from a session view the user jumps into other workspaces. Users group related sessions in one workspace and expect the chord to move only between those. This change scopes the cycle to the workspace of the open session.

## Requirements

- With a session open, Next / Previous move to the next / previous session of the same workspace only, in that workspace's tile order, and wrap at its end and start. Sessions of other workspaces and other projects are never targets.
- A workspace with exactly one session: Next / Previous keep that session open; no navigation, no error, no message.
- The open session is not in the loaded session list of its project (assumption: every session has a workspace in the data model, so this only happens while lists load or after the session went away): target the first (Next) / last (Previous) loaded session of the open session's workspace; when that workspace has no loaded session, do nothing. Never fall back to another workspace.
- From the canvas (no open session): behaviour unchanged (first / last session of the current workspace, else of the project) (Q1).
- The command palette actions and the macOS menu items Next Session / Previous Session run the same scoped behaviour as the chords.
- Chords, labels and the shortcut list stay as they are.

## Acceptance criteria

- Workspace A has sessions a1, a2, a3; workspace B has b1. With a1 open, Next opens a2, then a3, then a1 (wrap); Previous from a1 opens a3 (wrap). b1 is never opened.
- With b1 open (only session in B), Next and Previous leave b1 open; no other session opens, no toast.
- The same holds when Next / Previous run from the palette and from the macOS menu.
- The open session is missing from the loaded list: Next opens the first and Previous the last loaded session of its workspace; with none loaded, nothing changes.
- From the canvas, Next / Previous behave as before this change.
- The existing test that asserts cross-workspace cycling is updated to the new contract, not deleted.
- UX: Next / Previous switch sessions with the same transition as today's cycle; no extra toast, banner, spinner or animation is added.
- UX: In a one-session workspace, Next / Previous change nothing visible (same session, same scroll and focus); no message is shown.
- UX: Wrapping from the last to the first session (and back) uses the same transition as any other step; no wrap indicator appears.
- UX: The order of targets equals the tile order of the workspace as shown on the canvas.
- UX: The palette actions and macOS menu items keep their current labels and shortcut hints, and their effect equals the chord.
- UX: When the target session is not yet loaded, no spinner or message is shown; the current view stays unchanged.
- UX: No new UI string is added; the i18n catalogs are unchanged.

## Architectural decisions

- Scope lives in the pure target function in `src/renderer/projects/shortcutTargets.ts` (`cycleSessionTarget`), so it is testable without React; `ProjectsView.tsx` keeps passing the project order.
- Workspace is taken from the open session's own `workspaceId`, not from the canvas selection.
- Supersedes the 018 rule "all sessions of the current project" for the session-view case.

## UX/UI decisions

- Navigation is silent: the cycle is a keyboard/palette/menu move, so feedback is the new session opening. Nothing announces it, and nothing explains the scope change. Reason: the behaviour matches the user's grouping.
- One-session workspace is a silent no-op: the current view, focus and scroll stay. Reason: an error or message for a valid chord is noise and would be a new string.
- Wrap uses the same transition as a normal step, with no indicator. Reason: consistent with existing cycle behaviour.
- Targets follow the workspace's tile order, so the keyboard order equals the visual order.
- Palette actions and macOS menu items run the same scoped behaviour as the chords; labels and shortcut hints are unchanged. Reason: one behaviour per command, no relabelling for a scope change.
- Focus and scroll rules are those of the existing session switch; this change adds none.
- A missing or unloaded target shows no spinner or message; the view stays as is. Reason: it only occurs transiently while lists load.
- No new UI strings, so no i18n or tone work. Reuse the existing session-switch path in `ProjectsView.tsx`; no new components or tokens.
- Accessibility: no new elements, so WCAG 2.2 AA is unaffected; the chords stay keyboard-operable as before.
