# Implementation prompt

## Goal

Tracker content in the Tasks tab, read through the project's seh scripts after consent. Follow the spec of the same basename. Needs 099 and 100.

## Order

1. Consent (with withdrawal) and script runner: no shell, at most 4 at once, 30 s limit that lets the script clean up (`lib-jira.sh`, `lib-ado.sh` set no curl limit), output parsing that survives marker text inside content, errors.
2. Statuses and documents for bound tasks, status mapping.
3. "Show Jira item" and "Open by key".
4. Actions, depends and its note, session names, prompt instruction line (script path relative to the session's directory), read after a finished turn, failure states.

## New dependencies

None.

## Existing code to reuse

- `.seh/scripts/jira-json.js` (`format-get`, `assemble`) — output format and which store each part comes from; read only, do not edit
- `src/main/db/keyValueStore.ts` — settings store
- `src/renderer/files/FilePreviewer.tsx` — preview of local files only
- `src/renderer/files/markdownPreview.ts` (`renderMarkdown`) — tracker documents
- `src/main/sessions/sessionName.ts` — names
- `src/renderer/ui/` (`Banner`, `Button`, `Menu`, `Tabs`, `SkeletonRows`, `Toasts`) — consent and failure banners, withdraw menu, loading, undo toast

## What not to change

- `.seh/`, seh skills, `harness.config.json`; never read or print a credentials file
- Behaviour of 099 and 100 for projects without a tracker, apart from the unreadable-`depends` note
