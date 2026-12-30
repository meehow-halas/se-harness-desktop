# Implementation prompt

## Goal

The side pane's bar ends with a tight pair of icon buttons (view mode, hide), each with a tooltip. The full-body pane shows "Back" as an icon button in the same place. Behaviour stays as it is.

## Order

1. The hide / back button as an icon button in the shared bar, with DOM tests.
2. The spacing of the pair at the right edge of the bar.

## New dependencies

None (`lucide-react` is already there).

## Existing code to reuse

- `src/renderer/shells/SidePane.tsx` — the bar and its `extras`, the view button as the look to match
- `src/renderer/ui/Button.tsx` — `iconOnly`, `compact`, `title` (tooltip)
- `src/renderer/ui/Icon.tsx` — the icon set; `back` exists
- `src/renderer/styles/base.css` — `button.compact`, `button.icon-button`: the shared look of both buttons
- `src/renderer/projects/ProjectsView.tsx` — `paneHideLabel` and the two `SidePane` call sites (session, full-body)
- `src/renderer/styles/sessions.css` — `.side-pane__bar`; tokens in `src/renderer/styles/tokens.css`
- `tests/renderer/paneTabsReorder.dom.test.ts` — pattern for rendering `SidePane` in a test

## What not to change

- Tab reordering (118) and the shared `Tabs` behaviour
- The hide and view handlers in `src/renderer/projects/ProjectsView.tsx`, focus, announcements, shortcuts
- The "Open shell" / "Hide shell" button in the session bar
- The hide actions inside `ShellPanel`
- Label texts in `src/renderer/projects/strings.ts`
