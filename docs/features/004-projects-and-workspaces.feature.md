---
id: 004-projects-and-workspaces
title: Projects and workspaces
status: implemented
type: feature
depends: [001-app-foundation, 003-harness-profiles]
relates: [005-tmux-session-backend, 006-terminal-view-and-session-actions, 011-status-display-aggregation-and-unread, 014-session-archive, 015-cost-presentation]
tracker:
ui: true
---

# Projects and workspaces

## Abstract

Users organize agent work into projects, and each project into workspaces that group parallel sessions. This feature adds both entities with their mandatory default harness and its inheritance, the project tree in the left column, and on the right a Miro-like canvas of the selected project. On the canvas each workspace is a freely placed frame that holds a grid of session tiles; the tiles themselves (thumbnail, opening the terminal) arrive in 006.

## Requirements

- Project: name, mandatory default harness profile, optional default working directory. Contains workspaces.
- Workspace: name, mandatory harness (pre-filled from the project, user may change it), optional working directory (defaults to the project's). Contains sessions.
- Changing a project's or workspace's harness does not change existing sessions; it applies to new ones only.
- Create, rename and edit projects and workspaces. Deleting workspaces and projects is owned by 014 (soft delete, archive).
- Left column: tree of projects with expandable workspaces. Sessions are never tree nodes: they appear only as tiles on the canvas. Each workspace node shows the number of its sessions (the tiles in its frame; archived excluded, 014), once 005/006 exist. Nodes have slots for status (011) and cost (015).
- Exactly one project is selected at all times while at least one project exists.
- Right part (viewport): a pannable, zoomable canvas of the selected project. Each workspace is a frame with a header (name, harness badge, slot for status and aggregation from 011 and cost from 015) and a body holding a grid of session tiles. Each tile has a slot for a status badge (011); tile content belongs to 006.
- Gestures on the canvas:
  - dragging the empty background, or any area that is not a frame header or frame border, pans the canvas;
  - dragging a frame header (the only move handle) moves the frame;
  - dragging a frame border or corner resizes the frame;
  - a click on a tile (pointer moved less than 4 px) opens the session (006); a drag that starts on a tile pans the canvas;
  - while a session terminal is open (006), canvas gestures are inactive.
- Tile grid: tile size is fixed at 100% zoom; columns = max(1, floor((frame inner width + gap) / (tile width + gap))); tiles flow row-major in session creation order; a new frame is 3 columns wide; widening a frame moves tiles up into fewer rows. Tiles cannot be reordered by drag.
- Frames never overlap. Position and size snap to an 8 px grid. During a drag that would overlap, the frame shows a warning outline; a drop in collision returns the frame to its last valid position; a resize stops at the neighbour's edge. Keyboard move and resize follow the same rules.
- Frame height: no scrolling inside a frame. Height is never below what its tiles need and grows automatically when rows are added (new session or narrower frame); the user may make a frame taller but not shorter than its content; it does not shrink by itself when rows are removed. A frame in the way below is pushed down, together with the frames below it, so nothing overlaps. Minimum frame size: 1 column × (header + 1 tile row).
- A new workspace is placed at the first free position in the visible area, and the canvas pans to it.
- Wheel and zoom: wheel without modifier pans vertically (two-finger trackpad scroll pans in both axes); Shift+wheel pans horizontally; Cmd/Ctrl+wheel and pinch zoom around the pointer. Zoom range 50–150%. Cmd/Ctrl+= and Cmd/Ctrl+- change zoom by 10 points around the viewport centre; Cmd/Ctrl+0 resets to 100%. A "Fit all" action fits all frames within the range. A zoom indicator in a canvas corner shows the percentage and resets to 100% on activation.
- Persistence: frame geometry (x, y, width, height) is stored with the workspace; canvas pan and zoom are stored per project in the persisted UI state from 001. Both are restored after restart.
- Tree and canvas stay in sync: selecting a workspace in the tree pans the canvas to centre its frame and focuses it; selecting a frame selects its tree node.
- Keyboard and screen reader:
  - the tree holds projects and workspaces only; every frame action is also in the workspace node menu; session actions are in the tile menu (006 D4), reachable by keyboard on the canvas; no action needs a pointer gesture;
  - on the canvas: Tab / Shift+Tab move across frames in spatial order (row by row, left to right), arrow keys move across tiles inside a frame, Enter opens a tile;
  - on a focused frame: Alt+arrows move it by 8 px, Shift+Alt+arrows by 64 px; Ctrl+Alt+Left/Right change width by one tile column, Ctrl+Alt+Up/Down change height by one tile row;
  - arrow keys on the focused canvas background pan; focusing a frame scrolls it into view;
  - a live region announces the result of a move or resize, including a refused move;
  - the frame menu has "Position and size…", a dialog with X, Y, columns and height.
  The Designer may change the exact key bindings, not the capabilities.
- Working directories are chosen with a directory picker and must exist.
- Tree expansion state and last selected project/workspace persist across restarts.

## Acceptance criteria

- A project cannot be saved without a harness; a workspace form pre-fills the project's harness and accepts a different one.
- A workspace without its own directory uses the project directory.
- Changing a project harness leaves the harness of existing workspaces and sessions unchanged and pre-fills new workspaces with the new value.
- Projects and workspaces persist across restarts, as do expansion, selection, frame geometry, and each project's canvas pan and zoom.
- Selecting a project in the tree shows its canvas with its workspace frames at their saved positions.
- A frame 3 columns wide with 7 tiles shows 3 rows; widened to 4 columns it shows 2 rows and the tile order is unchanged.
- A frame cannot be resized below 1 column or below the height of its content. Adding a tile that starts a new row makes the frame taller and pushes the frame below it down without overlap.
- Dragging the empty canvas changes only the pan; dragging a frame header changes only that frame's x/y, and the saved x/y are multiples of 8.
- A drop that would overlap another frame restores the previous position; a resize stops at the neighbour's edge.
- Wheel pans vertically, Shift+wheel pans horizontally, Cmd/Ctrl+wheel zooms; zoom never leaves 50–150%.
- Moving and resizing a frame with the keyboard only stores the same result as the same move with the mouse.
- Selecting a workspace in the tree makes its frame visible on the canvas and focused.
- A new workspace's frame is placed at the first free position in the visible area, overlapping no other frame, and the canvas pans to it.
- UX: Left column shows the tree (role="tree") with projects, expandable workspaces, and an empty status/cost slot on each node. Adding a value to the slot does not change node width or height.
- UX: The tree has no session nodes and a workspace node does not expand; it shows the number of sessions in its frame (live and ended, archived excluded) as a muted number after the name, with the accessible text "<n> sessions" ("1 session" for 1); at 0 it is absent, and a change does not change node height.
- UX: A frame has role="group" with the name "<name>, <n> sessions, <top status>"; its tiles are buttons in grid order.
- UX: Enter or Down arrow on a frame focuses its first tile and Esc returns to the frame; Home/End go to the first/last tile and Up/Down move one row.
- UX: Every session action (Open, Search history, Rename…, End session…, Delete session…) is reachable by keyboard through the tile menu (Shift+F10 or ContextMenu).
- UX: Project dialog has Name, Default harness (select from 003 profiles) and Default working directory. Save is disabled until name and harness are set. Harness has no default value.
- UX: New workspace dialog pre-selects the project's harness and lets the user change it. Under the empty directory field the text "Uses project directory: <path>" appears.
- UX: Directory is chosen via "Browse…". The field does not accept manual input. A missing directory shows an inline error with the path and blocks Save.
- UX: When editing a project or workspace harness, the text "Applies to new workspaces and sessions only. Existing ones keep their harness." is visible.
- UX: Empty states show a message and an action button: no projects ("No projects yet" + "New project"), no workspaces ("No workspaces in this project" + "New workspace"), no sessions ("No sessions yet").
- UX: Node menu contains Edit, Rename and (for projects) New workspace, and does not contain Delete until 014 adds it (see 014).
- UX: Tree is keyboard operable: Up/Down move focus, Right/Left expand and collapse, Enter selects, F2 renames, Esc cancels rename.
- UX: Dialogs trap focus, Esc cancels, Enter submits, and focus returns to the trigger on close, except the Cursor consent dialog that opens after Save (010 D1), which returns focus to the new or edited tree node. On validation error focus moves to the first invalid field.
- UX: After app restart the tree has the same expansions and selection, and the left column has the same width. If the saved item is gone, the first project is selected.
- UX: A saved directory that no longer exists marks the node with a warning icon with text alternative and does not block editing.
- UX: When no harness profile exists, Save in the dialog is disabled and a Banner points to Settings > Harnesses.
- UX: At 100% zoom a tile is 240×152 px with gap 16; a frame is 256 × columns + 16 wide and 168 × rows + 56 high, and saved sizes are multiples of 8.
- UX: A frame header shows, in order, grip, name, harness Badge, a 64 px status slot, a 56 px cost slot, a "+" New session button and a "Workspace actions" menu; the slots keep their size when empty and when filled. (011 D7 changed the status slot to flexible up to 176 px; the cost slot stays 56 px.)
- UX: Dragging the header (not its buttons) moves the frame; 8 px edge zones and 16 px corner zones resize it.
- UX: A colliding drag or resize shows a dashed warning outline on both frames and the text "Overlaps <name>"; a drop in collision animates back to the last valid position, without animation under prefers-reduced-motion.
- UX: The zoom toolbar sits bottom-right outside the transform with "−", the percentage (resets to 100%), "+" and "Fit all", each target ≥ 32 px; Fit all never zooms above 100% or below 50%.
- UX: Cmd/Ctrl+1 fits all, Cmd/Ctrl+0 resets, Cmd/Ctrl+= and Cmd/Ctrl+− zoom, Cmd/Ctrl+Shift+W closes the open terminal; Esc does not close it; "Back to canvas" shows the shortcut.
- UX: Tab / Shift+Tab visit frames in spatial order; Alt+arrows move a focused frame 8 px, Shift+Alt+arrows 64 px, Ctrl+Alt+arrows resize by one column or row; a live region announces each result, including a refusal.
- UX: The frame menu "Position and size…" dialog has X, Y, columns and height and gives the same result as the keyboard.
- UX: While loading the canvas shows skeleton frames with aria-busy="true"; an empty canvas shows a centred card that stays fixed when panning or zooming; an empty workspace shows a dashed "No sessions yet" tile; a load error shows a Banner with "Retry"; a failed layout save shows a toast with "Retry".
- UX: Status, error and selection are not conveyed by colour alone. Interactive elements have targets ≥ 24px and a visible focus ring.

## Architectural decisions

- Data model follows requirements.md §2: harness is mandatory on project and workspace and copied (not referenced live) into children at creation.
- Delete is not implemented here to keep soft delete and archive rules in one place (014).
- Tree, frame header and tile expose extension points for status, unread and cost so 011 and 015 do not rework the layout.
- The tree holds projects and workspaces only, with a session count per workspace; sessions are reached on the canvas (user decision 2026-12-01). Keyboard and screen-reader access to sessions is the canvas keyboard model (D26) and the tile menu (006 D4).
- Canvas model replaces the earlier tabs model (user decision, Q3–Q9 in the log): a workspace is a movable frame of session tiles, and one session terminal opens at a time over the whole viewport (006).
- Frame geometry is workspace data (stored with the workspace); pan and zoom are view state per project (persisted UI state from 001). Layout belongs to the project, the view is a preference.
- The canvas is built with DOM and CSS transforms, without a canvas library. A library is added only if the Implementer shows a need, and then as a new dependency in the prompt.
- No drag-to-reorder for tiles: creation order is stable and enough for v1.
- No overlap and 8 px snap (Q4), auto-growing frames without inner scroll (Q5): every tile and its status badge stays visible, and inner scrolling would fight canvas panning.
- Wheel pans and Cmd/Ctrl+wheel zooms (Q9), the convention of Figma and Miro with modifiers; zoom stays within 50–150% so tiles and 24 px targets stay usable.

## UX/UI decisions

- Layout. Two columns: left is the project tree, right is the viewport. Left column has fixed width (default 280px) and is resizable. Width is saved with the state from 001. Above the tree: heading "Projects" and a "New project" button (Button).
- Tree. role="tree" only where no native element exists. Project node expands to workspaces; a workspace node does not expand (no session level) and shows its session count (revised by D31): a bare number, muted text right after the name, no brackets; accessible text "<n> sessions", "1 session" for 1; hidden at 0. It counts the tiles in the frame (live and ended), archived (014) excluded. The count is flex-shrink 0 and the name truncates first (full in tooltip). Updated in place, no animation, no live region. Project node has no count. A change does not alter node height; width is reserved for 3 digits once the first session exists. At 280 px the name gets about 100 px (chevron, count, 64 px status, 56 px cost, menu), so the node "⋯" appears over the cost slot on hover/focus, with no fixed width of its own. Each node: chevron (project only), name (truncated, full in tooltip), right slot for status (011) and cost (015). Slot is empty and reserves width so layout does not change; when filled, status is text or a labelled icon, never colour only. Selected node has highlight and aria-selected. Directory path only in tooltip.
- Node actions. Menu "⋯" (on hover, focus, or right-click) with Edit, Rename, and for a project also "New workspace". No Delete until 014 adds it (see 014). Project header also has a "New workspace" button.
- Project and workspace forms (Dialog + Field). Project: Name (required), Default harness (select from 003 profiles, required, no default value), Default working directory (optional). Workspace: Name, Harness (pre-filled from project, changeable), Working directory (empty = inherits). Under the directory field: hint "Uses project directory: <path>". Harness select shows icon, name, and 003 status badge. An Unavailable profile is selectable with a warning. Save disabled until name and harness are set. Inline validation as in 003; field errors are linked to their fields with aria-describedby. While saving, submit is disabled or shows progress. Edit uses the same dialog. Rename is inline in the tree (F2 on a node starts it; Enter on a node selects it and does not start rename): Enter saves, Esc cancels.
- Directory selection. Read-only field with "Browse…" button opening native directory dialog. Manual typing disabled. Missing directory at save (deleted after choosing) shows inline error "Directory not found: <path>. Choose another folder." and blocks Save. Saved path that later disappears: node shows warning icon with text alternative; editing still works.
- Harness change. In edit mode, under the field: "Applies to new workspaces and sessions only. Existing ones keep their harness."
- Canvas geometry (D20). At 100% zoom a tile is 240×152 px, gap 16, frame padding 16, frame header 40. Frame width = 256 × columns + 16; frame height = 168 × rows + 56; all multiples of 8, so the 8 px snap and the column/row steps agree. A new frame is 3 columns (784 px) wide and 1 row (224 px) high at minimum.
- Frame header (D21). Order: grip icon, name (truncated, full in tooltip), harness Badge, status slot 64 px (changed by 011 D7 to flexible up to 176 px), cost slot 56 px, "+" button named "New session" (the New session entry point; its action is 006), "⋯" menu named "Workspace actions". Slots are reserved and empty until 011/015. The whole header except its buttons is the move handle (cursor "grab"); the menu holds Edit, Rename, "Position and size…" and the actions also in the tree node menu.
- Resize zones (D22). 8 px along each edge and 16 px at each corner, with matching resize cursors; the zones lie inside the frame border so they do not overlap the header move handle on the header's top edge beyond the 8 px zone.
- Collision feedback (D23). During a colliding drag or resize both frames show a dashed warning outline and the text "Overlaps <name>" (text, not colour only). A drop in collision returns the frame to its last valid position with a short animation; under prefers-reduced-motion it jumps without animation.
- Zoom toolbar (D24). Bottom-right of the viewport, outside the zoom transform, so it keeps its size: "−", percentage (activating it resets to 100%), "+", "Fit all". Targets 32 px. Fit all fits all frames, capped at 100% and floored at 50%. Buttons have text alternatives ("Zoom out", "Reset zoom to 100%", "Zoom in", "Fit all").
- Shortcuts (D25). Cmd/Ctrl+1 Fit all, Cmd/Ctrl+0 reset to 100%, Cmd/Ctrl+= and Cmd/Ctrl+− zoom by 10 points around the viewport centre, Cmd/Ctrl+Shift+W closes the open terminal (Esc is not used: terminals need it). While a terminal is open a "Back to canvas" button shows this shortcut; canvas zoom shortcuts are inactive then.
- Canvas keyboard model (D26). The canvas is one tab stop group: Tab / Shift+Tab move across frames in spatial order (row by row, left to right); inside a frame arrows move across tiles, Enter opens the tile (revised by D30). Frame: role="group", accessible name "<name>, <n> sessions, <top status>", the same text as the workspace tree node description (011). Tiles are native buttons; DOM order = grid order (row by row, left to right). Enter or Down arrow on a focused frame focuses its first tile; Esc on a tile returns focus to its frame. Inside a frame: Left/Right previous/next tile, Up/Down one row, Home/End first/last tile. Focusing a tile scrolls it into view, also at 50% zoom. On a focused frame: Alt+arrows move 8 px, Shift+Alt+arrows 64 px, Ctrl+Alt+Left/Right change width by one column, Ctrl+Alt+Up/Down change height by one row, all under the snap and no-overlap rules. Arrows on the focused canvas background pan; focusing a frame scrolls it into view. Every frame action is also in the workspace node menu; session actions are in the tile menu (006 D4); the "Position and size…" dialog (X, Y, columns, height) follows the dialog rules above.
- Live region (D27). One polite live region announces the result of a keyboard or dialog move or resize: "<name> moved to X <x>, Y <y>", "<name> resized to <n> columns, height <h>", and a refusal: "<name> cannot move there: overlaps <other>" / "<name> cannot be smaller than its content". Pointer collisions are announced the same way on drop.
- Canvas states (D28). Loading: skeleton frames and tiles with aria-busy="true" on the viewport. No projects or no workspaces: a centred card (message + action button) outside the transform, so it neither pans nor zooms. Workspace without sessions: a dashed placeholder tile "No sessions yet". Load error: a Banner in the viewport with "Retry". Layout save failure (geometry, pan or zoom): a toast "Layout was not saved" with "Retry"; the on-screen layout stays as the user left it.
- States. Loading: skeleton tree and canvas (D28). No projects: left column "No projects yet" + "New project"; viewport shows the same message with button. Project without workspaces: viewport "No workspaces in this project" + "New workspace". Workspace without sessions: placeholder tile "No sessions yet" (start button added in 005/006). No harness profiles (removed in 003): save disabled and Banner linking to Settings > Harnesses. Error: if loading projects fails, tree and viewport show an error message with a retry action; save error shows a Banner in the dialog (what happened + what to do). Success: short toast "Project saved" / "Workspace saved".
- Keyboard and focus. Tree (WAI-ARIA tree pattern): Up/Down move focus, Right/Left expand and collapse, Enter selects, F2 renames, Tab leaves tree. Dialogs trap focus, Esc cancels, Enter submits, focus returns to trigger on close; exception: the Cursor consent dialog after Save (010 D1) returns focus to the new or edited tree node. On validation error focus goes to first invalid field. Canvas keys: see D26.
- Persistence. On start, restore expansions, selected project and workspace, and column width. If saved item no longer exists, select first project silently.
- Accessibility. Status is never colour-only. Contrast 4.5:1, click targets ≥ 24px, icons and chevrons have text alternatives. Visible focus ring. Selection not colour-only (bold or marker). Use native button and a elements; tree role only where no native element exists. Colour comes from design tokens only, no hex literals.
- UI text. Short plain English; error = what happened + what to do. Strings centralized, no i18n library.
- Reuse. Button, Dialog, Badge, Banner, Field from 003, plus pattern "icon + name + badge" from profile list. New shared components: Tree (with slots), DirectoryField, added to renderer shared components. Feature components (not shared): Canvas, Frame, Tile. Tabs is not used (D29).
