# Implementation prompt

## Goal

Cursor Agent statuses through an env-gated project `hooks.json` (merged with consent), hook mapping, candidate-window terminal matching with a time fallback, version check and regression fixtures. Spec: `docs/archive/features/010-cursor-status-adapter.feature.md`.

## Order

1. `hooks.json` merge/unmerge logic (app entries call `"$SEHD_HOOK" cursor <event>`, the 008 contract `sehd-hook <harness> <event>`) with diff preview and consent flow (after Save, or at the first Cursor session start in an unknown directory; once per effective directory). Decline leaves the file untouched and the session slot shows "Status off" (not "Unavailable"), with the "Set up…" Banner in the Edit dialogs. Unmerge with its own consent at project hard delete (014, spec D11). Cursor sessions start interactive (never `-p`) with `--trust`.
2. Event mapping through the 008 bus and the status store from 009. Turn end not reported: `working` → `idle` with "may be out of date" only after 60 s with no hook event and no tmux output change (`window_activity` of the pane unchanged); the next hook event clears it (Q9, Q10). Provider for usage: the `stop` payload `model` through the 013 price-table mapping, `unknown` when absent (Q11).
3. Candidate window, `capture-pane` polling, 4 s fallback, 10 s trust check; patterns and the tested-version list in the adapter config file `resources/adapters/cursor.json` (not in code).
4. Version check and profile warning: exact string match against the tested list in `resources/adapters/cursor.json` (starting entries `2026.11.22-e9042b2` and `2026.12.01-2cce722`; record a fixture for each with the snapshot script); a version not on the list warns on the profile, not blocking.
5. Fixtures, matcher unit tests, snapshot script; tests for the 60 s idle rule (output still changing keeps `working`), decline → "Status off", and model → provider mapping; live manual check.

## New dependencies

None expected.

## Existing code to reuse

- `brainstorming/poc/risk-tests/cursor-env-hooks/hooks.json`, `hooks-run.log` — gated command shape; reference only.
- `brainstorming/poc/risk-tests/cursor-plugin/approval-dialog.txt` — real dialog text for the first fixture.
- Endpoint (008), status store (009), session backend `capture-pane` (005), price-table model-to-provider mapping (013).
- Button, Dialog, Badge, Banner, Field (003), toast (004/006). New feature components (not shared): CursorHooksConsentDialog, HooksDiff (also used in "Remove" mode by 014). Statuses render through the 011 slot.

## What not to change

- `~/.cursor/**` and any user-level Cursor config.
- Non-app entries in a project's existing `.cursor/hooks.json`.
- `brainstorming/**`, `docs/prd.md`, `harness.config.json`, `.seh/**`.
