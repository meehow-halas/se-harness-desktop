---
id: 111-feature-read-trackers-of-seh-projects-in-a-seh-directory
title: Read trackers of seh projects in a seh directory
status: todo
type: feature
depends: [108-feature-show-tasks-of-a-seh-directory-with-several-projects, 114-feature-tasks-tab-for-the-projects-of-a-seh-directory, 109-feature-run-tasks-from-a-seh-directory-with-several-projects, 110-feature-changes-files-and-worktrees-for-the-chosen-seh-project]
relates: [101-feature-tracker-only-task-content-in-the-tasks-tab]
tracker:
ui: true
---

# Read trackers of seh projects in a seh directory

## Abstract

In a seh directory each project has its own tracker, taken from the config shared by the projects or set by itself, and the seh scripts run from the seh directory and must be told the project. This task makes the tracker reading of 101 work there. It is for engineers whose tasks are in Jira or Azure DevOps.

Terms (seh directory, seh project, task directory) are those of task 108.

## Requirements

- The app reads a project's items with the seh directory's script, run in the seh directory, with the project named.
- Settings, address, status mapping and write actions come from the project's composed config (task 108). A project may inherit the shared tracker, change parts of it, replace it with another kind or switch it off with `null`. One project may use Jira, another Azure DevOps, another only files. All of 101 (statuses, documents, Show item, open by key, failures, stop reading) works for the chosen project.
- What was read, and the keys opened by key, belong to one project: the same key in two projects is two items.
- Consent is given per seh directory and tracker address (kind, address and user, as today). Projects with the same address share it, and stopping reading applies to all of them. Another address asks on its own.
- The question for consent names every project it covers, and so does the control that stops reading, before the user acts. With one project in the registry the names are not shown; the command in the question still names the project.
- A project that gets a covered address later is covered without a new question, and is named from then on where reading can be stopped. After reading is stopped, every project it concerned that has a write action on shows that reading is not allowed, whichever was chosen.
- After reading is stopped, log content read before counts as not read (task 112) in every project it concerned, as its statuses do for the counts of task 114.
- A project whose config cannot be read is not named, because its address is not known.
- A tracker inherited by several projects therefore asks once. When a changed config gives a project another address, only projects with that address ask.
- Consent covers all scripts of the seh directory. A changed, added or removed script asks again, as today, and so does a changed address, unless the new address is already allowed.
- Reads of a project whose consent was withdrawn are ended; reads of projects with another address go on.
- **Insert prompt** for a prompt kept in the tracker inserts a line whose command names the project and works from the seh directory. When it is submitted, the session is named and linked as for other prompts.
- A dependency in another project whose status is in a tracker is read with that project's settings and consent. Without consent it is named as not checked.
- When a turn ends in a session, the tasks linked to it are read again in their own projects, whatever project is chosen.
- For a project where seh is not present (task 107) nothing is read and no consent is asked.
- The line of task 112 about a log that was not read, and the counts of task 114, use what was read here: a task whose tracker status was read is counted.
- With another seh version (task 112) reading works as usual: a changed script asks for consent again, and an answer the app does not understand is a failure as in 101.
- The app never reads a credentials file.
- `docs/guide/se-harness.md` describes trackers in a seh directory, and that one consent can cover several projects.

### Out of scope

- Writing to a tracker. Changing where a tracker is configured.

## Acceptance criteria

1. Reading an item of `app` starts the script of the seh directory, in the seh directory, with `app` named so that the installed script accepts it. Without a project the installed script answers `BLOCKED:`; the test runs the real script against a stubbed network.
2. With `app` on Jira, `web` on Azure DevOps and `docs` on files, each project shows its own tracker, statuses and links, and `docs` asks for no consent.
3. The same item key in two projects keeps separate content and separate "opened by key" entries, also after a restart.
4. Allowing `app` also allows a project with the same address and not one with another address or user. Stopping reading for one address leaves the other allowed and its running reads untouched.
5. Changing any file in the seh directory's `.seh/scripts` makes every consent there ask again, also when the view's directory is a task directory, a project directory or a worktree.
6. The inserted prompt line, run in the seh directory with the installed script, reaches the right project. Submitting it names and links the session to that project's task.
7. A dependency `web/ABC-1` in a task of `app` is judged by `web`'s blocker status once read, and named as not checked without consent.
8. With `app` chosen, the end of a turn in a session linked to a `web` task reads that `web` item.
9. No credentials file is opened by the app.
10. With a tracker in the shared file, `app` and `web` inherit it and one consent serves both; `docs` with `"tracker": null` shows no tracker; a project that sets another `kind` has only its own settings; one that changes only the status mapping keeps the shared address and uses its own mapping. A different tracker user in the local file of one project is another address.
11. Moving a tracker setting from the project files to the shared file, with the same address, asks for no new consent.
12. With `app` and `web` on one address and `docs` on another, the question for consent, asked with either `app` or `web` chosen, names `app` and `web` and not `docs`; so does the control that stops reading. When `docs` is changed to the same address, it is named there without a new question. After stopping, `app`, `web` and `docs`, each with a write action on, show that reading is not allowed.
13. In an ordinary project the question and the control have the same text as before. With one registered project they do too, except that the command names the project.
14. After the statuses of `web` were read, its count in the selector (task 114) includes them; before that, and after reading is stopped, those tasks are not counted. With open changes in the tracker logs of `app` and `web`, stopping with `app` chosen takes the mark and the shown changes away in both, and their tasks offer Check it; a project on another address keeps them.
15. In an ordinary project the command, the stored consent and the stored keys are as before: a consent given earlier is still valid. The existing tracker tests pass.
- UX: with `app` and `web` on one address and `docs` on another, the banner shows "Projects (2): app, web", also for changed consent, and the "Tracker reading" menu shows the same names above the stop item.
- UX: with several registered projects and one covered, the banner and the menu name it in the singular.
- UX: with 20 projects with 60-character names at the narrowest pane width, every name can be read in full in the banner (by scrolling, also with the keyboard), "Allow reading" stays visible, and nothing overflows horizontally in the banner or menu.
- UX: a screen reader gets all covered names with "Allow reading" and with the stop item.
- UX: after stopping, the toast names the one covered project or gives the number, and focus is on Refresh.
- UX: after stopping, a task whose open change came from its tracker log loses the "changed" mark and the change list, offers Check it and says that the log was not read, also in other open views of covered projects.
- UX: in an ordinary project the banner, menu and toast are as before. With one registered project no names are shown, and the banner command names the project and runs without "no project selected".
- UX: with `app` allowed and `web` on a never-allowed address, choosing `web` shows "Allow reading tasks from <tracker>?".
- UX: after the address of an allowed project changes to a never-allowed one, its banner shows the changed question.
- UX: allowing in one view removes the banner in other open views of covered projects and fills them without a refresh; reads of another address go on.
- UX: with names that overflow the menu, a keyboard user can read them all and return to the stop item, which stays in view.
- UX: at the smallest window height with 20 covered projects, "Allow reading" and at least one task row can be reached.
- UX: an unchecked dependency on a not-allowed address shows the reason and names the project to choose.

