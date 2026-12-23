---
id: 096-feature-focus-region-bottom-line
title: Focus region line on the bottom edge of the active section
status: done
type: feature
depends: []
relates: [079-feature-focus-aware-side-pane-shortcuts]
tracker:
ui: true
---

# Focus region line on the bottom edge of the active section

## Abstract
In Split, the focus region indicator (079) is a 2px accent line on the top edge of the active section only (harness or side pane). The user works with their eyes on the agent input at the bottom of the window, so the top line is out of sight. This task repeats the same line on the bottom edge of the active section; the top line stays.

## Requirements
- R1. In Split, the active section (harness or side pane) shows the focus region line on its bottom edge as well as on its top edge.
- R2. The bottom line looks the same as the top one (thickness, colour token, transition, reduced motion) and spans the full width of its section; for the side pane it sits at the bottom of the whole pane, for every pane kind.
- R3. Both lines appear, move and disappear together, under the existing conditions (Split with the pane shown; none in Replace, hidden pane, or full-body workspace/project panes).
- R4. No layout shift; the line takes no space, is not focusable, not announced, and does not intercept pointer events.
- R5. The line does not hide terminal text, including the input row.
- R6. Focus region tracking, chords and Cmd+W behaviour (079) do not change.

## Acceptance criteria
- AC1. Split, focus in the harness: lines on the top and bottom edges of the harness, none on the side pane.
- AC2. Split, focus or press in the side pane (Terminal, Files, Changes, Worktrees, Artifacts): lines on the top and bottom edges of the side pane, none on the harness.
- AC3. Replace, hidden pane, canvas and full-body panes: no line at either edge.
- AC4. Changing the region changes no element's size and does not refit the terminals.
- AC5. The bottom line is visible in light and dark themes and covers no text of the terminal input row.
- UX: in Split the bottom line matches the top line in thickness, colour and transition, and with reduced motion neither animates.
- UX: the bottom line is flush with the active section's bottom edge and spans its full width, also after the splitter is moved.
- UX: moving between harness and side pane switches both lines of one section to both lines of the other; no state shows only one line or lines on both sections.
- UX: the bottom line stays visible while the active section is starting, connecting, ended, in error, lost, empty or loading.
- UX: in the side pane the bottom line does not stop clicks or scrolling on the content under it.

## Architectural decisions
- Extend the existing CSS indicator driven by `data-focus-region` (`src/renderer/styles/sessions.css`, "Focus region indicator"); no new state, event handling or token. Why: one source of truth for the region.
- The line is an overlay, not a border. Why: no layout shift.
- A one-sided line conflicts with the project rule `ux-focus-selection`; the user-approved 079 indicator and this request take precedence for the region indicator only.

## UX/UI decisions
- The bottom line repeats the top one: 2px, `--color-accent`, 100ms linear opacity transition, none with reduced motion. Why: the two read as one region mark.
- It is flush with the section's bottom edge and runs its full width, with no inset for the window's rounded corner. Why: it mirrors the top line.
- Harness: the line lies in the terminal's existing 8px bottom padding, so no spacing changes. Side pane: it overlays the last 2px of the pane content, scrolled content included. Why: no layout shift.
- It stays visible in every state of the section (starting, connecting, ended, error, lost, empty, loading). Why: the region does not depend on content state.
- No UI text, keyboard or focus change; the line is decorative and not announced.
