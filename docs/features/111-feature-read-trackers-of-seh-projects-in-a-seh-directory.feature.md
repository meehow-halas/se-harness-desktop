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
- There is one question for consent in a seh directory, "Allow reading tasks from <tracker>?", whatever made it necessary: a first read, a changed script, a new address or a withdrawn consent. It shows the host of the tracker address, so the user sees which server will be called, also after the address has changed. For Azure DevOps the organisation is shown with the host, because all organisations can share one host. Nothing else of the URL is shown, above all no login written in it. The app does not remember which address a project had before. In an ordinary project the two questions of 101 stay.
- The question names every project it covers, and so does the control that stops reading, before the user acts. The names are plain text; when there are many, the text scrolls and every name can be read, also with the keyboard. With one project in the registry the names are not shown; the command in the question still names the project.
- A project that gets a covered address later is covered without a new question, and is named from then on where reading can be stopped. After reading is stopped, every project it concerned that has a write action on shows that reading is not allowed, whichever was chosen.
- After reading is stopped, log content read before counts as not read (task 112) in every project it concerned, as its statuses do for the counts of task 114.
- A project whose config cannot be read is not named, because its address is not known.
- A tracker inherited by several projects therefore asks once. When a changed config gives a project another address, only projects with that address ask.
- Consent covers all scripts of the seh directory. A changed, added or removed script asks again, as today, and so does a changed address, unless the new address is already allowed.
- Reads of a project whose consent was withdrawn are ended; reads of projects with another address go on.
- **Insert prompt** for a prompt kept in the tracker inserts a line whose command names the project and works from the seh directory. For the item `ABC-1` of `web` it is exactly:

  `Read the implementation prompt of web/ABC-1 (.seh/scripts/jira --project web get ABC-1)`

  with `ado` for Azure DevOps, the script path as today (relative to the session's directory, quoted for the shell when needed), and the task's basename in place of the item key where today's line has it. When it is submitted, the session is named and linked to that project's task as for other prompts. The two names and the two projects in the line must agree, else it is an ordinary prompt. The line of ordinary projects, without a project, is still written and recognised there.
- The script refuses that line when it runs inside another project's repository, one of its worktrees or its task directory, or inside a repository that is not registered. In a session whose harness works there, **Insert prompt** for a prompt kept in the tracker is disabled, with a reason that names the project and says that the prompt can be read only from the seh directory or that project. The directory the app knows the harness to be in now counts, as for file references (105), else the session's start directory. A prompt file is inserted there as usual.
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
6. The inserted prompt line has exactly the form above, for Jira and for Azure DevOps and with a script path that needs quotes. Run in the seh directory with the installed script, it reaches the right project. Submitting it names and links the session to that project's task while another project holds the same key. A line whose two keys or two projects differ, and one with an unknown project, are ordinary prompts. The line of an ordinary project is recognised as before.
7. A dependency `web/ABC-1` in a task of `app` is judged by `web`'s blocker status once read, and named as not checked without consent.
8. With `app` chosen, the end of a turn in a session linked to a `web` task reads that `web` item.
9. No credentials file is opened by the app.
10. With a tracker in the shared file, `app` and `web` inherit it and one consent serves both; `docs` with `"tracker": null` shows no tracker; a project that sets another `kind` has only its own settings; one that changes only the status mapping keeps the shared address and uses its own mapping. A different tracker user in the local file of one project is another address.
11. Moving a tracker setting from the project files to the shared file, with the same address, asks for no new consent.
12. With `app` and `web` on one address and `docs` on another, the question for consent, asked with either `app` or `web` chosen, names `app` and `web` and not `docs`; so does the control that stops reading. When `docs` is changed to the same address, it is named there without a new question. After stopping, `app`, `web` and `docs`, each with a write action on, show that reading is not allowed.
13. In an ordinary project the questions and the control have the same text as before. In a seh directory the question is "Allow reading tasks from <tracker>?" also after a script or an address has changed. With one registered project no names are shown, and the command names the project.
14. After the statuses of `web` were read, its count in the selector (task 114) includes them; before that, and after reading is stopped, those tasks are not counted. With open changes in the tracker logs of `app` and `web`, stopping with `app` chosen takes the mark and the shown changes away in both, and their tasks offer Check it; a project on another address keeps them.
15. In an ordinary project the command, the stored consent and the stored keys are as before: a consent given earlier is still valid. The existing tracker tests pass.
16. In a seh directory the question for consent shows the host of the chosen project's tracker address, for Azure DevOps with the organisation, also with one registered project. After the address changes to a never-allowed one the question shows the new host. A login or path written in a Jira URL is not shown. Two projects on different Jira hosts show their own host each. In an ordinary project the question shows no host, as before.
17. For a tracker-kept prompt of `web`, **Insert prompt**, its row menu item and Enter on the row insert nothing and give the reason in a session that works in the repository, a worktree or the task directory of `app`, or in an unregistered repository. They insert the line in a session that works in the seh directory, in `web` or in a worktree of `web`. The installed script, run from each of these directories, refuses and accepts the same ones. After the harness moves back to the seh directory they insert again. A prompt file of `web` is inserted from everywhere.
- UX: with `app` and `web` on one address and `docs` on another, the banner shows "Projects (2): app, web" under the question, and the "Tracker reading" menu shows the same names above the stop item.
- UX: in a seh directory the banner shows "Server: <host>" under the question (Azure DevOps with the organisation), also with one registered project, never a login or path of a Jira URL; a screen reader gets it with "Allow reading"; an ordinary project's banner has no such line.
- UX: with several registered projects and one covered, the banner and the menu name it in the singular.
- UX: a screen reader gets all covered names with "Allow reading" and with the stop item.
- UX: after stopping, the toast names the one covered project or gives the number, and focus is on Refresh.
- UX: after stopping, a task whose open change came from its tracker log loses the "changed" mark and the change list, offers Check it and says that the log was not read, also in other open views of covered projects.
- UX: in an ordinary project the banner, menu and toast are as before. With one registered project no names are shown, and the banner command names the project and runs without "no project selected".
- UX: with `app` allowed and `web` on a never-allowed address, choosing `web` shows "Allow reading tasks from <tracker>?".
- UX: allowing in one view removes the banner in other open views of covered projects and fills them without a refresh; reads of another address go on.
- UX: with names that overflow the menu, a keyboard user can read them all and return to the stop item, which stays in view.
- UX: an unchecked dependency on a not-allowed address shows the reason and names the project to choose.
- UX: with five dependencies on not-allowed addresses in five projects, one sentence names three keys and "and 2 more" and three projects and "and 2 more", in the same paragraph as other "Couldn't check" and "Merge not checked" sentences.
- UX: in a session that works in another project's repository or in an unregistered one, **Insert prompt** for a tracker-kept prompt of `web` stays focusable and, with its row menu item and Enter, gives "The prompt of web can be read only from the seh directory or from web."; nothing is inserted, and the reason goes without a refresh or a focus move once the harness works in the seh directory or in `web`.

## Architectural decisions

- The signature is taken from the seh directory's scripts. Taken from a task directory it covers no file, so a changed script would run without a new consent.
- Consent is tied to the address, not the project, because it protects against running changed scripts and calling a new server; both are shared. Where the setting was written does not matter.
- One consent for several projects is safe only when it is visible, so the names are part of the question and not a detail in the guide.
- After task 110 only for the order of work: both change how a view resolves its project.
- Runner, held content and stored keys are keyed by task directory, consents by seh directory and address.
- One question instead of two: telling "changed" from "new" per project needed a memory of past addresses that served only the wording. The user decides the same thing in both cases, and sees the tracker, the host of its address, the projects and the command. The host makes a new address visible without a memory of the old one.
- A line the script refuses is not offered: the agent would only report `BLOCKED:` and the user could not tell why.
- No new dependency. No config key and no stored data of an ordinary project is removed or changed.
- **Incompatible changes**, all in a seh directory: consent belongs to the seh directory and the address, so a consent stored for a single project there before does not count and the user is asked again. The inserted prompt line has a new form there. Ordinary projects do not change.

## UX/UI decisions

- **Which names.** The registry names of the projects the consent covers, in registry order, comma-separated, also when only one is covered ("Project: docs"). None with one registered project or in an ordinary project. The names show the scope, in the order of the selector.
- **Covered.** A registered project is covered, named and counted when seh is present for it, its config can be read and its composed tracker has the address. This includes a project with all four write actions off, and one with a missing or non-repository directory whose config can still be read.
- **Which question.** In a seh directory the question is always "Allow reading tasks from <tracker>?". An ordinary project keeps the two questions of 101.
- **Other views.** After "Allow reading" every open view of a covered project drops the banner and reads without a refresh. Focus moves to the search field only if it was in the removed banner; the pressing view behaves as today. Running reads and held content of other addresses are left alone. This target, and Refresh after stopping, replace the general focus rule of task 114.
- **All names, never cut.** No ellipsis and no "and N more". A long name wraps, also without spaces. Two or more names carry a count: "Projects (3): app, api, web". The user consents to every name.
- **Question.** In the existing banner, each on its own line: the question; in a seh directory "Server: <host>"; the names; the command and directory; then the buttons. <host> is the host of the chosen project's tracker address, with the port only when it is not the default one; for Azure DevOps it is "<host>/<organisation>". It is plain text, not a link, in the form the URL parser gives, and wraps without being cut. Nothing else of the URL is shown. "Allow reading" is described by the question, the server line and all names. An ordinary project's banner is unchanged. In a seh directory the command always names the chosen project, `.seh/scripts/jira --project web get` (or `ado`), also with one registered project, whose names line stays hidden.
- **Many names in the banner.** The names are plain text on their own line, at most 6 caption lines, then they scroll; only while they overflow they are a tab stop before "Allow reading", named "Covered projects". The list keeps 4 rows as task 114 says. "Allow reading" is described as **Question** says.
- **Stop reading.** The "Tracker reading" menu shows "Read for project: <name>" or "Read for projects (N): <names>" above "Stop reading from <tracker>". The text is in the `header` slot of `Menu` and wraps within the menu width. The names are plain text above the item and describe it. Beyond 6 lines only they scroll and are a tab stop: Shift+Tab from the item, arrows scroll, Tab back. The item stays in view and has focus when the menu opens. The item label and trigger stay. No confirmation: allowing again reverses it.
- **After stopping.** Toast "Reading from <tracker> is off for <name>", or "… for N projects". Focus goes to Refresh, as today. Each affected project shows the states of 101 for reading not allowed; a project with all four write actions off has none until an action needs the tracker, which then asks. The "changed" mark and change list of task 112 that came from a log read from the tracker also go, in every open view of a covered project, and the task shows what 112 shows for a log not read; focus follows the rule of 112.
- **A project covered later** appears in the menu text and the count, with no toast or announcement, because no new consent is asked.
- **Dependency.** Dependencies that are not checked because their address is not allowed share one sentence: "Couldn't check web/ABC-1, api/X-2: reading from <tracker> is not allowed. Choose web, api to allow it." <tracker> is the tracker's name, or "their trackers" when they differ. Keys keep the order of `depends`, projects are named once each, in registry order. Each list has at most 3 names, then "and <n> more". The sentence stands in the dependency paragraph of task 109: after the plain "Couldn't check …" for other unchecked dependencies and before "Merge not checked: …". In a paragraph of two or more sentences each ends with a period.
- **Insert prompt from another repository.** Where the script would refuse the inserted line, **Insert prompt** for a tracker-kept prompt is soft-disabled with the reason "The prompt of <project> can be read only from the seh directory or from <project>.", <project> being the registry name of the task's project. The button is described by it, its row menu item is disabled with it as the hint, and Enter on the row selects the task and shows it; nothing is inserted. It stands with the other reason lines of task 112, comes after "session ended", and wraps. It goes when the harness is back where the line works, without a refresh, moving no focus and announcing nothing. A prompt kept in a file is not affected.
- **Replaces part of 114.** In a seh directory with a tracker, this task replaces the criterion of task 114 that there is no consent banner and no tracker read control (and its note and disabled Insert prompt for a document kept in the tracker): the tracker reading of 101 applies.
