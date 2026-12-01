# Implementation prompt

## Goal

Tokens and cost in the tree, project details with per-workspace and per-session breakdown and an "include archived" filter, estimate marking, and manual price entry. Spec: `docs/features/015-cost-presentation.feature.md`.

## Order

1. IPC for the 015 aggregates from 013 and live updates (in place, at most once per second per node).
2. CostValue (format and marks "~", "~…*", "≥", "No price", "—", "Reported by Claude Code") in every 56 px cost slot: tree nodes (session, workspace, project; archived excluded), frame header (004), session tile footer and open-view bar (006), archive rows (014, regardless of the filter). Cost sentence in the accessible description; slots keep their size empty or filled.
3. Project details cost region (014 slot) with breakdown table and "Include archived" filter (off on every open).
4. Settings > Prices and the price dialog: save through the 013 "save price override and reprice" action, removal through "remove price override".
5. Tests: sums, archived toggle, NULL vs priced, estimate marking.

## New dependencies

None expected.

## Existing code to reuse

- Usage and pricing (013), archive (014), tree and frame header slots (004), tile footer and bar slots (006).
- Button, Badge, Banner, Dialog, Field (003), toast. New feature components (not shared): CostValue, CostBreakdownTable, PricesSettings, PriceDialog.

## What not to change

- Pricing rules and record shape in 013.
- `brainstorming/**`, `docs/prd.md`, `harness.config.json`, `.seh/**`.
