---
id: 015-cost-presentation
title: Cost presentation
status: done
type: feature
depends: [004-projects-and-workspaces, 006-terminal-view-and-session-actions, 013-usage-collection-and-pricing, 014-session-archive]
relates: [011-status-display-aggregation-and-unread]
tracker:
ui: true
---

# Cost presentation

## Abstract

Users need to see what their agent work costs where they work: next to each session and workspace, and in a project details view with a breakdown that can include archived items. Estimates must be visibly different from logged values, and users must be able to enter prices the app does not ship, such as Cursor models.

## Requirements

- Tree: cost next to each workspace and project (no session nodes, 004), in the slots from 004; the slot shows cost only, tokens are in the tooltip, the accessible description and project details.
- Project details: total plus breakdown per workspace and per session, with a filter "include archived" (default off).
- Values with source `estimate` (or containing estimated parts) are visually distinct from `log` values; a cost reported by the harness (Claude Code) is labelled as such.
- A missing price shows "No price" instead of a cost (tokens in the tooltip and details); it is never shown as 0.
- Costs are labelled "API price equivalent".
- Settings: manual price entry per provider/model/token type (stored as user overrides in the 013 price table); a change reprices records that had no price.
- Displayed values update live as records arrive.

## Acceptance criteria

- A session with only `estimate` records shows its cost marked as estimate; a session with `log` records shows it unmarked; a mix is marked as partly estimated.
- A Cursor session without a price shows "No price" in the slot and its tokens in the tooltip; after a manual price is entered, it shows a cost.
- Project details totals equal the sum of shown rows; toggling "include archived" adds archived workspaces and sessions and changes the total accordingly.
- The tree values for a workspace equal the sum of its sessions.
- UX: Tree nodes for workspace and project show cost in a 56 px slot right of the status slot; adding or changing a value changes no node width or height.
- UX: The frame header cost slot stays 56 px and shows the workspace cost.
- UX: The session tile footer shows lifecycle text left and a 56 px cost slot right; the tile stays 240×152, lifecycle text truncates before the slot, accessible name stays "<name>, <status label>" (the 011 status Badge label, plus ", unread" when marked; 006 D1), cost in the accessible description.
- UX: The open-view bar shows a 56 px cost slot after the status text and before the spacer; order Back to canvas, name, harness Badge, status text, cost, then actions; below 720 px the name truncates first and the slot stays.
- UX: Tile and bar show the same cost text for the same session; tree node and frame header show the same cost text for the same workspace.
- UX: Slot format: below $10 two decimals; $10 to $999 whole dollars; from $1,000 "$1.2k"; non-zero below one cent "<$0.01"; details and tooltips two decimals with thousands separators.
- UX: log-only shows no mark; estimate-only prefix "~"; mixed "~" and "*"; each mark has hidden text and the tooltip names the state.
- UX: Some unpriced records: "≥" before the cost; tooltip states the number of records without a price.
- UX: Records and no price: "No price", never "$0" or "$0.00"; tokens in tooltip and accessible description; hint points to Settings > Prices.
- UX: No usage records: "—" with text alternative "No usage recorded yet".
- UX: Every cost tooltip and the details column header contain "API price equivalent"; details shows the legend for "~", "*" and "≥" as visible text.
- UX: A harness-reported cost (Claude Code, omp) is labelled "Reported by harness" in the tooltip and "Log (reported by harness)" in the Source column.
- UX: The accessible description of node, frame, tile or bar contains the cost sentence with marks and token counts; the same is available by keyboard in project details.
- UX: Live cost updates change in place, no layout shift or animation, no live-region announcement.
- UX: Project details has a "Cost" section with total, total tokens, legend and checkbox "Include archived", off on every open.
- UX: Toggling "Include archived" adds archived workspaces and sessions (labelled "Archived") and changes the total; polite live region announces row count and total; the Archive section is unchanged.
- UX: The breakdown is a native table with caption and columns Name, Input, Output, Cache, Cost, Source; workspace rows hold subtotals; session rows indented; "Total" footer equals the sum of workspace rows.
- UX: Column headers are buttons with aria-sort; default cost descending with unpriced rows last; live update does not reorder rows.
- UX: A session row with unpriced records shows "Set price…", opening the price dialog with provider and model pre-filled.
- UX: Settings > Prices lists models needing a price (with counts) and the user's prices; shipped prices are read-only and only their version is shown.
- UX: The price dialog has Provider, Model and five per-million fields; Save disabled until provider, model and at least one valid price; each error under its field linked by aria-describedby.
- UX: Saving shows progress with Save disabled, then toast "Price saved. <n> records repriced."; a Cursor session that showed "No price" then shows a cost; failure shows a Banner and keeps the dialog open.
- UX: Removing a user price asks for confirmation with "Cancel" focused first and states that priced records keep their cost.
- UX: Archive rows show cost in their 56 px slot whatever the filter state.
- UX: The cost region and Settings > Prices each have loading (aria-busy skeleton), empty and error (Banner with "Retry") states.
- UX: All new controls are native, at least 24 px, with visible focus; no state relies on colour alone; colours from tokens only.

