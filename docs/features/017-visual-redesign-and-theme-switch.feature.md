---
id: 017-visual-redesign-and-theme-switch
title: Visual redesign and theme switch
status: todo
type: feature
depends: []
relates: [001-app-foundation, 004-projects-and-workspaces, 005-tmux-session-backend, 006-terminal-view-and-session-actions, 009-claude-code-and-omp-status-adapters, 011-status-display-aggregation-and-unread, 015-cost-presentation, 018-keyboard-shortcuts]
tracker:
ui: true
---

# Visual redesign and theme switch

## Abstract

The app currently looks like a poorly done high-contrast mode: heavy borders, accent-coloured buttons and outlines everywhere, a six-colour palette, and many always-visible controls. This task gives the app a modern, minimal look, a manual Light / Dark / System theme (System by default), and fewer visible controls, so the common flows take the fewest steps. It is for software engineers running many agent sessions; UX comes first.

## Requirements

- A new design token set for light and dark: surface levels, text levels, subtle border, accent, status colours, radius, spacing, type scale and elevation. All renderer styles use tokens only.
- The look is minimal and modern: areas are separated by spacing and surface tone rather than borders; the accent is reserved for the primary action, selection and focus.
- Settings > General has a Theme choice: System (default), Light, Dark. A change applies at once without a restart, is stored in the settings table, and is applied at start before the first paint (no flash of the other theme). System follows the OS live, as today.
- Native parts (window chrome, native dialogs, context menus, scrollbars) follow the chosen theme.
- The terminal (open view and tile previews) uses the theme's palette; a theme change recolours open terminals live.
- Harness theme: the app resolves System to light or dark from the OS appearance; a harness only ever gets light or dark, never "system".
- Claude Code gets the resolved theme at every session start and resume as a per-session setting (`"theme": "light"` or `"dark"` in its `--settings` JSON). A running Claude Code session keeps its theme until it is restarted or resumed.
- OMP and every other harness get the theme through terminal colours in tmux, also for sessions with no attached view: the pane reports the theme's background and foreground when asked, and on a theme change the app notifies open terminals of the new light / dark mode.
- No harness config file is changed and Settings shows no extra hint about harness themes.
- The frame's "+" and the empty frame's "New session" button start a session with the workspace's default harness at once, without a dialog; the dialog stays available as "New session..." in the workspace menu.
- Each screen shows only the controls for its primary actions. Secondary and rare actions are reachable from one menu on the object they act on (context menu and a single "more" button). No feature is removed. Destructive actions keep their confirmation.
- Step targets from the canvas: open a session — 1 action; back to the canvas — 1 action; start a session with the workspace's default harness — at most 2 actions; reach a session that needs input — at most 2 actions.
- Every existing feature stays reachable with the mouse and with the keyboard; focus is always visible.
- Screen readers: no new work is required; existing accessible names and ARIA stay (no regression).
- Text and status indicators meet WCAG AA contrast in both themes; no state is shown by colour alone.

## Acceptance criteria