## Architectural decisions

- The signature is taken from the seh directory's scripts. Taken from a task directory it covers no file, so a changed script would run without a new consent.
- Consent is tied to the address, not the project, because it protects against running changed scripts and calling a new server; both are shared. Where the setting was written does not matter.
- One consent for several projects is safe only when it is visible, so the names are part of the question and not a detail in the guide.
- After task 110 only for the order of work: both change how a view resolves its project.
- Runner, held content and stored keys are keyed by task directory, consents by seh directory and address. Beside them the app may remember the address each project was last covered under. It only chooses which of the two questions is asked, and never allows a read.
- No new dependency. No existing behaviour, config or contract is removed or changed incompatibly.

## UX/UI decisions

- **Which names.** The registry names of the projects the consent covers, in registry order, comma-separated, also when only one is covered ("Project: docs"). None with one registered project or in an ordinary project. The names show the scope, in the order of the selector.
- **Covered.** A registered project is covered, named and counted when seh is present for it, its config can be read and its composed tracker has the address. This includes a project with all four write actions off, and one with a missing or non-repository directory whose config can still be read.
- **Which question.** "Scripts or the tracker address changed. Allow reading again?" is asked for an address that was allowed before and whose scripts changed, or that was never allowed while a project now on it was covered under another address. Otherwise it is "Allow reading tasks from <tracker>?", also after Stop. So: (a) a second, never-allowed address gets the first question; (b) a project moved to a new address gets the changed one, and no question if that address is already allowed; (c) after a script change each address asks the changed question until it is allowed again; (d) after Stop the first question.
- **Other views.** After "Allow reading" every open view of a covered project drops the banner and reads without a refresh. Focus moves to the search field only if it was in the removed banner; the pressing view behaves as today. Running reads and held content of other addresses are left alone.
- **All names, never cut.** No ellipsis and no "and N more". A long name wraps, also without spaces. Two or more names carry a count: "Projects (3): app, api, web". The user consents to every name.
- **Question.** In the existing banner: the question, then the names on their own line, then the command and directory, then the buttons. The changed-consent question has the same line. In a seh directory the command always names the chosen project, `.seh/scripts/jira --project web get` (or `ado`), also with one registered project, whose names line stays hidden.
- **Many names in the banner.** The names are a group named "Covered projects" of at most 6 lines, which scrolls and is focusable only when it overflows, before "Allow reading" in Tab order. In a low window it shrinks first, to 2 lines, so that the list keeps 4 rows; if that is not enough, the list column scrolls. "Allow reading" is described by the question and all names.
- **Stop reading.** The "Tracker reading" menu shows "Read for project: <name>" or "Read for projects (N): <names>" above "Stop reading from <tracker>". The text is in the `header` slot of `Menu` and wraps within the menu width. The item is described by it and stays in view; only the names scroll, in their own group named "Covered projects". Focus opens on the item. When the names overflow, Up or Shift+Tab moves to them, arrows scroll, Down or Tab returns. The item label and trigger stay. No confirmation: allowing again reverses it.
- **After stopping.** Toast "Reading from <tracker> is off for <name>", or "… for N projects". Focus goes to Refresh, as today. Each affected project shows the states of 101 for reading not allowed; a project with all four write actions off has none until an action needs the tracker, which then asks. The "changed" mark and change list of task 112 that came from a log read from the tracker also go, in every open view of a covered project, and the task shows what 112 shows for a log not read; focus follows the rule of 112.
- **A project covered later** appears in the menu text and the count, with no toast or announcement, because no new consent is asked.
- **Dependency.** When a dependency is not checked because its address is not allowed, the line reads "Couldn't check web/ABC-1: reading from <tracker> is not allowed. Choose web to allow it."
- **Replaces part of 114.** In a seh directory with a tracker, this task replaces the criterion of task 114 that there is no consent banner and no tracker read control (and its note and disabled Insert prompt for a document kept in the tracker): the tracker reading of 101 applies.
