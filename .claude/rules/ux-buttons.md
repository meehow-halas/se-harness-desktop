---
paths:
  - "**/*.tsx"
  - "**/*.jsx"
  - "**/*.vue"
  - "**/*.svelte"
  - "**/*.html"
  - "**/*.css"
---

# Buttons

- Buttons with the same role share one size. Buttons in a dialog, popover, or inline editor use the app's default button size, not a local size.
- A group of actions has at most one primary action: the one that confirms. The cancel action is secondary and placed before the primary one.
- Spacing between buttons in a group comes from the app's spacing scale, not a hard-coded value.
- Destructive actions use the app's danger style and ask for confirmation or offer undo.
- Every button has visible hover, pressed, keyboard focus, and disabled states, and an accessible name. An icon-only button has a label.
- A disabled button explains why it is disabled when the reason is not obvious from the surrounding UI.
- A button does not change its position or size between states (loading, disabled, normal).
