# Implementation prompt

## Goal

Move every renderer control, dialog, menu, table, toast and icon onto React Aria Components and lucide-react through shared wrappers in `src/renderer/ui/`. Keep the 023/024 look on the existing tokens and keep every action, accessible name and keyboard path, except where the spec changes them for tables and the segmented control. Spec: `docs/features/026-headless-ui-library-for-controls-dialogs-tables-and-icons.feature.md`.

## Order

1. Before screenshots (spec requirement 18, light and dark) into `docs/feature-log/026-screenshots/`.
2. Add the two dependencies. Build the wrappers in `src/renderer/ui/`: Button (variants of 023), TextField / SearchField / TextArea, NumberField, Select, ComboBox, Checkbox, ToggleButtonGroup, Tabs, Menu, Dialog / Modal, Tooltip, Table, ToastRegion, and Icon on lucide-react. Restyle via `data-*` state attributes in the existing style sheets. Add the wrapper DOM tests.
3. Dialogs and forms: the `Modal` and `Field` in `projects/dialogs.tsx`, session dialogs, quit / cursor dialogs, price dialog (ComboBox), the Harnesses dialogs (native `<dialog>` removed), shortcut list.
4. Menus and toasts: session, zoom and row menus, the needs-input list, the toast region. Remove the old menu and toast code.
5. Settings and project details: General (NumberField), theme segmented (ToggleButtonGroup), notification settings, Prices table, project details tabs, Costs and Archive tables.
6. Remaining views: sidebar, canvas toolbar and tile buttons (not the canvas pointer surfaces), command palette input and buttons, banners, empty states.
7. Scan test with the allow-list, cleanup of unused code and CSS, after screenshots, per-view checklist of actions and accessible names, and a log row with any visible difference.

## New dependencies

- `react-aria-components` (exact version, 1.23.x or the current 1.x at implementation time; peer React 19 supported).
- `lucide-react` (exact version, current 1.x).

## Existing code to reuse

- `src/renderer/styles/tokens.css` — all sizes, colours, elevation and gradients; no new literal values.
- `src/renderer/styles/base.css`, `app.css`, `sessions.css`, `settings.css` — existing control looks; move selectors to the wrappers' `data-*` states.
- `src/renderer/ui/Icon.tsx` — keep the API and the `IconName` keys.
- `src/renderer/ui/Menu.tsx` — the `MenuItem` model (detail, shortcut, danger, separatorBefore, keepOpen, disabled) to keep in the new wrapper.
- `src/renderer/projects/dialogs.tsx` — `Modal` props (`busy`, `describedBy`, `wide`, `output`) and `Field` (label, hint, error, chevron) to keep in the new wrappers.
- `src/renderer/ui/DialogClose.tsx`, `Banner.tsx`, `EmptyState.tsx`, `pointerFocus.ts`, `shortcutHint.ts` — keep, switch their inner controls to the wrappers.
- `tests/renderer/escapeClosesLayers.dom.test.ts`, `select.test.ts`, `dialogField.test.ts`, `menuKeys.test.ts`, `styleStates.test.ts` — existing contracts. Keep the observable behaviour, and replace a test only when it asserts an implementation detail that is removed.

## What not to change

- `src/main/`, `src/preload/`, `src/shared/` — no IPC, data or theme value changes.
- `src/renderer/terminal/` — xterm rendering and keys.
- Canvas pointer model in `src/renderer/projects/Canvas.tsx` (pan, frame drag, resize, zoom limits, frame geometry).
- Token values in `src/renderer/styles/tokens.css`, and the palette pinned by `tests/renderer/tokens.test.ts`.
- Texts in `src/renderer/projects/strings.ts` and accessible names.
- No Tailwind, CSS-in-JS or library style sheet.

## Changes after implementation

The spec's "Added after implementation" criteria record fixes made after the first pass (tabs, archive toolbar and accordion, ComboBox, Checkbox, harness list hover, Set price labels, directory field, sidebar chips, icons `restore` / `check` / `folder` and the bell split). A review checks them like the other criteria. The default harness profile (migration 13) is outside this task.
