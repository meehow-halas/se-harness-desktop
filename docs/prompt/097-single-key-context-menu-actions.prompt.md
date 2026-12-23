# Prompt: 097-single-key-context-menu-actions

## Goal

Context menu items listed in `docs/features/097-single-key-context-menu-actions.feature.md` run on one key press and show that key.

## Order

1. Shared menu: per-item key, running it, showing it, type-to-focus off in menus with keys, with tests.
2. Assign the keys in every menu of the spec table.
3. Guide page.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/ui/Menu.tsx` — the one menu component; `onAction` already holds the close-then-select order. React Aria handles type-to-focus itself, so it has to be intercepted before it.
- `src/renderer/ui/RowMenu.tsx` — row menus (harness profile, price).
- `src/renderer/sessions/sessionMenu.ts`, `src/renderer/projects/objectMenus.ts` — session, project and workspace items.
- `src/renderer/notes/noteChipMenu.tsx`, `src/renderer/files/FilesPanel.tsx`, `src/renderer/changes/ChangesPanel.tsx`, `src/renderer/artifacts/ArtifactsPanel.tsx`, `src/renderer/worktrees/WorktreesPanel.tsx`, `src/renderer/settings/HarnessesView.tsx`, `src/renderer/settings/PricesView.tsx` — the other menus.

## What not to change

- `src/shared/shortcuts.ts` — no new or changed global shortcuts; menu keys are not part of that table.
- Menu item order, labels, disabled rules and confirmation dialogs.
