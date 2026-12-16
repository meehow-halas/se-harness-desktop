---
paths:
  - "**/*.tsx"
  - "**/*.jsx"
  - "**/*.vue"
  - "**/*.svelte"
  - "**/*.html"
  - "**/*.css"
---

# Focus and selection

- A keyboard focus indicator is fully visible. Its box lies inside the box of the element's nearest scrolling or clipping ancestor. When a control sits in a list or any container with overflow hidden or auto, its focus indicator is drawn inside the control's own box (negative offset), not outside it.
- The focus indicator uses the same corner radius as the element it outlines.
- Selection and keyboard focus are different signals. Selection is a persistent state; focus is temporary. Do not express both with the same outline.
- A selected or highlighted item inside a rounded container has the same corner radius as the items of the menus and lists in the app, and is inset by the container's padding. A square highlight inside a rounded container is a violation.
- A row or item highlight does not touch the edge of its container when the container has padding; the highlight sits inside that padding.
- A change of selection or focus never shifts layout (no border width or padding change between states).
- A state (current, selected, missing, focus, error) is never shown by a border or accent on one side only (a left, right, top or bottom bar, an inset bar, a border-left/right/top/bottom). Show it with a chip or text, a fill, or a ring around the whole box.
  Exceptions: the selected tab's underline (controls.css, `ux-tabs`) and the pane splitter's edge while hovered or focused (app.css).