- Switching Theme between System, Light and Dark changes the whole app, native parts and open terminals at once, without a restart; after a restart the chosen theme is shown from the first frame.
- With System, changing the OS appearance while the app is open switches the app live.
- A fresh install starts on System.
- No colour literal exists in renderer styles outside the token file.
- Each step target above is met, counted from the canvas with a project open.
- Every action available before this task is still available (a checklist per screen, made by the Implementer and checked by the Reviewer).
- Existing accessible names, roles and keyboard paths still work (existing tests pass or are updated only for the new layout, never weakened).
- Body text, muted text and status labels meet 4.5:1 (large text 3:1) in both themes.
- With Theme set to System and the OS in dark mode, a new or resumed Claude Code session starts with `"theme":"dark"` in its `--settings` JSON, next to the existing hooks and statusline; in light mode with `"theme":"light"`. Light and Dark choices give the same values directly.
- A session with no attached view answers a background / foreground colour query with the current theme's terminal colours (tmux ≥ 3.4).
- After a theme change, an open terminal receives the light / dark mode notification (`CSI ?997;1n` dark, `CSI ?997;2n` light), and a new colour query returns the new colours.
- No file under the user's harness config directories (for example `~/.claude`, `~/.omp`) is created or changed.
- Clicking "+" on a frame, or "New session" on an empty frame, starts a session with the default harness and opens no dialog; "New session..." in the workspace menu opens the existing dialog.
- UX: colour tokens have the light and dark values of the UX table.
- UX: the canvas screen has no app header row; the always-visible controls are New project, Settings, the Needs input button (only when needed), "+" and "..." per frame, and the zoom control.
- UX: tree row and tile "..." buttons appear on hover, focus and selection without moving other content, and their menus also open by right-click and Shift+F10.
- UX: the workspace menu in the tree and on the frame has the same items; destructive items are last, after a separator.
- UX: "+" on a frame with a working default harness starts and opens a session with 1 action and no dialog; "New session..." in the workspace menu opens the dialog.
- UX: when the default harness is unavailable or the directory is missing, "+" opens the dialog showing the error; a failed start shows the reason and "Options...".
- UX: with no session needing input there is no Needs input button; with one it opens it in 1 action; with several, any of them opens in 2 actions, also from another project.
- UX: the open session bar has exactly two controls, back and "..."; Search history, Rename, End session, Delete session and Send now are in that menu as applicable.
- UX: the zoom control menu offers Zoom in, Zoom out, Reset zoom to 100% and Fit all.
- UX: a tile that needs input shows the badge icon and text and a need-colour ring; the statuses differ by icon shape and text with colour removed.
- UX: Settings > General shows "Appearance > Theme" first, with System, Light, Dark; choosing one applies it with no Save button; a failed save restores the previous choice and shows the error under the control.
- UX: in Dark, app start shows no light frame; switching theme with an open session keeps its scroll position and focus.
- UX: the terminal uses the mono stack at 13 px, and hints and the "Copied" notice do not change the terminal size.
- UX: every focusable control shows a 2 px focus ring distinct from selection.
- UX: with no projects the content area shows one "New project" button; every loading, empty and error state has the form described in UX decisions.
- UX: Settings > Harnesses shows "New profile" and the page menu; each profile's Edit and Delete are in its row menu.

## Architectural decisions

- Plain CSS custom properties, no UI library or CSS framework: the app already has a token file and a rule that styles use tokens; no new dependency.
- The theme choice is a single settings value; main sets `nativeTheme.themeSource` from it, and the renderer's `data-theme` follows `nativeTheme`, so native and web parts never disagree.
- The tray and dock icons keep following the OS menu bar, not the app theme (012).
- Sizes and slot widths fixed by the UX criteria of done tasks (004, 006, 011, 015) may change under this task's design. Behaviour and text from those tasks do not change, with one deliberate exception: the frame "+" and the empty frame's "New session" button start a session without the 006 dialog (the dialog moves to "New session..." in the workspace menu).
- The harness theme rides on the existing per-session injection (009): Claude Code's theme goes into the same `--settings` JSON as its hooks and statusline (one JSON, not a second flag), so the PRD constraint "hooks never modify user config files" holds. The flag overrides the user's own Claude Code theme (for example a daltonized one) in sessions started from this app; accepted.
- Theme for other harnesses goes through tmux, not harness flags: OMP has no theme flag and reacts to the terminal (OSC 11 colour query and mode 2031). The tmux session gets `window-style` background / foreground from the theme's terminal tokens, so a pane with no client still answers colour queries. xterm.js 6.0 has no mode 2031 / DSR 996 support, so the app sends `CSI ?997;1n` / `CSI ?997;2n` itself on a change.
- Live switching on a real OMP session and on tmux 3.4 (the PRD minimum) is untested; it was observed on tmux 3.8, Claude Code 2.1.335 and OMP 19.4.0.
- Keyboard shortcuts are task 018; this task only keeps every action keyboard-reachable. 018 depends on this task (its UX builds on 017); this task does not depend on 018.

## UX/UI decisions

### Direction
Quiet workspace: neutral surfaces separated by tone and spacing, one indigo accent (primary action, selection, focus only), colour otherwise only for status and danger. The native title bar stays and follows the theme.

### Colour tokens (light / dark)

| Token | Light | Dark | Use |
|---|---|---|---|
| canvas | #F6F6F5 | #141416 | window, canvas, content pages |
| sidebar | #EFEFED | #1A1A1D | tree, Settings navigation |
| frame | #EBEBE8 | #1D1D21 | workspace frame, grouped cards, table header |
| surface | #FFFFFF | #27272C | tile, dialog, menu, toast, field |
| hover | #E3E3DF | #323239 | hover, secondary button, skeleton |
| selected | #E2E8FD | #2A3358 | selected row or item |
| fg | #1C1C21 | #ECECF0 | body text |
| muted | #52525C | #ABABB5 | secondary text, icons |
| border | #DCDCD7 | #34343B | decorative hairline only |
| border-strong | #7C7C85 | #7A7A86 | field and checkbox outline (3:1) |
| accent / on-accent | #3B55D9 / #FFFFFF | #93A8FF / #10142A | primary button, focus ring, selection mark, links, unread |
| need / need-bg | #824600 / #FCEFD3 | #F5BE62 / #3B2D12 | needs input, maybe needs input |
| error / error-bg | #A8201A / #FCE7E5 | #FF9F97 / #44211F | error status, error text |
| working / working-bg | #1B569E / #E3EEFC | #93C0FF / #1C2F4B | working |
| idle / idle-bg | #27633A / #E2F1E6 | #8AD69E / #1B3526 | idle |
| neutral-bg (text: muted) | #E8E8E5 | #323239 | starting, exited, unknown, off |
| danger-fill / on-danger | #B3261E / #FFFFFF | #FF9F97 / #2B0B09 | confirm button of a destructive dialog |
| term-bg / term-fg | #FFFFFF / #1C1C21 | #18181B / #E4E4E9 | terminal and previews |

