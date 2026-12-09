# Implementation prompt

## Goal

Sidebar session rows are ordered newest first (by creation time) in every workspace; nothing else reorders.

## Order

1. Reproduce: find where the sidebar builds session rows per workspace (`src/renderer/projects/treeModel.ts`, `TreeSessionRow.tsx`, `ProjectsView.tsx`) and confirm the current order against `listSessions` data (`src/main/sessions/sessionStore.ts:99`, `ORDER BY created_at, id`, ascending).
2. Fix: sort at the sidebar level, newest first, stable tie-break. Do not change the store query or shared data order.
3. Test: pure ordering function with several sessions and a created-later session; assert first row is newest. Check other consumers of the session list stay unchanged (`appTree.ts` palette recency, `ProjectDetailsView.tsx:54`, `archiveList.ts:50`).
4. Patch version bump and CHANGELOG line if shipped paths change.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/projects/ProjectDetailsView.tsx:54` `sortNewestFirst` — similar sort; reuse if its shape fits.

## What not to change

- `src/main/sessions/sessionStore.ts` query order, palette ordering (`shortcutTargets.ts`), workspace/project order, canvas order.
