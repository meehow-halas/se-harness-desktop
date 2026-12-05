# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-11-30 | architect | spec | First spec and prompt. Part of the v1 split 001–015 derived from brainstorming/requirements.md §11. |
| 2026-11-30 | architect | user decision | Q1: v1 scope comes from brainstorming/requirements.md (§11 + §2–9) with decisions from brainstorming/open-risks.md, brainstorming/feasibility.md and brainstorming/poc-prompt.md; docs/prd.md is the frame. User: "tak, oraz z @brainstorming/poc-prompt.md" |
| 2026-11-30 | architect | user decision | Q2: v1 split into 001–015 approved. User: "Tak, zatwierdzam" |
| 2026-11-30 | architect | decisions | Harness copied into children at creation; delete deferred to 014; tree/viewport slots for 011 and 015. depends: 001, 003. relates: 005, 011, 014. |
| 2026-11-30 | designer | decision | D1: Viewport shows workspaces as tabs, not grid — workspace is a group of parallel sessions; 006 terminals need full width. |
| 2026-11-30 | designer | decision | D2: Left column fixed width (280px default), resizable and saved — needs predictable space for status and cost slots. |
| 2026-11-30 | designer | decision | D3: Status and cost slot is right-aligned, always reserved, empty until 011/015 — layout does not change when they arrive. |
| 2026-11-30 | designer | decision | D4: No Delete in node menu — deletion belongs to 014 (soft delete, archive). |
| 2026-11-30 | designer | decision | D5: Directory chosen only via native dialog (read-only field) — avoids typo'd paths; missing directory is an inline error. |
| 2026-11-30 | designer | decision | D6: Rename inline in tree (F2/Enter); full edit in dialog — quick rename without a dialog. |
| 2026-11-30 | designer | decision | D7: Harness select shows icon, name, status badge; Unavailable profile selectable with warning — 003 also allows it. |
| 2026-11-30 | designer | decision | D8: Harness-change note under field in edit mode — the rule that existing sessions keep their harness must be visible. |
| 2026-11-30 | designer | decision | D9: Saved but missing directory: warning on node, editing not blocked — user must be able to fix it. |
| 2026-11-30 | designer | decision | D10: Missing saved selection falls back silently to first project — not a user error. |
| 2026-11-30 | designer | decision | D11: Reuse Button, Dialog, Badge, Banner, Field from 003; new shared Tree (with slots), Tabs, DirectoryField — reused by 005/006/011/015. |
| 2026-11-30 | designer | decision | D12: No harness profile blocks Save and shows Banner to Settings > Harnesses — harness is mandatory. |
| 2026-11-30 | designer | decision | D13: Keyboard: WAI-ARIA tree pattern for tree, tablist pattern for tabs — standard, expected behaviour. |
| 2026-11-30 | designer | user decision | D14: User approval recorded verbatim: "tak, zatwierdzam" — interactive mode approval of the UX section. |
| 2026-11-30 | designer | decision | D15: Status slot has text or labelled icon, never colour only — rule seh-ux-a11y-touch-i18n. |
| 2026-11-30 | designer | decision | D16: Loading, empty and error states for tree and viewport are written out — rule seh-ux-a11y-states. |
| 2026-11-30 | designer | decision | D17: Field validation errors linked with aria-describedby; submit disabled or shows progress while saving — rule seh-ux-a11y-states. |
| 2026-11-30 | designer | decision | D18: Native button and a elements; tree and tablist roles only where no native element exists — rule seh-ux-a11y-a11y. |
| 2026-11-30 | designer | decision | D19: Colour via design tokens only, no hex literals in the spec — rule seh-ux-a11y-a11y. |
| 2026-11-30 | architect | user decision | Q3: Canvas revision — an opened session terminal fills the whole right viewport; the project tree stays visible; one opened session at a time (canvas gestures inactive while open). User: "Pełny viewport (rec.)" |
| 2026-11-30 | architect | user decision | Q4: Workspace frames on the canvas never overlap; position and size snap to an 8 px grid; a warning outline shows during a colliding drag; a drop in collision returns the frame to its last valid position; resize stops at the neighbour edge; keyboard move/resize follows the same rule. User: "Nie, snap 8 px (rec.)" |
| 2026-11-30 | architect | user decision | Q5: Workspace frame has no inner scroll; its height is never below what its tiles need and grows automatically when rows are added (new session or narrower frame); the user may make it taller but not shorter than its content; it does not shrink by itself when rows are removed; a frame in the way below is pushed down (with frames below it), keeping Q4 no-overlap; minimum frame is 1 column × (header + 1 tile row). User: "Ramka rośnie (rec.)" |
| 2026-11-30 | architect | user decision | Q6: The last screen thumbnail of each session (`capture-pane -e -p`, visible screen only, a few KB, one row per session, overwritten) is stored in the database on close view, on session end (exit, End session, delete) and on app exit; the 2 s refresh of visible tiles stays in memory and writes nothing; after restart live tiles show the stored image until the next refresh, exited/lost tiles show the last stored screen, a session with no stored image shows a placeholder with name and status. Full scrollback archive stays in 014; both share one ANSI renderer. User: "Tak (rec.)" |
| 2026-11-30 | architect | user decision | Q7: A tile of an ended session stays on the canvas in its grid place until the user deletes the session (014), then tiles reflow by creation order; it shows a text status with exit code or reason (killed, lost) and the last stored screen (Q6); click on exited/killed with the pane kept by remain-on-exit opens the dead pane (scroll, copy, history search; input does nothing); a lost session does not open and shows a message pointing to project details (014); its tile menu has no End session (Delete comes with 014); the 2 s refresh skips ended tiles. User: "Zostaje (rec.)" |
| 2026-11-30 | architect | user decision | Q8: The 004 tree is the full screen-reader alternative (no separate list view): selecting a workspace centres its frame, Enter on a session opens it, every tile/frame action is also in the tree node menu; no action exists only on the canvas except frame layout. Canvas keyboard (final keys by the Designer): Tab/Shift+Tab across frames in spatial order, arrows across tiles, Enter opens; Alt+arrows move 8 px, Shift+Alt+arrows 64 px (Q4 snap and no-overlap); Ctrl+Alt+Left/Right width by one column, Ctrl+Alt+Up/Down height by one row (Q5 minimum); arrows on the canvas background pan; focus scrolls the frame into view; a live region announces the result; frame menu "Position and size…" dialog with X, Y, columns, height. Closing the opened terminal uses an app shortcut that is not Esc (Designer chooses). User: "Drzewo + klawisze (rec.)" |
| 2026-11-30 | architect | user decision | Q9: Canvas wheel convention: wheel without modifier pans vertically (two-finger trackpad scroll pans in both axes); Shift+wheel pans horizontally; Cmd/Ctrl+wheel and pinch zoom around the cursor (as in Figma and Miro with Ctrl/Cmd+wheel). Zoom range 50–150% (tile size defined at 100%); Cmd/Ctrl+= and Cmd/Ctrl+- step 10 points around the viewport centre; Cmd/Ctrl+0 resets to 100%; "Fit all" (button + shortcut chosen by the Designer) fits all frames within the range; a zoom indicator in a canvas corner also resets to 100%; zoom and pan are saved per project and restored after restart; while a terminal is open, wheel and canvas zoom shortcuts are inactive and the wheel scrolls tmux history (copy-mode, 006). User answer relayed by the launching skill, not verbatim: wheel pans; modifiers change the behaviour; rest of the recommendation accepted unchanged. |
| 2026-11-30 | architect | user approval | Canvas revision of 004 and 006 approved as a whole (consolidated proposal after Q3–Q9). Inputs, verbatim: "ok, canvas"; drag interactions: "przeciąganie całego płótna aby przesuwać na widok poszczególne workspace"; "przeciąganie workspace na płótnie aby je pozycjonować względem siebie"; "drag granic/border workspace aby kafle sesji wewnątrz zmieniały układ grid (np standardowo są 3 w wierszu, kolejne się zawijają w kolejne wiersze. po zwiększeniu szerokości workspace kafle wskakują w wiersze wyżej zmniejszając liczbę wierszy". Approval: "Zatwierdź skonsolidowaną propozycję 004 i 006" |
| 2026-11-30 | architect | spec | Spec overwritten and read back from docs/features/004-projects-and-workspaces.feature.md (status todo). Changes and reasons: Abstract → canvas model (user changed the viewport design); Requirements: viewport tabs → pannable, zoomable canvas with workspace frames and tile grid (user request); added always-one-selected-project (user request; empty state when no project exists), gestures (user drag interactions, Q3), tile grid reflow rule (user request), no overlap + 8 px snap (Q4), auto-growing frames without inner scroll (Q5), new-frame placement (needed so frames never overlap), wheel/zoom (Q9), geometry and per-project pan/zoom persistence (restore on restart), tree–canvas sync and keyboard/screen-reader model (Q8), tile status slot (011); Acceptance criteria: selection and persistence criteria extended, 8 canvas criteria added, UX criterion "as tabs … activates its tab" removed (superseded); Architectural decisions: canvas model, geometry vs view state, no canvas library, no tile reorder, Q4/Q5/Q9 rationale added, slot decision extended to frame header and tile; UX/UI decisions: "Viewport" tabs item, "Workspace tabs: role=tablist" and Tabs in Reuse removed, tablist dropped from the Accessibility roles line; frontmatter relates + 006, 015. Original text verbatim in the block at the end of this log. |
| 2026-11-30 | architect | superseded | D1 (tabs, not grid) superseded in full; D11 superseded in its Tabs part; D13 superseded in its tablist part. Reason: the user replaced the tabs model with a canvas of movable workspace frames (Q3–Q9). Other D rows unchanged. The Designer must be run again on this spec explicitly (it already has a UX/UI section) for canvas UX: tile size, frame look, close-terminal shortcut, Fit all shortcut, final canvas keys. |
| 2026-11-30 | architect | prompt | Prompt overwritten: geometry columns in the migration, canvas and keyboard steps, canvas tests, no canvas library by default, tile content left to 006. Original prompt verbatim in the block at the end of this log. |
| 2026-11-30 | architect | decisions | Canvas with workspace frames (no overlap, 8 px snap, auto-grow), geometry with the workspace, pan/zoom per project, tree as screen-reader alternative. depends unchanged: 001, 003. relates: 005, 006, 011, 014, 015. Follow-up revisions outside this task: 011 (tile badge, frame aggregation), 014 (deleted sessions leave the canvas, shared ANSI renderer), 015 (cost on the frame header), 005 (new-session -x/-y from the last viewport size). |
| 2026-11-30 | designer | user decision | Approval of the canvas UX proposal (D20–D29) recorded verbatim: "Tak, zatwierdzam" |
| 2026-11-30 | designer | decision | D20: Tile 240×152 px at 100%, gap 16, frame padding 16, header 40; frame width = 256 × columns + 16, height = 168 × rows + 56, multiples of 8 — sizes agree with the 8 px snap and column/row steps. |
| 2026-11-30 | designer | decision | D21: Frame header order grip, name, harness Badge, status slot 64 px, cost slot 56 px, "⋯" menu "Workspace actions"; whole header except buttons is the move handle — fixed slots keep layout stable for 011/015, large handle is easy to hit. |
| 2026-11-30 | designer | decision | D22: Resize zones 8 px on edges, 16 px at corners — corners are easier to hit and do not clash with the header handle. |
| 2026-11-30 | designer | decision | D23: Collision = dashed warning outline on both frames + text "Overlaps <name>" + animated return (none under prefers-reduced-motion) — not colour only, respects motion preference. |
| 2026-11-30 | designer | decision | D24: Zoom toolbar bottom-right outside the transform: "−", percentage (resets to 100%), "+", "Fit all"; 32 px targets; Fit all capped at 100%, floored at 50% — constant size, within the Q9 zoom range. |
| 2026-11-30 | designer | decision | D25: Shortcuts Cmd/Ctrl+1 Fit all, Cmd/Ctrl+0 reset, Cmd/Ctrl+=/− zoom, Cmd/Ctrl+Shift+W close terminal (Esc not used); "Back to canvas" button shows the shortcut — terminals need Esc; shortcut is discoverable. |
| 2026-11-30 | designer | decision | D26: Canvas keyboard model as in Q8: Tab across frames in spatial order, arrows across tiles, Alt/Shift+Alt+arrows move, Ctrl+Alt+arrows resize, arrows on background pan, "Position and size…" dialog — keyboard parity with the pointer. |
| 2026-11-30 | designer | decision | D27: Polite live region announces move, resize and refusal results with the frame name and values — screen-reader users get the outcome of an action they cannot see. |
| 2026-11-30 | designer | decision | D28: Canvas states: skeletons with aria-busy, empty canvas card outside the transform, dashed placeholder tile for empty workspace, load-error Banner with Retry, layout-save failure toast with Retry — rule seh-ux-a11y-states; the card must not pan or zoom away. |
| 2026-11-30 | designer | decision | D29: Tree and DirectoryField are shared components; Canvas, Frame, Tile are feature components; Tabs not used — only Tree and DirectoryField are reused by other features. |

