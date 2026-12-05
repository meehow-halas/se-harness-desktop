---
id: 013-usage-collection-and-pricing
title: Usage collection and pricing
status: done
type: feature
depends: [009-claude-code-and-omp-status-adapters]
relates: [008-status-endpoint, 015-cost-presentation]
tracker:
ui: false
---

# Usage collection and pricing

## Abstract

Users want to know what each agent session costs. This feature records token usage per model turn: from Cursor's `stop` hook and from a Claude Code statusline injected per session, from the usage omp reports through its hook, and with a terminal-based estimate where nothing is reported. It prices records from a versioned price table and never guesses a missing price. Costs are described as "API price equivalent". Presentation is 015.

## Requirements

- Usage record (one row per model turn) with the fields in requirements.md §7: ids, denormalized project/workspace/session names, `harness`, `model`, `model_source` (`log`/`config`), input/output/cache-read tokens, `cache_write_5m_tokens`, `cache_write_1h_tokens`, `cache_write_unknown_tokens`, `context_tier`, `mode`, `source` (`log`/`estimate`), `cost_usd_equiv` (NULL when no price), `price_version`, `ts`.
- Cursor: usage from the `stop` hook payload (`input_tokens`, `output_tokens`, `cache_read_tokens`, `cache_write_tokens`, `model`), source `log`; cache write goes to `cache_write_unknown_tokens`.
- Claude Code: a statusline command injected through the same per-session `--settings` as 009. It stores cumulative snapshots (`model.id`, `cost.total_cost_usd`, `context_window` totals, `current_usage`) and forwards the output of the user's own statusline (read-only from `~/.claude/settings.json`), so the user's statusline still shows. Turn record = snapshot difference between `UserPromptSubmit` and `Stop`; the record closes on the next snapshot or 2 s after `Stop`. Cost = difference of `total_cost_usd`, marked "reported by harness". Cache creation → `cache_write_unknown_tokens`.
- omp: the 009 hook module collects the numbers of every assistant response (`message_end`: `model`, `provider`, input, output, cache read, cache write with its TTL split, omp's cost) and sends them, without message text, with `agent_end`. One record per response, source `log`, `model_source` `log`; it does not depend on the session being on screen. A subagent's responses are sent as `subagent_usage` at its `agent_end` and recorded to the same session. A cost from omp above 0 is stored as "reported by harness"; otherwise the price table applies (no price → NULL). Cache writes without a TTL split → `cache_write_unknown_tokens`.
- Estimate (profiles without a log source, and an omp session whose hook sends no usage): count input and output characters from the terminal after stripping ANSI, convert with a fixed factor of 4 characters per token; source `estimate`. The estimate is used only when the harness does not report usage. Calibration (correction of the factor from later exact data) is out of v1 (Q11).
- Provider (Q6): each usage record stores `provider`, set from the harness: Claude Code → `anthropic`; omp → the provider omp reports with the response, and without one the `provider` field of its 003 profile, editable in Settings > Harnesses (Q9); Cursor → from its model (the `model` in the `stop` payload) through a model-name-to-provider mapping kept in the price table (shipped in `pricing/<version>.json`); a model not in the mapping gets provider `unknown` (Q8). Price matching and the unpriced (provider, model) list use this field.
- Model: from the log; otherwise from the session or profile setting, with `model_source = config`. A model change during a session starts a new segment.
- Price table `price` loaded at startup from `pricing/<version>.json` in app resources (path `resources/pricing/<version>.json`; `<version>` is the fetch date of the prices, `YYYY-MM-DD`, for example `2026-11-30`); key `provider`, `model`, `token_type`, `context_tier`, `mode`, `valid_from`, `valid_to`, `usd_per_mtok`, `source_url`. User overrides (manual prices) are kept across reloads. Cost = Σ tokens × price / 1,000,000. No matching price → `cost_usd_equiv = NULL`. No prices in code.
- `context_tier` from the turn's prompt size (input + cache read + cache write); unknown → price from `base`, marked `estimate`. `mode` defaults to `standard` unless the log states another.
- Tiers (Q11): `base` is the standard price row. Models 4.6 and later have no context-size threshold (1M window at standard price). The only threshold is for Claude Haiku 5.5: a request whose prompt (all input tokens, including cache reads and cache writes) is over 100,000 tokens pays the "over 100,000 tokens" prices for all its tokens; up to 100,000 tokens it pays `base`. Pricing is per request (per turn record), not per session.
- Regional multiplier (Q11): global, no multiplier. `inference_geo` `us` (1.1×) is a future setting, not in v1. Batch pricing (50 %) is not applied in v1.
- Shipped prices (Q11): `pricing/<version>.json` holds the table below, its `source_url` https://platform.claude.com/docs/en/about-claude/pricing and the fetch date 2026-11-30 (the page shows no date). Models in it map to provider `anthropic`. A model not in the file gets provider `unknown` (where the provider comes from the model mapping, Q8) and `cost_usd_equiv` NULL until the user sets a price in Settings > Prices. USD per million tokens:

  | Model | Input | Cache write 5m | Cache write 1h | Cache hit | Output |
  |-------|-------|----------------|----------------|-----------|--------|
  | Claude Fable 5.2, Mythos 5.2 | 8 | 10 | 16 | 0.20 | 40 |
  | Claude Fable 5.1, Mythos 5.1 | 10 | 12.50 | 20 | 0.25 | 50 |
  | Claude Fable 5, Mythos 5 | 10 | 12.50 | 20 | 1 | 50 |
  | Claude Opus 5.5 | 4 | 5 | 8 | 0.20 | 20 |
  | Claude Opus 5, 4.8, 4.7, 4.6, 4.5 | 5 | 6.25 | 10 | 0.50 | 25 |
  | Claude Sonnet 5.5 | 2 | 2.50 | 4 | 0.10 | 10 |
  | Claude Sonnet 5 | 2 | 2.50 | 4 | 0.20 | 10 |
  | Claude Sonnet 4.6 | 3 | 3.75 | 6 | 0.30 | 15 |
  | Claude Haiku 5.5 (prompt up to 100,000 tokens, `base`) | 0.10 | 0.125 | 0.20 | 0.01 | 0.50 |
  | Claude Haiku 5.5 (prompt over 100,000 tokens) | 0.50 | 0.625 | 1 | 0.05 | 2.50 |
  | Claude Haiku 4.5 | 1 | 1.25 | 2 | 0.10 | 5 |
- `cache_write_unknown_tokens` are priced at the 5-minute cache write price. A record whose cost from the price table includes such tokens (more than 0) has `source = estimate`, also when its tokens came from a log (lower bound: 5 min is the cheaper TTL). Claude Code records are not affected, because their cost is reported by the harness, not priced from the table.
- Aggregation queries for session, workspace and project totals, with and without archived items.
- Aggregates for the 015 cost UX (Q5), per session, workspace and project, with and without archived items, each returning: tokens by type (input, output, cache read, cache write 5m, 1h and unknown); cost sum of priced records only; count of `log` records and of `estimate` records; count and tokens of unpriced records (`cost_usd_equiv` NULL); a flag "cost reported by harness" (true when the scope includes Claude Code harness-reported cost); and the list of (provider, model) that have unpriced records, with the record count for each. Unpriced records count in token totals but never as 0 cost.
- One transactional action "save price override and reprice" (Q5): stores the user override and recomputes `cost_usd_equiv` only for records where it is NULL, in one transaction (all or nothing), and returns the number of records repriced. Records that already have a price keep their cost and `price_version`. An override saved from the UI uses `context_tier` any, `mode` standard and an open date range (no `valid_from` / `valid_to` limit), as in the 015 price dialog.
- One action "remove price override" (Q7), matching 015 D14 "Remove…": deletes the user override for a provider and model; records already priced keep their cost and `price_version`; new records with no shipped price get `cost_usd_equiv` NULL.

## Acceptance criteria

- A recorded Cursor `stop` payload produces one `log` record with the payload's token counts and `cost_usd_equiv` NULL when no Cursor price exists.
- With a manual price for that Cursor model, the same payload is priced with it.
- A Claude Code turn produces one `log` record whose tokens equal the snapshot difference and whose cost equals the `total_cost_usd` difference; a late snapshot (within 2 s) is included.
- With the injected statusline, the user's own statusline text is still shown in Claude Code; `~/.claude` is unchanged.
- An omp session that is not on screen produces one `log` record per assistant response with omp's token counts, model, provider and cost; the hook sends no message text. An `agent_end` without usage produces an `estimate` record whose token counts equal the stripped terminal character counts divided by 4; Cursor and Claude Code produce no estimate records.
- A Claude Haiku 5.5 request with a prompt (input + cache read + cache write) of 100,000 tokens is priced at the `base` row; the same request with 100,001 tokens is priced at the "over 100,000 tokens" row for all its tokens; a Claude Opus 4.6 request with a prompt over 200,000 tokens is priced at its standard row.
- A record for a model not in `pricing/<version>.json` and with no user price gets provider `unknown` (Cursor) and `cost_usd_equiv` NULL; after the user sets a price for it in Settings > Prices it is priced.
- Loading a newer `pricing/<version>.json` stores the new `price_version` on new records and keeps old records unchanged.
- Totals for a project equal the sum of its records.
- A record with `cache_write_unknown_tokens` and a 5-minute cache write price for its model gets cost = tokens × that price / 1,000,000 and source `estimate`; changing the 1-hour price does not change it. The same record with 0 such tokens keeps source `log`.
- For a project with priced, unpriced, `log`, `estimate` and harness-reported records across two workspaces, the 015 aggregates return per session, workspace and project the token sums by type, the cost sum of priced records only, the `log` / `estimate` counts, the unpriced count and tokens, the harness-reported flag and the (provider, model) list with counts; workspace values equal the sum of their sessions and project values the sum of their workspaces.
- "Save price override and reprice" for a model with N unpriced records and M priced records returns N, gives the N records a cost, and leaves the M records' cost and `price_version` unchanged; the override applies at any context tier, standard mode, any date. If the repricing fails, neither the override nor any record is changed.
- Records get `provider` `anthropic` for Claude Code, the reported provider for omp (without one, the `provider` field of the 003 profile, Q9), and the provider from the `stop` payload model for Cursor; changing the omp profile setting changes the provider of new records only (Q6). A Cursor model present in the price-table mapping gets its mapped provider; a model absent from it gets `unknown` (Q8).
- After "remove price override", records priced with that override keep their cost and `price_version`, and a new record for that model with no shipped price has `cost_usd_equiv` NULL (Q7).
- A user price override is still applied after an app restart and after loading a newer `pricing/<version>.json`; each record stores the `context_tier` derived from its prompt size, and a record whose tier is unknown is priced from `base` with source `estimate`.

## Architectural decisions

- Estimates are acceptable and the primary fallback (requirements.md §7 decision).
- omp usage comes from its hook events (2026-12-04, replaces the terminal estimate as the omp source); omp's session files are still not read.
- Claude Code transcript is not parsed (internal format), also not by 016 (its `last_reply` comes from the `Stop` hook payload); OTel and the omp JSONL log adapter are post-v1 (§11 pt 6).
- Proxy-based capture rejected (requirements.md §7).
- v1 ships a pricing file covering the Anthropic models; the full multi-provider price list is post-v1 (§11 pt 6).
- Cursor and non-Anthropic omp models: NULL cost until the user enters a price (open-risks.md pt 12).
