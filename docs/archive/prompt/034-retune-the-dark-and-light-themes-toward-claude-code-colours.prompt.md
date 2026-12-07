# Implementation prompt

## Goal

Both themes use the neutral-grey, blue-accent palette of the spec (`docs/features/034-retune-the-dark-and-light-themes-toward-claude-code-colours.feature.md`), with every contrast check passing and the ANSI colours untouched.

## Order

1. Dark token values in `src/renderer/styles/tokens.css` (anchors, then derived tokens: gradients, `*-bg`, grid, track, selected-row, shadow bases, terminal bg / fg / cursor / selection).
2. Light token values, same order.
3. Mirror `--color-canvas`, `--term-bg`, `--term-fg` in `THEME_COLOURS` (`src/shared/theme.ts`).
4. Tests: update `UX_TABLE` in `tests/renderer/tokens.test.ts` to the new values; add checks for the neutral-grey rule (requirement 1), ANSI values unchanged, accent hue range, and the dark working-vs-accent hue gap.
5. Light and dark screenshots (main window, Settings dialog, open terminal), referenced in the log; record any anchor shift (max 8 per channel) there.

## New dependencies

None.

## Existing code to reuse

- `tests/renderer/tokens.test.ts` — `contrast()`, `TEXT_PAIRS`, the mirror test against `THEME_COLOURS`
- `src/renderer/terminal/terminalTheme.ts` — already reads `--term-*` and follows `data-theme`

## What not to change

- Token names and the token set in `src/renderer/styles/tokens.css`
- Component CSS: `src/renderer/styles/app.css`, `base.css`, `controls.css`, `sessions.css`, `settings.css`
- `src/renderer/terminal/terminalTheme.ts`
- The 16 ANSI `--term-*` values in both themes
- Existing contrast checks (do not weaken or remove them)

Versioning per `CLAUDE.md`: `src/` changes, so bump the version; recommendation patch (no new behaviour or config key), extend the `CHANGELOG.md` entry for the untagged version.
