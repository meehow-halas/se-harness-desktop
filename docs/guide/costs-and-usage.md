# Costs and usage

The app shows what each session would cost at public API prices. This is an **API price equivalent**, not what you were billed.

## Where costs appear

- Each session's cost.
- Workspace and project totals, in **Project details** (tabs **Overview**, **Costs**, **Archive**).
- Archived items keep their cost history.

The cost column heading is **Cost (API price equivalent)**.

## Markers

| Marker | Meaning |
|---|---|
| `~` | Estimated from terminal output. |
| `*` | Partly estimated. |
| `≥` | At least this much; some records have no price. |
| No price | The model has no price in the table. |

## Pricing source

- The app ships a read-only price table, per million tokens, with a version number.
- **Settings > Prices** lists models that have usage without a price (**Needs a price**), and your own prices. Your prices override the shipped ones.
- Prices are USD per million tokens. Columns: **Input**, **Cache read**, **Output**, and provider and model.

## Usage collection

The app records token usage per turn:

- Claude Code: from its statusline data, as the difference between two snapshots (turn start and end).
- omp: the numbers omp reports for each response. Older hook data falls back to an estimate from terminal text.
- Cursor Agent: from its stop payload (work in progress).

Unverified: whether the app's statusline setting is changed by the app itself or only read. The user's own `~/.claude/settings.json` statusline is read-only to the app.

Back to the [guide index](index.md).

## Sources

- src/renderer/projects/CostSection.tsx
- src/renderer/cost/costFormat.ts
- src/renderer/cost/breakdownRows.ts
- src/renderer/settings/PricesView.tsx
- src/renderer/settings/priceForm.ts
- src/main/usage/pricing.ts
- src/main/usage/overrides.ts
- src/main/usage/claudeTurns.ts
- src/main/usage/claudeStatusline.ts
- src/main/usage/ompEstimate.ts
- src/main/usage/userStatusline.ts
- src/main/usage/recorder.ts
- resources/pricing/2026-11-30.json