## Original text before the canvas revision (2026-11-30)

### Spec

````markdown
---
id: 004-projects-and-workspaces
title: Projects and workspaces
status: todo
type: feature
depends: [001-app-foundation, 003-harness-profiles]
relates: [005-tmux-session-backend, 011-status-display-aggregation-and-unread, 014-session-archive]
tracker:
ui: true
---

# Projects and workspaces

## Abstract

Users organize agent work into projects, and each project into workspaces that group parallel sessions. This feature adds both entities with their mandatory default harness and its inheritance, the project tree in the left column, and the viewport on the right that shows the workspaces of the selected project. Sessions themselves arrive in 005 and 006.

## Requirements

- Project: name, mandatory default harness profile, optional default working directory. Contains workspaces.
- Workspace: name, mandatory harness (pre-filled from the project, user may change it), optional working directory (defaults to the project's). Contains sessions.
- Changing a project's or workspace's harness does not change existing sessions; it applies to new ones only.
- Create, rename and edit projects and workspaces. Deleting workspaces and projects is owned by 014 (soft delete, archive).
- Left column: tree of projects with expandable workspaces and, once 005/006 exist, sessions. Nodes have slots for status (011) and cost (015).
- Right part (viewport): the workspaces of the selected project, each with its name; the selected workspace shows its sessions' terminals (layout of tabs vs grid is a UX decision).
- Working directories are chosen with a directory picker and must exist.
- Tree expansion state and last selected project/workspace persist across restarts.

## Acceptance criteria

- A project cannot be saved without a harness; a workspace form pre-fills the project's harness and accepts a different one.
- A workspace without its own directory uses the project directory.
- Changing a project harness leaves the harness of existing workspaces and sessions unchanged and pre-fills new workspaces with the new value.
- Projects and workspaces persist across restarts, as do expansion and selection.
- Selecting a project in the tree shows its workspaces in the viewport.
- UX: Left column shows the tree (role="tree") with projects, expandable workspaces, and an empty status/cost slot on each node. Adding a value to the slot does not change node width or height.
- UX: Project dialog has Name, Default harness (select from 003 profiles) and Default working directory. Save is disabled until name and harness are set. Harness has no default value.
- UX: New workspace dialog pre-selects the project's harness and lets the user change it. Under the empty directory field the text "Uses project directory: <path>" appears.
- UX: Directory is chosen via "Browse…". The field does not accept manual input. A missing directory shows an inline error with the path and blocks Save.
- UX: When editing a project or workspace harness, the text "Applies to new workspaces and sessions only. Existing ones keep their harness." is visible.
- UX: Selecting a project in the tree shows its workspaces in the viewport as tabs with name and harness badge. Selecting a workspace in the tree activates its tab.
- UX: Empty states show a message and an action button: no projects ("No projects yet" + "New project"), no workspaces ("No workspaces in this project" + "New workspace"), no sessions ("No sessions yet").
- UX: Node menu contains Edit, Rename and (for projects) New workspace, and does not contain Delete.
- UX: Tree is keyboard operable: Up/Down move focus, Right/Left expand and collapse, Enter selects, F2 renames, Esc cancels rename.
- UX: Dialogs trap focus, Esc cancels, Enter submits, and focus returns to the trigger on close. On validation error focus moves to the first invalid field.
- UX: After app restart the tree has the same expansions and selection, and the left column has the same width. If the saved item is gone, the first project is selected.
- UX: A saved directory that no longer exists marks the node with a warning icon with text alternative and does not block editing.
- UX: When no harness profile exists, Save in the dialog is disabled and a Banner points to Settings > Harnesses.
- UX: Status, error and selection are not conveyed by colour alone. Interactive elements have targets ≥ 24px and a visible focus ring.

## Architectural decisions

- Data model follows requirements.md §2: harness is mandatory on project and workspace and copied (not referenced live) into children at creation.
- Delete is not implemented here to keep soft delete and archive rules in one place (014).
- Tree and viewport expose extension points for status, unread and cost so 011 and 015 do not rework the layout.

## UX/UI decisions

- Layout. Two columns: left is the project tree, right is the viewport. Left column has fixed width (default 280px) and is resizable. Width is saved with the state from 001. Above the tree: heading "Projects" and a "New project" button (Button).
- Tree. role="tree" only where no native element exists. Project node expands to workspaces, workspace to sessions once 005/006 exist. Each node: chevron, name (truncated, full in tooltip), right slot for status (011) and cost (015). Slot is empty and reserves width so layout does not change; when filled, status is text or a labelled icon, never colour only. Selected node has highlight and aria-selected. Directory path only in tooltip.
- Node actions. Menu "⋯" (on hover, focus, or right-click) with Edit, Rename, and for a project also "New workspace". No Delete (scope of 014). Project header also has a "New workspace" button.
- Viewport. After selecting a project it shows its workspaces as a tab bar (name + harness badge + "+" button). Active tab shows that workspace's session terminals. Tabs, not grid: a workspace is a group of parallel sessions and 006 terminals need full width. Terminal layout inside a workspace belongs to 006. Selecting a workspace in the tree activates its tab and vice versa.
- Project and workspace forms (Dialog + Field). Project: Name (required), Default harness (select from 003 profiles, required, no default value), Default working directory (optional). Workspace: Name, Harness (pre-filled from project, changeable), Working directory (empty = inherits). Under the directory field: hint "Uses project directory: <path>". Harness select shows icon, name, and 003 status badge. An Unavailable profile is selectable with a warning. Save disabled until name and harness are set. Inline validation as in 003; field errors are linked to their fields with aria-describedby. While saving, submit is disabled or shows progress. Edit uses the same dialog. Rename is inline in the tree (F2 or Enter on node): Enter saves, Esc cancels.
- Directory selection. Read-only field with "Browse…" button opening native directory dialog. Manual typing disabled. Missing directory at save (deleted after choosing) shows inline error "Directory not found: <path>. Choose another folder." and blocks Save. Saved path that later disappears: node shows warning icon with text alternative; editing still works.
- Harness change. In edit mode, under the field: "Applies to new workspaces and sessions only. Existing ones keep their harness."
- States. Loading: skeleton tree and viewport. No projects: left column "No projects yet" + "New project"; viewport shows same message with button. Project without workspaces: viewport "No workspaces in this project" + "New workspace". Workspace without sessions: placeholder "No sessions yet" (start button added in 005/006). No harness profiles (removed in 003): save disabled and Banner linking to Settings > Harnesses. Error: if loading projects fails, tree and viewport show an error message with a retry action; save error shows a Banner in the dialog (what happened + what to do). Success: short toast "Project saved" / "Workspace saved".
- Keyboard and focus. Tree (WAI-ARIA tree pattern): Up/Down move focus, Right/Left expand and collapse, Enter selects, F2 renames, Tab leaves tree. Dialogs trap focus, Esc cancels, Enter submits, focus returns to trigger on close. On validation error focus goes to first invalid field. Workspace tabs: role="tablist" with arrow keys.
- Persistence. On start, restore expansions, selected project and workspace, and column width. If saved item no longer exists, select first project silently.
- Accessibility. Status is never colour-only. Contrast 4.5:1, click targets ≥ 24px, icons and chevrons have text alternatives. Visible focus ring. Selection not colour-only (bold or marker). Use native button and a elements; tree and tablist roles only where no native element exists. Colour comes from design tokens only, no hex literals.
- UI text. Short plain English; error = what happened + what to do. Strings centralized, no i18n library.
- Reuse. Button, Dialog, Badge, Banner, Field from 003, plus pattern "icon + name + badge" from profile list. New shared components: Tree (with slots), Tabs, DirectoryField, added to renderer shared components.
````

### Prompt

````markdown
# Implementation prompt

## Goal

Projects and workspaces with mandatory, inherited harness; the left-column tree and the right viewport. Spec: `docs/features/004-projects-and-workspaces.feature.md`.

## Order

1. Migration for projects and workspaces (include `deleted_at` columns now so 014 needs no table rebuild).
2. Main-process services and IPC for create, edit, list; inheritance rules.
3. Tree and viewport UI with slots for status and cost; persisted selection and expansion.
4. Tests for inheritance and harness-change rules.

## New dependencies

None expected.

## Existing code to reuse

- DB, migrations and IPC bridge from 001; profiles from 003.

## What not to change

- `brainstorming/**`, `docs/prd.md`, `harness.config.json`, `.seh/**`.
- Existing migrations from 001 and 003.
````

| date | agent | action | note |
|------|-------|--------|------|
| 2026-11-30 | designer | decision | D21 superseded only in its status-slot item by 011 D7: the frame header status slot is flexible up to 176 px (was fixed 64 px); name truncates first; cost slot stays 56 px; rest of D21 unchanged |
| 2026-11-30 | designer | note | C1 (from 014): UX criterion "no Delete" becomes "no Delete until 014"; 014 adds "Delete session…", "Delete workspace…" and "Delete project…" menu items (014 D21). |
| 2026-11-30 | architect | user decision | Q10: Decision 3 (004 vs 010 K1): the Cursor consent dialog after Save (010 D1) returns focus to the new or edited tree node, not to the trigger. User: "Tak, zatwierdzam decyzje 1–4" |
| 2026-11-30 | architect | spec | Decision 3 applied, read back (status todo). UX criterion: "and focus returns to the trigger on close." → "and focus returns to the trigger on close, except the Cursor consent dialog that opens after Save (010 D1), which returns focus to the new or edited tree node." Keyboard and focus decision: "focus returns to trigger on close." → "focus returns to trigger on close; exception: the Cursor consent dialog after Save (010 D1) returns focus to the new or edited tree node." Reason: resolves the 004/010 conflict (010 designer row "Conflicts, not decided" item 1). |
| 2026-11-30 | architect | user decision | Q11: Decision 4: canvas live-region texts (D27) and the "Workspace actions" menu contents (D21) accepted as written by the Designer; no spec text changed. User: "Tak, zatwierdzam decyzje 1–4" |
| 2026-11-30 | architect | prompt | Consistency review against the spec: reuse list omitted the approved components; added Button, Dialog, Badge, Banner, Field and the icon+name+badge pattern (003), new shared Tree and DirectoryField, feature components Canvas, Frame, Tile, frame header 64 px status and 56 px cost slots (D21). User: "1. rekomendacja; 2. zleć przegląd; 3. ustal" |
| 2026-11-30 | architect | spec | C1 applied, read back (status todo). UX criterion: "and does not contain Delete." → "and does not contain Delete until 014 adds it (see 014)." UX/UI node actions: "No Delete (scope of 014)." → "No Delete until 014 adds it (see 014)." Reason: 014 adds Delete items (014 D21). User: "Zleć poprawkę w 004 i 007" |
| 2026-11-30 | architect | user decision | Q12: review findings C3, C4 and D6 (004 item) applied as recommended. User approval: "zatwierdzam rekomendacje" |
| 2026-11-30 | architect | spec | C3 applied, read back (status todo). UX/UI forms: "Rename is inline in the tree (F2 or Enter on node)" → "Rename is inline in the tree (F2 on a node starts it; Enter on a node selects it and does not start rename)". Reason: Enter both selected and renamed; the keyboard criterion already says Enter selects, F2 renames. User approval: "zatwierdzam rekomendacje" |
| 2026-11-30 | architect | spec | C4 applied, read back (status todo). Frame header UX criterion and D21: a "+" button named "New session" inserted after the cost slot and before the "Workspace actions" menu (action owned by 006). Prompt reuse line updated the same way. Reason: 006 puts "+" New session in the frame header, 004 did not list it. User approval: "zatwierdzam rekomendacje" |
| 2026-11-30 | architect | spec | D6 applied, read back (status todo). Added acceptance criterion: a new workspace's frame is placed at the first free position in the visible area, overlapping no frame, and the canvas pans to it. Reason: requirement without an acceptance criterion. User approval: "zatwierdzam rekomendacje" |
| 2026-11-30 | architect | spec | Cosmetic fix applied, read back (status todo). Frame header AC and D21: added the note that 011 D7 changed the status slot to flexible up to 176 px (cost slot stays 56 px); the log already had the supersede row (designer, D21 superseded by 011 D7). User approval (launch): "Also approved: the blocking and cosmetic fixes listed below" |
| 2026-12-01 | architect | spec | No session nodes in the sidebar tree (user decision 2026-12-01, replaces backlog project-workspace-tree-sidebar). Tree holds projects and workspaces only; workspace node does not expand and shows its session count (archived excluded, absent at 0); screen-reader access to sessions via canvas D26 and tile menu 006 D4; new UX criterion and architectural decision. Status todo. User approval: "w sidebar na pewno nie chcę listy sesji, najwyżej numer ilości sesji koło workspace" |
| 2026-12-01 | designer | decision | D30 (revises D26): canvas keyboard model: frame is role="group" named "<name>, <n> sessions, <top status>" (same text as the node description, 011); tiles are native buttons in grid order; Enter/Down on a frame focuses its first tile, Esc returns to the frame; Left/Right, Up/Down by row, Home/End inside a frame; focused tile scrolls into view, also at 50% zoom — keyboard and screen-reader access to sessions now that the tree has none. Criteria added (3 UX). |
| 2026-12-01 | designer | decision | D31 (revises the tree session-count decision): count is a bare muted number after the name, "<n> sessions" / "1 session", hidden at 0, live and ended tiles, archived excluded, flex-shrink 0, no animation or live region, no project count, no height change, width reserved for 3 digits; node "⋯" appears over the cost slot on hover/focus because the name gets only about 100 px at 280 px. UX criterion on the tree node replaced. |
| 2026-12-01 | designer | user decision | Approval of D30 and D31 (with 011 D16–D18). User: "Tak, zatwierdzam" |
| 2026-12-01 | architect | spec | Consistency review applied, read back (status todo). Session action list in the keyboard AC gains "Rename…" (006 D21). User approval: "Tak, popraw" |
| 2026-12-01 | implementer | start | target: v1-features-001-016; status in progress; worktree 004-projects-and-workspaces |
| 2026-12-01 | implementer | phase | phase 1 data model: migration 3 (projects, workspaces with geometry and deleted_at), shared canvasLayout rules, ProjectStore (implements ProfileReferences). Consultant pass 1: continue; should-fix applied |
| 2026-12-01 | implementer | phase | phase 2 IPC, preload bridge, native directory picker. Consultant pass 1: rework (C2.1 create without layout and finite checks); fixed; pass 2: continue |
| 2026-12-01 | implementer | phase | phase 3 renderer: tree, canvas (pan, wheel, zoom, frame move and resize, keyboard move and resize), dialogs, Settings route. Consultant pass 1: rework; fixed. Pass 2: rework (C3.1 restored workspace selection, C3.4 aria-describedby); both fixed after pass 2 |
| 2026-12-01 | implementer | debt | C3.1 and C3.4 fixed after pass 2; no third pass run (the pass limit is two). Not re-reviewed. Needs a third pass or a manual check |
| 2026-12-01 | implementer | files | created: src/shared/canvasLayout.ts, src/main/projects/projectStore.ts, src/main/projects/ipc.ts, src/main/projects/directoryPicker.ts, src/renderer/projects/{ProjectsView,Canvas,dialogs,canvasView,strings}.ts(x), tests/main/{projectStore,canvasLayout,projectIpc}.test.ts, tests/renderer/canvasView.test.ts; changed: src/main/db/migrations.ts (v3), src/main/main.ts, src/main/harness/profiles.ts (none), src/shared/api.ts, src/preload/preload.ts, src/renderer/App.tsx, src/renderer/styles/app.css, src/renderer/styles/tokens.css (none) |
| 2026-12-01 | implementer | status | implemented. Known gaps: Rename is the Edit dialog (no inline rename, no F2); tree lists workspaces of the selected project only; tile grid and session count wait for 005/006; no auto-grow push-down until sessions exist; no Enter/Down focus into tiles; splitter has no keyboard resize; per-project list has no own loading state; not run in Electron (renderer untested beyond pure maths) |
| 2026-12-01 | implementer | debt | phase 3 pass 3 (user-granted extra pass): continue, no must-fix open. C3.1-C3.14 and C3.16-C3.18 fixed. Open and accepted: C3.15 duplicate viewportSize, C3.19 hard-coded strings outside strings.ts, C3.20 frame label fixed at 0 sessions, C3.21 focus-effect deps. Cosmetic C3.22-C3.26 applied after pass 3 without another pass |
| 2026-12-01 | implementer | fix | fix round after Reviewer rejection (6 ❌): missing-directory warning on tree nodes (directoryMissing in DTOs); toasts for save success and 'Layout was not saved' with Retry; header buttons no longer start a move; position X, Y, height snap to 8 px; empty status and cost slots on tree nodes; frame 'Workspace actions' menu (Edit, Rename, Position and size…) and eight resize zones (resizeFrom in canvasLayout). Rename opens the edit dialog (name is first field); inline rename still not built. Tests: 109 pass. Not re-reviewed |
