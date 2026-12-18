# Session auto name never taken from tag markup

## Goal

`deriveAutoName` never returns tag markup: closing tags with attributes close their block, markup-only lines are skipped, and text outside tag blocks wins over text inside them. Spec: `docs/features/073-bug-session-auto-name-never-tag-markup.feature.md`.

## Order (phases)

1. Tests first in `tests/main/sessionName.test.ts` (new describe block after the 038 R1 block): the spec's acceptance examples, including the exact 568e1d7c prompt shape.
2. Name rule in `src/main/sessions/sessionName.ts`: block detection (closing tag with attributes, same-name pairing, block ends a line), markup-only line skip, outside-before-inside source order; keep the 021 cleaning and 40-character cut.
3. Patch version bump (`package.json`, `package-lock.json`, 0.19.0 → 0.19.1 unless the current untagged version already has an entry) and a `### Fixed` line in `CHANGELOG.md`.

## New dependencies

None. No HTML/XML parser.

## Reuse

- `firstLine`, the 40-character cut and the `/` / `[sehd]` checks in `src/main/sessions/sessionName.ts`.
- The attribute pattern of `WRAPPER_TAG` (quoted values may hold `>`).

## Do not change

- `src/main/sessions/sessionService.ts` (`autoNameFromPrompt`, create path), the session store and hook handling.
- `promptFromPayload`.
- Existing tests in `tests/main/sessionName.test.ts`: do not edit or weaken them.
- omp naming.
