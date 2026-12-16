---
paths:
  - "**/*.tsx"
  - "**/*.jsx"
  - "**/*.vue"
  - "**/*.svelte"
  - "**/*.html"
  - "**/*.css"
---

# Tabs

- The selected tab is shown by more than color alone: weight, an indicator line, or a shape change.
- The tab list is keyboard operable: arrow keys move between tabs, and only the selected tab sits in the tab order.
- Each tab is linked to its panel (the panel is labelled by its tab), so assistive technology announces which content is shown.
- Tab labels are short. A label that does not fit truncates, and its full text is available through a tooltip or an accessible name.
- Hover, pressed, and keyboard focus states are visible on every tab, and no clipping ancestor cuts off the focus indicator.
- When the app stores UI state, the selected tab is restored after the view re-renders or the app restarts.
