---
id: 101-feature-tracker-only-task-content-in-the-tasks-tab
title: Tracker-only task content in the Tasks tab
status: todo
type: feature
depends: [099-feature-tasks-tab-for-seh-projects, 100-feature-run-seh-skills-from-the-tasks-tab]
relates: []
tracker:
ui: true
---

# Tracker-only task content in the Tasks tab

## Abstract

In seh projects with Jira or Azure DevOps, a task's status, spec, prompt or log may exist only in the tracker. Tasks 099 and 100 only say that such content is elsewhere. This task reads it into the Tasks tab through the project's seh scripts, shows the original tracker item on request, and opens tasks that have no local file. It is for software engineers whose seh projects use a tracker.

It is the third of three tasks.

## Requirements

**Consent**
- The app runs `.seh/scripts/jira` (Jira) or `.seh/scripts/ado` (Azure DevOps) only after the user allows it for the project directory. Before that nothing is run; the tab says what would run and offers to allow it.
- Consent is asked again when the files in `.seh/scripts`, or the tracker kind, URL or user in the merged config, change. This is checked before every run.
- The user can withdraw consent from the tab (the control is the Designer's choice). Running reads are then ended and tracker content leaves the view.
- The project directory of a consent is the seh directory (099); views in its subdirectories share the consent, and the scripts run from that directory.
- Scripts run only from the project directory the consent was given for, never from a task's worktree copy, with the `PATH` that sessions get.
- Only reading (`get`) is ever called. The app writes nothing to the tracker or to task files, and does not read the credentials file itself.

**What is read, and when**
- Only content whose store is the tracker, as `get` itself decides: a part whose action is on in `agents.tracker.write` for a bound task, and the status of a key that no local spec holds. Local parts are always read from files.
- On opening the tab: status and title of every non-archived task that needs the tracker, in the background.
- On opening a task: its spec, prompt and log.
- When the agent in a session linked to a task (100) finishes a turn: that one task, if it needs the tracker. With every write action off, nothing is read this way. Sessions of a harness that does not report turn ends trigger nothing.
- "Refresh tasks" and reopening the tab read again; that is how changes made in the tracker itself appear. There is no periodic refresh.
- At most 4 script calls run at once, and never two for the same task; a task the user opens goes first.
- Each call has 30 seconds. After that the app ends it in a way that lets the script's own cleanup run.
- Closing the tab or switching project drops calls not yet started; started ones finish. Quitting the app ends them. A result is only ever shown in the directory it was read for.
- Read content shows the time of the read, is kept in memory only, and is never written to disk.
- A change of `agents.tracker.write` while the tab is open applies at once: parts now off come from files and their tracker content is dropped; parts now on are read.

**Show Jira item**
- A bound task with local documents has "Show Jira item" ("Show Azure DevOps item"): the tracker's own title, status, spec, prompt and log, marked as the tracker's version.
- Only that click reads with `--user-request`; the value is the label of the clicked control.
- Text only: attachments and images are not shown; the tracker link stays next to the item.

**Open by key**
- The user can open a task by its tracker key (Jira key or work item id). It is listed with title, status, documents and actions, also with no local file.
- The app remembers the key, not the content. Remembered keys belong to the seh directory (099); views in it and in its subdirectories share the list. The key can be removed from the list.
- A key that a local task holds (archived ones too) selects that task. When a task opened by key later gets local files, it is one entry, and "Sessions: N" keeps counting the earlier sessions (matched by tracker key).
- Parts whose action is off are read only on this click and on "Show Jira item", with `--user-request` as above.
- Browsing or searching the tracker backlog is out of scope. The form of the control is the Designer's choice (for example the existing search field).

**Status**
- A tracker status is mapped to the tab's groups through `agents.tracker.statuses`; when two steps share a name, the earlier step wins. An unmapped status is in "No matching status", with the tracker's name shown.

**Changes to 100 actions**
- Once the status is read, the task has the actions of its group (replaces "Run it only"). Until it is read, or if it cannot be read: "Run it" only.
- A tracker item with an unmapped status, or with no spec yet: "Run it" only (seh starts at the first missing stage).
- "Do it" and the `depends` rule use the tracker spec and prompt. A `depends` entry held in the tracker is done when its status equals `agents.tracker.statuses.blocker`.
- A `depends` entry whose status cannot be read (also: `blocker` not set, no consent, call failed) does not disable any button, and a visible note names it, for example "Couldn't check GG-2400". The same note applies to every unreadable entry under the 100 rule, local ones too. seh still checks at the start.
- Session names use the tracker key and title ("<Run|Do|Check> <key> <title>"); without a read title, the key alone.

**Insert prompt**
- For a prompt kept in the tracker, "Insert prompt" inserts one line, not sent: `Read the implementation prompt of <task> (<scripts>/jira get <task>)`, with `ado` for Azure DevOps. `<scripts>` is the path of `.seh/scripts` relative to the session's directory (for example `../.seh/scripts`), shell-quoted when needed. `<task>` is the basename when the task has a local spec, else the key.
- A default-named session in which that line is submitted takes the name "<key> <title>" (80 characters) and counts as a session of the task. Later seh commands replace the name as in 100.

**Failures**
- No consent, no credentials, no network, script missing or refusing (`BLOCKED:`), `node` or `curl` missing, item not found and time-out each give their own message, with the script's line where there is one, and "Retry". Local content, the list and actions on local data stay usable. A failure is never shown as an empty or missing document.

## Acceptance criteria

All are verified with automated tests against stubbed scripts; no criterion needs a real Jira or Azure DevOps.

- Without consent no script is started; after it, only `get` is called. A changed script file, or changed tracker kind, URL or user, asks again. After withdrawal no script is started.
- A task in a worktree never starts the worktree's script copy.
- With all write actions off, opening the tab, tasks and finishing a turn start no script for bound tasks; "Show Jira item" calls `get` with `--user-request` and the clicked label.
- With write actions on, statuses group under the right headers with non-default status names, and the actions follow the group.
- A finished turn in a linked session reads that task only; a turn in an unlinked session reads nothing; nothing is read on a timer.
- No more than 4 calls run at once; a hanging call ends after 30 seconds, its cleanup has run, and a time-out message shows.
- A document kept in the tracker is shown with the read time; a local one comes from the file even when the script output differs.
- Switching a write action while the tab is open changes the source without reopening.
- Open by key lists a task with no local file; after a restart the key is still there and no tracker content is on disk. When its local files appear there is still one entry, with its session count.
- Removing a key removes the entry and changes nothing else.
- "Insert prompt" with a tracker prompt inserts exactly the one line, with `jira` or `ado` by kind, and sends nothing; submitting it names a default-named session and not a renamed one.
- An unreadable `depends` entry shows the note and leaves the buttons enabled; a read, unfinished one disables them.
- A key that does not match the Jira or Azure DevOps key form starts no script.
- From a session in a subdirectory the inserted line reaches the project's script, and no second consent is asked.
- Each failure shows its message and keeps local content; no credential value appears in the UI or app logs.
- The repository and the tracker are unchanged after using the tab.
- UX: while reading is not allowed and the spec, prompt, log or status action is on, the tab shows one banner naming the script and directory with "Allow reading", and local tasks and documents work.
- UX: with all four of those actions off and no consent, opening the tab and moving through every row by arrow keys, by-key rows included, shows no banner and keeps focus in the list.
- UX: with those actions off, pressing "Show <tracker> item" or "Open <KEY>" shows the banner; "Allow reading" completes the action with that control's label as `--user-request`; "Not now" runs nothing and returns focus.
- UX: "Stop reading from <tracker>" removes tracker content, shows the toast and moves focus to "Refresh tasks".
- UX: a tracker-stored part while reading is not allowed shows where it is kept, the link and "Retry", and no second "Allow reading".
- UX: "Show <tracker> item" is present for a bound task with a local document and a by-key task without one, and absent when all three documents come from the tracker.
- UX: in the tracker view "Back to local files" is present and works while reading, after success and after failure; a failure shows the message and "Retry" and no local content.
- UX: a by-key task without local documents has no "Back to local files"; an unread part shows "Not read from <tracker> yet", and "Show <tracker> item" fills Spec, Prompt and Log in place.
- UX: "Open <KEY>" is reachable and activated by keyboard; while pending a second press starts nothing; success selects and focuses the new task; failure adds no entry; other text offers nothing.
- UX: "Remove from list" works by keyboard, offers "Undo" that restores the entry without a read, and leaves focus in the list.
- UX: reading, "status not read" and a failed read have texts different from a missing document.
- UX: a failed document read shows its message with "Retry" in that view; failed background reads show one banner above the list, with several keys not found on one line; no background read moves focus.
- UX: a tracker document offers Source and Formatted and no review note or insert-path control.
- UX: an unreadable depends entry shows "Couldn't check <keys>" and the buttons stay enabled.

## Architectural decisions

- Read through the seh scripts. Why: same field mapping and conversion as the agents see; the app handles no token.
- Running them is running project code, so it is opt-in per directory and tied to the script content and tracker address. Why: a changed repository must not use the token unnoticed.
- This replaces, for tracker reads only, the 099 and 100 decisions "runs no `.seh/scripts`" and the 099 requirement "The app does not call the tracker".
- The prompt is referenced by a command line, not pasted. Why: short like a path, the agent reads the current version, and text written by others does not enter the input as the user's own words.
- The app sets the time limit. Why: the scripts set none. They keep a temporary file with the token until their own cleanup, so they are not killed outright.
- Arguments are passed without a shell; keys are checked against the key form first.
- Consent and remembered keys go into the existing app settings store. Why: no new migration.
- Tracker text is untrusted data: shown through the existing preview, never run.
- No new dependency. No existing config key or public contract is removed or changed incompatibly.

## UX/UI decisions

`<tracker>` is "Jira" or "Azure DevOps".

- Consent: a banner in the list column above the list, no dialog. Text "Allow reading tasks from <tracker>? The app will run `.seh/scripts/<jira|ado> get` in <seh project directory>. Nothing is written.", button "Allow reading". The directory path wraps, never truncates. After a script or tracker address change the first sentence is "Scripts or the tracker address changed. Allow reading again?". Same in all three views; local content stays usable. Why: consent never blocks local work.
- When the banner shows: if the spec, prompt, log or status action is on, whenever reading is not allowed; it is not dismissible. Why: tracker content is needed all the time.
- Hybrid with those four actions off: the banner appears only after "Show <tracker> item" or the "Open <KEY>" row is pressed without consent, also after a script or address change. It has a second button "Not now", which closes it, runs nothing and returns focus to the pressed control; selecting another task, or a search text that removes the "Open <KEY>" row, does the same without moving focus. Nothing is remembered. Selecting a row, by pointer or keyboard, never shows the banner or moves focus. Why: the tracker is needed only now and then.
- A press without consent, both modes: focus moves to "Allow reading", which continues the pressed action without a second press, with that control's label as the `--user-request` value.
- Withdraw: icon button "Tracker reading" (`link` icon, tooltip with the name) next to "Refresh tasks", shown only while reading is allowed, with a menu item "Stop reading from <tracker>". Acts at once, toast "Reading from <tracker> is off"; tracker content leaves the view, a tracker version returns to local files, focus moves to "Refresh tasks". Why: reversed by one click, so no confirmation.
- Tracker-stored part while reading is not allowed: "The <spec|prompt|log> is kept in <tracker>. Reading from <tracker> is not allowed.", the tracker link and "Retry", which reads if allowed meanwhile and else moves focus to "Allow reading". Why: one "Allow reading" on screen.
- "Show <tracker> item" is in the action row of (a) a bound task with at least one of Spec, Prompt or Log shown from a local file and (b) a task opened by key that has no local documents. A bound task whose three documents all come from the tracker has no such button. Each press reads again.
- Tracker version, case (a): on the press the document column at once shows the tracker view in place of the local files: banner "<tracker> version" with "Back to local files", which takes focus. While reading: a skeleton "Reading from <tracker>…". On success: the banner adds ", read <time>", with tracker title and status, the Spec, Prompt and Log views (no Tests; with Tests chosen, Spec) and the tracker link; "<tracker> item read" is announced. On failure: the failure banner with "Retry" takes the place of the views; no local content is shown in this view. Content of an earlier read stays on screen with its time while reading again and after a failed re-read. "Back to local files" returns focus to "Show <tracker> item". Selecting another task returns to local files; a result that arrives after either is kept and moves nothing. The action row is unchanged. "Refresh tasks" does not re-read it. An empty part: "The <tracker> item has no <spec|prompt|log>". Why: the two versions cannot be mistaken for each other.
- Task opened by key, without local documents: no separate tracker view and no "Back to local files". Its Spec, Prompt and Log views are filled in place. Selecting it reads, when allowed, only what the tracker stores by the write actions; a part with its action off is read only by "Open <KEY>" or "Show <tracker> item", stays in memory, is not cleared by later background reads, and until read shows "Not read from <tracker> yet". Loading and failure show in the views as for any document. Chip "by key".
- By-key rows after a restart: while reading is allowed, title and status are read in the background on opening the tab, also with all four actions off; else the row shows the key alone with "status not read" and no banner appears because of it.
- Remove: "Remove from list" in the action row of a by-key task without local documents. Acts at once; a toast "<KEY> removed from the list" with "Undo" stays until dismissed; "Undo" restores the entry, its read content and the selection without a new read. Focus moves to the next row, else the previous, else the search field, selecting nothing; the document column shows "Select a task to see its documents". Why: undo instead of confirmation.
- Open by key: the search field. Search also matches tracker keys, so a key a local task holds lists that task, and Enter in the field selects it. When the text has the key form and no listed task has that key, the first row of the list is "Open <KEY> from <tracker>"; "No tasks match" still shows under it. Enter in the field activates it; Down moves focus to it; Up, Down and Home in the list reach it like any row. While reading it says "Opening <KEY>…" and ignores further presses. On success the text is cleared, the task is listed, selected, scrolled into view and focused, and its key remembered. On failure the row returns, the text and focus stay, and the document column shows <KEY>, the failure and "Retry"; no entry is added. If the user selected another task or changed the text meanwhile, neither selection nor focus moves: success adds the entry and announces "<KEY> opened", failure shows in the banner above the list.
- Reading: the list is never blocked. A row whose status is being read is in "No matching status" with the chip "reading status…"; one not read or failed has "status not read". A document being read shows `SkeletonRows` labelled "Reading from <tracker>…". A document from the tracker has the line "Read from <tracker> at <time>" under the view switch; during a re-read the old content stays.
- Failures: in the affected document view, a banner with the message, the script's line, and "Retry". Failures of background reads: one banner above the list, one line per cause and one "Retry" for all of them; keys not found share one line, "Not found in <tracker>: <up to 3 keys> and <N> more". No toasts for failures. Messages: "Reading from <tracker> is not allowed", "No <tracker> credentials", "Can't reach <tracker>", "The seh script is missing", "The seh script refused", "<node|curl> was not found", "<KEY> was not found in <tracker>", "<tracker> did not answer in 30 seconds", and for anything else "Couldn't read from <tracker>" with the script's line or exit code.
- Tracker documents are rendered with the Markdown renderer of the preview and its Source and Formatted switch. No file controls and no review notes; local documents keep both. Why: tracker content is never a file.
- Unreadable `depends`: a line "Couldn't check <keys>" under the action row, separate from disabled reasons.
- Focus and accessibility: background reads move no focus and keep selection and scroll. When a focused control disappears after success, focus goes to: after "Allow reading" with no pressed action, the search field; after a document "Retry", the view switch ("Back to local files" in the tracker view); after the list "Retry", the search field. Failure banners after a user action are alerts, others status. Everything works by keyboard; chips are text; all text goes through `STRINGS`.
- Reuse: `Banner`, `Button`, `Menu`, `Tabs`, `SkeletonRows`, `Toasts`, `renderMarkdown` (`src/renderer/files/markdownPreview.ts`); `FilePreviewer` for local files only.