Terminal: the 16 ANSI colours keep today's values per theme; new term-cursor (= accent) and term-selection (= selected). Shadow and backdrop colours are tokens too.

### Type, shape, spacing, motion
- UI font: system-ui. Mono: ui-monospace, SF Mono, Menlo, monospace.
- Scale (size/line, weight): caption 12/16, 400; body 13/20, 400 (default); emphasis 13/20, 600; title 15/22, 600 (dialogs, sections); page 20/28, 600 (Settings and details headings, cost total); preview mono 11/14; terminal mono 13 (replaces the xterm default Courier 15). Numbers use tabular figures.
- Spacing: 4, 8, 12, 16, 24, 32. Radius: 6 control, 8 tile and menu, 12 frame and dialog, full for pills.
- Elevation: 0 flat; 1 tile (0 1px 2px); 2 menu, toast, popover (0 8px 24px); 3 dialog (0 16px 48px) over a dimmed backdrop. In dark, tone carries depth and shadows are secondary.
- Motion: 120 ms on hover, menu and toast only; none with reduced motion.

### Components
- Buttons: primary (accent fill; at most one per view or dialog), secondary (hover tone, no border), ghost (icon or text, transparent), danger-fill (destructive confirm only). Height 32, compact 28; no target under 24 x 24.
- Icons: a small in-repo inline SVG set (16 px, 1.5 stroke); it replaces the text glyphs. No icon library. Icon-only buttons keep an accessible name and have a tooltip.
- Fields: surface fill, border-strong outline, label above, error under the field.
- Focus: 2 px accent ring, offset 2 (inset in tree rows, tile preview, menu items). Selection: selected fill plus weight 600 (frames: 2 px accent ring); distinct from focus.
- One menu behaviour for every object: opens from a "..." button, right-click, ContextMenu key or Shift+F10; focus on the first item; Up, Down, Home, End; Esc or outside click closes and returns focus; one menu open at a time; destructive item last, after a separator, in error colour. Menus never get clipped by the window edge.
- "..." buttons on tree rows and tiles show on hover, focus within, selection and while their menu is open; their space is always reserved, so nothing shifts. Frame, bar and page "..." buttons are always visible.
- Status badge: tinted pill with a distinct icon shape per status plus the 011 text. Unread stays a dot.

### Shell and sidebar
- No app header row and no outer padding: sidebar and content fill the window. The "SE Harness" heading stays for accessibility, visually hidden.
- Sidebar (default 260 px, resizable 200-480, splitter drawn as a hairline that turns accent on hover): header "Projects" with one "+" icon button (New project); the Needs input button (below) when applicable; the tree; "Settings" (gear and text) pinned at the bottom. The "Project details" header button goes away (it is in the project menu).
- Rows are 32 px: chevron, name, directory warning, status slot, cost (muted, right), "...".
- Project menu: New workspace, Edit..., Project details, separator, Delete project...
- Workspace menu, identical in tree and frame: New session..., Edit..., Position and size..., separator, Delete workspace... ("Rename" in the frame menu opens the same dialog as "Edit" and is merged into it.)

### Needs input button
- Hidden when no session in any project needs input (including "maybe needs input"). Otherwise a need-tinted full-width button: bell icon, "1 needs input" / "<n> need input".
- With one session it opens it at once. With more it opens a list (session name; project / workspace; status text), in tree order; choosing a row opens the session, switching project if needed. Visible on the canvas, in an open session and on project details.

