# Implementation prompt

## Goal

Review notes on the Artifacts preview, inserted into the harness with `artifact:` references and line ranges, stale-checked against the store.

## Order

1. Artifact reference kind for notes and its inserted text.
2. Note creation on the artifact preview and insertion through the existing gate.
3. Stale check against the artifact content in the store.

## New dependencies

None.

## Existing code to reuse

- `src/shared/reviewNotes.ts` — note model, `buildInsertText`, `checkStale`.
- `src/renderer/notes/insertNotes.ts`, `src/renderer/notes/useReviewNotes.ts`, `src/renderer/notes/NoteComposer.tsx`, `src/renderer/notes/ReviewNotesBar.tsx` — UI and gate.
- The 075 preview: `FilePreviewer.tsx` and `markdownPreview`.
- `src/renderer/projects/strings.ts` for the new UI strings.

Implementation note: `checkStale` (`src/shared/reviewNotes.ts:135`) skips kinds other than `lines` today, so artifact notes must be matched by quote text like `lines`.

Implementation note (stale for both views): a formatted-Markdown note already has a source line range (block rule, D2). At creation store the source text of those lines as the stale-check quote, and match it exactly like `lines` notes, so `checkStale` handles artifact notes of both views (Source/Raw and formatted Markdown). Same / moved / changed: exact quote lines at the same place = same, at exactly one other place = moved, otherwise changed. Unverified: which tokens `src/renderer/files/markdownPreview.ts` gives for lists and blockquotes (line map); confirm before relying on D2.

## What not to change

- Note behaviour and inserted text for Changes (058) and Files (059).
