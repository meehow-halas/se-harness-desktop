# Feature log

| date | agent | action | note |
|------|-------|--------|------|
| 2026-12-05 | architect | spec | First spec and prompt (status todo, ui: true). Split from one UX feedback batch: this task covers archive and restore; 020-canvas-and-sidebar-ux-fixes covers the rest. Spec and prompt read back after write. |
| 2026-12-05 | architect | user decision | Q1: split the feedback batch into 2 tasks (019 archive/restore, 020 canvas/sidebar UX). User approval: "tak, akceptuję wszystkie propozycje". |
| 2026-12-05 | architect | user decision | Q2: project archive is a new action next to "Delete project…", which stays a permanent delete. User approval: "tak, akceptuję wszystkie propozycje". |
| 2026-12-05 | architect | user decision | Q3: restore brings back only rows archived together (equal `deleted_at`); no schema migration. User approval: "tak, akceptuję wszystkie propozycje". |
| 2026-12-05 | architect | user decision | Q4: restored sessions come back as ended with their stored output; no process is started. User approval: "tak, akceptuję wszystkie propozycje". |
| 2026-12-05 | architect | user decision | Q5: single-session restore is out of scope; "cannot be restored" text stays for sessions, is removed for workspaces; supersedes 014 "No Restore or Undo" for workspaces and projects. User approval: "tak, akceptuję wszystkie propozycje". |
| 2026-12-05 | architect | decisions | Architecture: soft delete stays on `deleted_at` (014); restore in one transaction; restored frame keeps its rectangle when free, else first free position; hard delete must find archived projects (`getProject` filters `deleted_at IS NULL`). No new dependencies. depends: [] (014/015 done); relates: 014, 004, 015. |
| 2026-12-05 | designer | user decision | Q6: UX/UI decisions D1–D11 and UX: criteria approved. User approval: "Tak, zatwierdź". |
| 2026-12-05 | designer | decision | D1: "Archive project…" is a non-destructive action next to "Delete project…" in the project node menu and project details top bar; "Delete project…" stays destructive and permanent — Q2: two separate actions; the safe one must not look like the irreversible one |
| 2026-12-05 | designer | decision | D2: Archive project dialog copies the 014 workspace dialog (running sessions list, Cancel initial focus, busy and failure states) and says the project can be restored — same pattern for users; supersedes "cannot be restored" for projects |
| 2026-12-05 | designer | decision | D3: Archived projects list is a sidebar entry opening a right-viewport page with name, archive date, workspace and session counts, "Restore" and "Delete permanently…" per row — requirement; keeps the tree free of archived items |
| 2026-12-05 | designer | decision | D4: Archived projects page has loading skeleton, empty text and error Banner with Retry, and updates live — requirement: loading, empty, error states |
| 2026-12-05 | designer | decision | D5: "Restore" on archived-workspace group headings in project details Archive list, no confirmation — non-destructive and reversible by archiving again; confirmation would add friction |
| 2026-12-05 | designer | decision | D6: Restore project has no confirmation; toast reports restored workspace and session counts with a follow-up action — same reason as D5; counts make the result visible |
| 2026-12-05 | designer | decision | D7: Not-archived-any-more is a status toast and a list refresh; failure is an alert Banner with reason, "Nothing was changed." and Try again — requirement: idempotent, failed restore changes nothing and shows the reason |
| 2026-12-05 | designer | decision | D8: Restored sessions are shown as ended with status text and stored output; no start control is added — Q4: restore never starts a process |
| 2026-12-05 | designer | decision | D9: 014 workspace dialog text drops "cannot be restored"; session dialog keeps it; 014 "No Restore or Undo" UX decision is superseded for workspaces and projects — Q5 |
| 2026-12-05 | designer | decision | D10: Focus after archive follows the 014 tree rule; after restore focus goes to the restored tree node when visible, else to the page h1; toasts are mirrored in a polite live region — keyboard and screen reader users must not lose position |
| 2026-12-05 | designer | decision | D11: Reuse Modal, Banner, Badge, toast, Tree, ProjectDetailsView top bar and skeletons; new components ArchiveProjectDialog and ArchivedProjectsView; strings in strings.ts; WCAG 2.2 AA baseline (native buttons, 24 px targets, names with item name) — consistency with 014; no new dependencies |
