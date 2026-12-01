# Implementation prompt

## Goal

Status per session in the tree, aggregated status and counters for workspaces and projects, and persistent unread marking. Spec: `docs/features/011-status-display-aggregation-and-unread.feature.md`.

## Order

1. Aggregation service in main (priority order, counters, attention number) and push to renderer; 012 reuses the same numbers.
2. Unread tracking, persisted. Visible = session open in the viewport (006) AND the app window focused. Mark unread on status change or new output while not Visible (also the open session while the window is blurred); clear only when the session becomes Visible. Selecting a node, hover, tile focus and the canvas thumbnail never clear it.
3. One shared label/icon map and StatusBadge, rendered in the tile header, tree session node, open-view bar and frame header (slot up to 176 px); AggregateSummary counters and UnreadDot. Idle "may be out of date" (set by 009/010 after 60 s with no hook event and no tmux output change) shows Idle with that tooltip suffix and counts as `idle`; "Status off" ranks as unknown. Polite live region for transitions of non-Visible sessions into Needs input or Error, batched at most every 2 s.
4. Tests: aggregation permutations, unread transitions (including the Visible rule).

## New dependencies

None expected.

## Existing code to reuse

- Tree slots (004), status store (009), Cursor variant (010), session backend (005).
- Badge, Banner (003); tile header and bar slots (006). New feature components (not shared): StatusBadge, UnreadDot, AggregateSummary, all on one shared label/icon map.

## What not to change

- Status mapping in 009/010; this task only displays and aggregates.
- `brainstorming/**`, `docs/prd.md`, `harness.config.json`, `.seh/**`.
