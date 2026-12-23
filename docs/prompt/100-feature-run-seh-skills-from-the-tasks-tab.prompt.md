# Implementation prompt

## Goal

Status-dependent seh actions with modes in the Tasks tab, inserted into a session, with session names and a per-task session list. Follow the spec of the same basename. Needs 099.

## Order

1. Action rules (status, prompt, UX section, depends) and command text.
2. Split button and insertion into the open session.
3. New session from workspace and project views (workspaces of the same seh project, subdirectories included), insertion when ready.
4. Command and prompt-path recognition, session names (80 characters; commands replace automatic names, paths only default ones), task-session link and count.
5. Live check of naming in Claude Code and omp.

## New dependencies

None.

## Existing code to reuse

- `src/renderer/ui/Menu.tsx` — `danger`, `separatorBefore`; there is no split button yet
- `src/renderer/terminal/TerminalView.tsx` — paste (bracketed when the harness asked for it)
- `src/renderer/projects/ProjectsView.tsx` — `pasteTextIntoHarness`, session start
- `src/main/sessions/sessionName.ts`, `src/main/sessions/sessionService.ts`, `src/main/sessions/sessionStore.ts` (`setAutoName` updates only default names today) — auto naming
- `src/main/db/database.ts` — migrations
- `src/renderer/files/filesModel.ts` (`quotePathForShell`) — the form of an inserted path
- `src/renderer/ui/Button.tsx`, `src/renderer/ui/Menu.tsx` (`useMenu`, `header`) — build the split button from them
- `src/renderer/ui/Toasts.tsx` — sticky toast

## What not to change

- `.seh/`, seh skills and `harness.config.json`
- Naming rules for prompts that are neither seh commands nor prompt paths of known tasks
- Insert prompt and the rest of the 099 behaviour
