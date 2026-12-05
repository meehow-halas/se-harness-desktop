# Implementation prompt

## Goal

Usage records per model turn from Cursor `stop`, Claude Code statusline snapshots and terminal estimates, priced from a versioned price table with NULL for unknown prices. Spec: `docs/archive/features/013-usage-collection-and-pricing.feature.md`.

## Order

1. Migrations for usage records and the `price` table; ship `pricing/<version>.json` with the spec's Anthropic table (source URL, fetch date 2026-11-30, model-to-provider mapping) and a loader keeping user overrides.
2. Pricing function: `base` = standard row; only Claude Haiku 5.5 has a threshold (prompt incl. cache read and write over 100,000 tokens → "over 100,000" row, per request); no regional multiplier, no batch discount; NULL on miss.
3. Cursor usage from `stop` via the 008 bus.
4. Claude statusline wrapper (snapshots, user statusline passthrough), turn assembly with the 2 s close.
5. Terminal estimate (4 characters per token, only for harnesses that do not report usage); no calibration in v1.
6. Aggregation queries (with/without archived), including the 015 cost UX aggregates per session, workspace and project (tokens by type, priced cost sum, log/estimate counts, unpriced count and tokens, harness-reported flag, (provider, model) list of unpriced records with counts); then the transactional "save price override and reprice" action returning the repriced count (UI override: tier any, mode standard, open dates), and "remove price override" (priced records keep their cost). The `provider` field on usage records (Q6) belongs in the step 1 migration.
7. Tests with recorded payloads (`brainstorming/poc/risk-tests/claude-statusline/statusline-payload.json`, Cursor `stop` from `brainstorming/poc/cursor-poc/hooks.log`), varying prices and versions.

## New dependencies

- `strip-ansi` 7.x.

## Existing code to reuse

- `brainstorming/poc/risk-tests/claude-statusline/sl.sh` — statusline injection; reference only.
- Endpoint (008), Claude `--settings` builder (009), Cursor adapter (010).

## What not to change

- `~/.claude/settings.json` (read only).
- Status mappings in 009/010.
- `brainstorming/**`, `docs/prd.md`, `harness.config.json`, `.seh/**`.
