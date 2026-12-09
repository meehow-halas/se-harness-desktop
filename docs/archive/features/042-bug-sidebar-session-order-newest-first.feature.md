---
id: 042-bug-sidebar-session-order-newest-first
title: Sidebar lists sessions newest first in every workspace
status: done
type: bug
depends: []
relates: []
tracker:
ui: true
---

# Sidebar lists sessions newest first in every workspace

## Abstract

Sessions under a workspace in the sidebar tree appear in the wrong order. The user expects the most recently created session at the top, so the session just started is the first one they see. The order must hold in every workspace.

## Requirements

- Steps to reproduce: in a workspace with several sessions, open the sidebar tree and read the order of its session rows.
- Expected: the newest session (by creation time) is first, the oldest last, in every workspace.
- Actual: the order is not newest first. Likely oldest first (the store lists by `created_at` ascending, `src/main/sessions/sessionStore.ts:99`); exact current order in the sidebar: unknown.
- Environment: desktop app, sidebar tree; platform unknown.
- Sort by creation time, newest first; equal times keep a stable order.
- A session created while the app runs appears at the top of its workspace at once.
- Archived and ended sessions follow the same rule as live ones within the sidebar list (no separate grouping is added or removed).
- Only the sidebar order changes. Other lists that use the same session data (command palette recency, project details/archive lists, canvas, notifications) keep their order.

## Acceptance criteria

- In every workspace in the sidebar, the newest session is the first row and the rest follow in descending creation order.
- Creating a new session in a workspace puts it first in that workspace.
- Order of workspaces and projects in the sidebar is unchanged.
- The command palette and project details session order is unchanged.
- A test fails if the sidebar order returns to oldest first.
- UX: session rows in a workspace look and behave as before (same row layout, hover, selected and status states); only their order differs.
- UX: no new group, divider, label, sort control or other UI text is added to the sidebar.
- UX: a newly created session appears as the first row of its workspace immediately, with no animation or transition.
- UX: keyboard navigation of the sidebar tree (arrow keys) moves in the visible top-to-bottom order. The "next/previous session" shortcut keeps its existing order (not changed by this fix).
- UX: when the list reorders, the selected session stays selected and the focused row keeps focus.

## Architectural decisions

- Apply the order where the sidebar builds its rows (renderer tree model), not in the store query, because the store order feeds other consumers that must not change.
- Order key is `createdAt`, not activity, to match the stated goal ("newest") and stay stable while a session runs.

## UX/UI decisions

- Order: sessions in each workspace are listed newest first by `createdAt` descending. Reason: matches the bug's expected behaviour; the session just started is the first thing the user sees.
- No new UI: no grouping, divider, label or sort control. Archived and ended sessions stay in the same list. Reason: the fix is order only; extra controls widen scope.
- Row look and states unchanged (layout, hover, selected, status). Reuse the existing row component as is. Reason: avoids visual regression.
- A new session is inserted at the top at once, without animation. Reason: instant feedback, no motion to make accessible or to reduce.
- Keyboard/tree navigation follows the visual order; the "next/previous session" shortcut keeps its existing order (user decision: the visible order feels unnatural for shortcuts). Selection and focus stay on the current session when the list reorders. Reason: the visible order is the mental model for tree navigation (WCAG 2.2 meaningful sequence, focus not lost).
- No new UI text, so no i18n keys are added.
