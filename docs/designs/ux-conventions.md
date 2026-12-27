---
status: ready
updated: 2026-12-27
---

# UX conventions

## Components and tokens

- Controls come from `src/renderer/ui/`; views use no raw `button`, `input`, `select` or `textarea` — `src/renderer/ui/Button.tsx:42`, `src/renderer/ui/Forms.tsx:27`
- An icon-only button has `aria-label`, and `title` for its tooltip; a tooltip with a shortcut reads "<label> (<chord>)" — `src/renderer/ui/Button.tsx:31`, `src/renderer/ui/shortcutHint.ts:4`
- A view or dialog has at most one primary button; a destructive confirm button uses the destructive look — `src/renderer/tasks/TaskActions.tsx:76`, `src/renderer/sessions/SessionDialogs.tsx:118`
- A destructive row action next to icon-only actions is also an icon-only button in the destructive (red) variant, with an accessible name, a tooltip, and a confirmation dialog, not a text button (user decision on 028) — `src/renderer/projects/ProjectDetailsView.tsx:555`
- A destructive menu item is `danger`, last, after a separator — `src/renderer/settings/HarnessesView.tsx:194`
- Colours, type, spacing, radius, control height and motion come from tokens; motion is 0 under reduced motion — `src/renderer/styles/tokens.css:318`, `src/renderer/styles/tokens.css:379`
- One menu for every object: "..." button, right-click, ContextMenu key and Shift+F10; Esc returns focus to the opener — `src/renderer/ui/Menu.tsx:6`, `src/renderer/tasks/TasksPanel.tsx:609`
- A context-menu action may have a single letter key, shown as a keycap (097) — `src/renderer/ui/Menu.tsx:25`
- A main action with variants is a split button (main part and chevron); no choice is remembered — `src/renderer/ui/SplitButton.tsx:6`
- A control that is unavailable for a reason the user can act on is soft-disabled (stays focusable) and the reason is tied to it with `aria-describedby` — `src/renderer/ui/Button.tsx:25`, `src/renderer/tasks/TaskActions.tsx:77`

## Layout and navigation

- Side pane views with documents are a two-part split: document, then search and list — `src/renderer/tasks/TasksPanel.tsx:971`
- A pane toolbar is a search field with a compact icon Refresh button beside it — `src/renderer/tasks/TasksPanel.tsx:778`
- Lists with groups are a `tree` with one tab stop: arrows, Home, End, Left and Right — `src/renderer/tasks/TasksPanel.tsx:571`
- A truncated name keeps its full text in a tooltip — `src/renderer/tasks/TasksPanel.tsx:941`
- Dialog actions: Cancel apart on the left, the action on the right — `src/renderer/styles/base.css:752`
- A change the app makes never leaves focus on the document body: it moves to a named remaining control — `src/renderer/tasks/TasksPanel.tsx:222`
- A view switch announces its result in a polite status and does not move focus — `src/renderer/worktrees/WorktreeSelect.tsx:95`
- Messages about a list stand between its toolbar and the list, in this order: quiet muted lines, consent banner, failure banners; several problems of one project share one error banner with one Retry; the list keeps at least 4 rows: a long text scrolls in its own region first, then the column scrolls; nothing is cut or hidden — `src/renderer/tasks/TasksPanel.tsx:818`
- Lines under an action row, in this order: why the actions differ, why they are disabled (with the control that helps), warnings, what was not checked, then content; one paragraph per kind, at most 3 names then "and <n> more"; these lines never scroll or shrink — `src/renderer/tasks/TaskActions.tsx:115`

## States and feedback

- Loading is `SkeletonRows` with a name and an announced status, or one "Loading …" status line — `src/renderer/ui/Skeleton.tsx:3`, `src/renderer/tasks/TasksPanel.tsx:92`
- An empty view in a page is `EmptyState` (icon, one sentence, at most one action) — `src/renderer/ui/EmptyState.tsx:4`
- A failed read is shown in place with the reason and Retry, not as a toast — `src/renderer/projects/loadStates.tsx:17`
- The result of an action is a toast: information times out, one with Retry or marked sticky stays — `src/renderer/ui/Toasts.tsx:51`
- A reversible removal has no confirmation: it offers Undo, or a direct Restore exists — `src/renderer/tasks/TasksPanel.tsx:366`, `src/renderer/projects/ArchivedProjectsView.tsx:15`
- A permanent delete or a stop of a running process asks in a dialog that says what is lost; Cancel has the initial focus — `src/renderer/sessions/SessionDialogs.tsx:88`, `src/renderer/projects/strings.ts:40`
- While a dialog request runs, Esc, outside click and close do nothing; the button reads "<Verb>ing…", after a failure "Try again" — `src/renderer/ui/Dialog.tsx:51`, `src/renderer/sessions/SessionDialogs.tsx:244`

## Forms and validation

- A field has a visible label above and its error below, linked by React Aria; select rows in pane headers hide the label and draw their own — `src/renderer/ui/Forms.tsx:44`, `src/renderer/worktrees/WorktreeSelect.tsx:100`
- Submit is disabled while the form is invalid or saving — `src/renderer/projects/dialogs.tsx:122`
- A request error inside a dialog is an error banner with `role="alert"` above the actions — `src/renderer/projects/dialogs.tsx:154`
- The first field of a form dialog has `autoFocus` — `src/renderer/projects/dialogs.tsx:146`
- A setting saves on change; on failure it reverts and says so — `src/renderer/settings/GeneralView.tsx:100`
- Keyboard hints of an inline editor are one line with " · " separators — `src/renderer/projects/strings.ts:203`

## UI copy and i18n

- UI text is English, short and plain; there is no i18n library; new text goes into `STRINGS` (much older text is still inline) — `src/renderer/projects/strings.ts:2`
- Text of shared controls lives in `UI_STRINGS` — `src/renderer/ui/strings.ts:2`
- A failure message says what failed, then the reason: "Can't …"/"Could not …" plus `reasonOf` — `src/renderer/projects/strings.ts:72`, `src/renderer/projects/reasonOf.ts:3`
- A label ends with "…" when the action opens a dialog that asks for more — `src/renderer/projects/strings.ts:36`
- Counts use singular and plural forms — `src/renderer/projects/reasonOf.ts:9`

## Deviations from ux-a11y

Only with the user's approval. Quote the pack rule exactly; the Consultant skips a rule listed here only when `status: ready`.
