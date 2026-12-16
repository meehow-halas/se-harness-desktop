---
paths:
  - "**/*.tsx"
  - "**/*.jsx"
  - "**/*.vue"
  - "**/*.svelte"
  - "**/*.html"
  - "**/*.css"
---

# Chips

- A chip with one meaning looks the same everywhere it appears in the app. A diff that gives an existing meaning a second look is a violation.
- One definition sets the chip's size (height, padding, font size). The chip fits the line height of the text around it and does not grow to fill its row.
- Chip text and background meet the contrast ratio for normal text in light and dark themes. The chip background stays distinguishable from the surface it sits on in both themes.
- An interactive chip has visible hover, pressed, and keyboard focus states. No ancestor with clipping (overflow hidden) cuts off its focus indicator.
- Space reserved for a chip is sized to the chip plus the app's standard spacing. No empty gutter wider than that.
- A chip's context actions are reachable by pointer (secondary click), by keyboard, and through the same actions the rest of the UI offers.
- A chip does not sit on top of a resize handle, splitter, or drag target.