## Architectural decisions

- All sums come from the 013 aggregation queries; the renderer does no cost math.
- Repricing on a new manual price applies only to records with NULL cost, so logged history keeps its `price_version`.

## UX/UI decisions

- D1 Where numbers appear. Tree: cost in the 56 px slot of workspace and project nodes, right of the 64 px status slot. Frame header: workspace cost in the 56 px slot after the status slot. Session tile: 56 px cost slot at the right of the 24 px footer (change to 006 D1/D2). Open-view bar: 56 px cost slot after the status text, before the spacer (change to 006 D6). Project details: cost region. Archive list: 56 px slot per row. Slots keep their size empty or filled. Values come from the 013 aggregation; the renderer does no math. Tree values exclude archived items; a workspace value equals the sum of its sessions.
- D1b Tile and bar. Tile footer: lifecycle text ("Running", "exited (7)", "killed", "lost") left, truncated before the cost slot; tile stays 240×152; primary name stays "<name>, <status label>" (the 011 status Badge label, plus ", unread" when marked; 006 D1; the footer lifecycle text is not part of it); cost goes into the accessible description. Bar: slot between status text and spacer; below 720 px the name truncates first. Ended or lost sessions show their last known cost the same way.
- D2 Slot format. Text 12 px, tabular numerals, right-aligned, tokens only, never truncated. Below $10: two decimals ("$1.23"). $10 to $999: whole dollars ("$12", "$845"). From $1,000: one decimal and "k" ("$1.2k", "$12k"). Non-zero below one cent: "<$0.01". True zero with priced records: "$0.00". Project details and tooltips: two decimals with separators ("$1,234.56"). Tokens compact in tight places ("845", "12.3k", "1.2M"); full numbers with separators in tooltips and details. en-US via Intl, USD only. The slot shows cost only.
- D3 Markers (text glyphs, never colour only; glyph aria-hidden, visually hidden word follows). log only: no mark ("$1.23"). estimate only: prefix "~" ("~$1.23", hidden "estimated"). Partly estimated: "~" prefix and "*" suffix ("~$1.23*", hidden "partly estimated"). Some records without a price: "≥" replaces "~" ("≥$1.23", hidden "at least"); tooltip lists all conditions. Harness-reported cost (Claude Code) counts as log: tooltip "Reported by Claude Code", Source column "Log (reported by harness)". "API price equivalent" in every tooltip, in the details column header, and as a note under the summary. Visible legend in the details cost region: "~ estimated from terminal output · * partly estimated · ≥ at least, some records have no price. Costs are API price equivalent, not what you were billed."
- D4 Missing data. No usage records: "—" (aria-hidden) with text "No usage recorded yet". Records but no price: text "No price" (never "$0"); tokens in tooltip and details; hint "Set a price in Settings > Prices". "No cost data yet" is only the empty state of the details breakdown. Loading: slots reserved and empty (aria-busy as 004/011). Query error: "—" with tooltip "Cost unavailable. Open project details to retry."
- D5 Tooltip and accessible description. The cost sentence is part of the accessible description of node, frame, tile or bar, e.g. "Cost $12, partly estimated, API price equivalent; 1.2M tokens (input 800k, output 150k, cache 250k)". Hover or focus tooltip repeats it; Esc closes. Slots are not tab stops; keyboard access to every value is the details table.
- D6 Live updates. Values change in place from pushed aggregates, at most once per second per node; no animation, no layout shift, no live-region announcement. In details, a refresh updates cells in place without reordering rows.
- D7 Project details cost region. In the 014 slot, above the Archive section, a section with h2 "Cost". Summary: total cost (with D3 marks), total tokens, legend. Filter: native checkbox "Include archived", default off, resets to off on every open, not persisted. Toggling refetches; region aria-busy and keeps old rows until new ones arrive; polite live region then announces "Showing <n> rows, total <cost>".
- D8 Breakdown table. Native table, caption "Cost by workspace and session". Columns: Name, Input, Output, Cache (read + write), Cost (API price equivalent), Source. Workspace row bold subtotal, session rows indented, always expanded. Archived rows (filter on) carry a text Badge "Archived" (workspace: "(archived workspace)"). Footer "Total" = sum of workspace rows = summary value. Source values: "Log", "Log (reported by harness)", "Estimate", "Partly estimated". Session row with unpriced records: "No price" or "≥$x" plus "Set price…" button opening the D13 dialog pre-filled with its first unpriced provider and model. Below 720 px: horizontal scroll inside a focusable, named container; Name column sticky.
- D9 Sorting. Column headers are native buttons with aria-sort. Default: Cost descending, unpriced rows last. Sorting reorders workspaces among themselves and sessions within their workspace, applied on activation. Live updates change values in place without re-sorting; new rows appear at the end of their group until the next sort or reopen.
- D10 Totals with unpriced records. Total cost is the sum of priced records and carries "≥" when any record is unpriced. Under the summary: "<n> records have no price" with a button to Settings > Prices. Total tokens always include unpriced records.
- D11 Archive list. Each archive row shows its own cost in the 56 px slot, same format and marks as the tree, regardless of the filter (014: filter affects only totals and breakdown).
- D12 Settings > Prices. New section after Harnesses; Settings order: General, Notifications, Harnesses, Prices (012 puts Notifications directly after General); heading and note: "Prices are API price equivalents per million tokens. Shipped prices are read-only (version <v>). Your prices override them." Two lists. "Needs a price": one row per provider and model with unpriced records, record count, "Set price…". "Your prices": provider, model, five price columns, "Edit", "Remove…". States: skeleton rows while loading; empty: "Every model in your history has a price." and "No custom prices yet."; error Banner "Could not load prices. <reason>" with "Retry".
- D13 Price dialog. Dialog and Field (003). Title "Set price" or "Edit price". Fields: Provider (required, text with suggestions from usage records); Model (required, text with suggestions); five optional prices in USD per million tokens: Input, Output, Cache read, Cache write (5 min), Cache write (1 hour); at least one required. Hint under "Cache write (5 min)": "Also used for cache writes whose duration is unknown, such as Cursor's." Read-only line shows the shipped price when one exists. Fixed note: "Applies to all dates, any context size, standard mode." Inline validation linked by aria-describedby: "Enter a number of 0 or more, for example 3.00.", "Enter a provider.", "Enter a model.", "Enter at least one price.". Save disabled until valid; progress while saving; focus to first invalid field on error. An existing override for the same provider and model opens as Edit with "Update". 004 dialog rules apply.
- D14 Save, reprice, remove. Saving and repricing are one operation. Success: dialog closes, toast (role="status") "Price saved. <n> records repriced." or "Price saved. No earlier records used this model.". Failure: Banner in dialog "Could not save the price. <reason>. Nothing was changed." with "Try again". Repricing touches only records with no price; logged history keeps its price_version. "Remove…" asks "Remove your price for <model>?" with text "Records already priced keep their cost. New records without a shipped price will show 'No price'." Buttons "Cancel" (initial focus) and "Remove price". No undo. Tree, tile, bar, details and archive refresh at once after a save.
- D15 Details states. Loading: skeleton rows, aria-busy. Empty: "No cost data yet. Usage appears here after a session finishes a model turn." Filter off with data only in archived items: "No cost data in active sessions. Turn on Include archived to see archived items." Error: Banner "Could not load costs. <reason>" with "Retry".
- D16 Accessibility. Tokens-only colours, contrast 4.5:1; marks, status and source as text; native table, buttons and checkbox; targets at least 24 px (28 preferred); visible focus ring; strings centralised.
- D17 Reuse. Button, Badge, Banner, Dialog, Field (003), Tree slots (004), toast. New feature components (not shared): CostValue (format and marks, used by every slot), CostBreakdownTable, PricesSettings, PriceDialog. Tabs not used.