### Canvas and workspace frame
- Frames: frame tone, radius 12, no border, no header divider, no grip glyph; the header (40 px) is the drag handle. Overlap warning keeps its dashed outline and text.
- Header: name, harness (muted text, no box), status badge, unread, counters, cost, "+" (New session), "...". "+" and "..." are the only controls.
- "+" and the empty frame's "New session" button start a session at once with the workspace's default harness, generated name and workspace directory, and open it. While starting the button is disabled with a spinner. If the harness is unavailable or the directory is missing, the New session dialog opens with that error; if the start fails, a toast gives the reason with an "Options..." action. "New session..." in the workspace menu opens the dialog with all fields (harness, directory, name).
- Zoom: one control bottom right showing the percentage; its menu holds Zoom in, Zoom out, Reset zoom to 100%, Fit all, and stays open after Zoom in and Zoom out. Wheel and keyboard zoom are unchanged.

### Session tile
- Size and regions unchanged (240 x 152; 32 / 96 / 24). Surface fill, radius 8, elevation 1, no border.
- Header: unread dot, name, orchestrator badge, status badge, "...". Footer (muted caption): lifecycle text, child count, pending with "Send now", cost. Lifecycle texts are unchanged.
- A tile that needs input also gets a 2 px need-colour ring, in addition to the badge icon and text.
- Click anywhere on the preview opens. Menu: Send now (when pending), Open, Search history, Rename..., End session... (running), separator, Delete session...

### Open session view
- Bar (44 px, canvas tone, hairline below): back (arrow icon and "Canvas"; accessible name stays "Back to canvas"), name, harness (muted), status badge, lifecycle text, spacer, cost, "...". Two controls.
- "..." menu: Send now (when pending), Search history (not for lost), Rename..., End session... (running), separator, Delete session...
- Terminal fills the rest with 8 px / 12 px padding on term-bg. Escape-chord hint, copy hint and "Copied" appear as overlays at the bottom, so the terminal is never resized by them. Ended banner and attach error keep their texts as a tinted strip and a centred card (Retry primary).
- History search: 360 px right panel, surface tone, elevation 2; results are borderless rows with hover tone.
- Lost view: message, stored screen in a card, "Open project details" (primary).

### Project details
- Bar: "Back to canvas", project name (page size), spacer, "..." (New workspace, Edit..., separator, Delete project...).
- Cost: total in page size, token sentence and legend muted, "Include archived" checkbox, table with hairline row separators only; "Set price..." as ghost buttons.
- Archive: list left (320 px), viewer right in a term-bg card; selected row uses the selected fill and keeps its marker.

### Settings
- Same shell: sidebar with "Back to projects" on top, then General, Notifications, Harnesses, Prices (current one: selected fill). Content column max 720 px (Prices table may use the full width); settings grouped in frame-tone cards with a title.
- General, first card "Appearance": "Theme", a segmented control of three native radios in this order: System, Light, Dark; System preselected on a fresh install; help "System follows your computer's appearance." A click applies and saves at once, no Save button. While loading it is disabled; if saving fails the previous theme returns and "Could not save this setting. Try again." shows under the control. Arrow keys move the choice.
- Other General cards: "Power" (keep awake), "Agent orchestration", "Terminal" (screen reader mode).
- Harnesses: list rows (name, command muted, status badge, reason, "..."): row click edits; menu: Edit, separator, Delete (accessible names "Edit <name>", "Delete <name>"). Visible: "New profile" (primary) and a page "..." with "Restore built-in profiles"; the empty state shows both as buttons.
- Prices: "Needs a price" rows keep a visible "Set price..." button; "Your prices" rows get "..." with Edit and Remove...
- Notifications: same controls and texts in cards.

### Dialogs, banners, toasts, states
- Dialogs: surface, radius 12, 440 px (max 560), title size heading, actions right: Cancel (secondary), then the primary or danger-fill button. Destructive dialogs keep Cancel as initial focus and keep their texts. Native <dialog> dialogs in Settings look identical to the others.
- Banners: tinted strip with icon, text and action; no thick outline. Toasts: bottom centre, elevation 2, current timing and actions.
- Loading: skeletons in hover tone. Empty: one centred sentence and one primary button; with no projects only the centred "New project" button shows (the sidebar keeps "+"). Error: banner with the reason and "Retry".

### Theme behaviour
- The first painted frame, including the window background, already has the chosen theme. A change recolours app, dialogs, menus, scrollbars, previews and the open terminal in place: no reattach, scroll position and focus kept.

### Accessibility and text
- Text and status labels meet 4.5:1 and field outlines and focus ring 3:1 on the surfaces they sit on, in both themes. Status = icon shape plus text. Existing accessible names, roles and ARIA stay; no new screen-reader work.
- Keyboard: every control and menu is reachable with Tab and arrows as today; no new shortcuts (task 018). New UI strings are short English, kept with the existing strings (no i18n in the project).
