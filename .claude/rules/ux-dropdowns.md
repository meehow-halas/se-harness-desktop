---
paths:
  - "**/*.tsx"
  - "**/*.jsx"
  - "**/*.vue"
  - "**/*.svelte"
  - "**/*.html"
  - "**/*.css"
---

# Dropdowns and menus

- The highlight of a menu item (hover, focus, selected) has the corner radius that follows from the menu's own corner radius and padding. A square highlight inside a rounded menu is a violation.
- Items form one vertical list with equal height. The padding around the list is the same on every side, so the first and last items look inset the same way.
- Destructive items use the danger text color and come last, separated from other items by a divider when they share a group.
- A menu opens fully inside the viewport. Its maximum height scrolls internally.
- Arrow keys move focus through enabled items. Enter or Space runs the focused item. Escape closes the menu and returns focus to the element that opened it.
- A keyboard shortcut shown in a menu item is aligned to the right and matches a shortcut the app actually handles.
- Disabled items are visibly disabled and are not run by keyboard or pointer.
