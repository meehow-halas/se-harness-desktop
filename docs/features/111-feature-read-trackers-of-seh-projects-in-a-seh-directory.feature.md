---
id: 111-feature-read-trackers-of-seh-projects-in-a-seh-directory
title: Read trackers of seh projects in a seh directory
status: todo
type: feature
depends: [108-feature-show-tasks-of-a-seh-directory-with-several-projects, 109-feature-run-tasks-from-a-seh-directory-with-several-projects]
relates: [101-feature-tracker-only-task-content-in-the-tasks-tab]
tracker:
ui: false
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
- A tracker inherited by several projects therefore asks once. When a changed config gives a project another address, only projects with that address ask.
- Consent covers all scripts of the seh directory. A changed, added or removed script, or a changed address, asks again, as today.
- Reads of a project whose consent was withdrawn are ended; reads of projects with another address go on.
- **Insert prompt** for a prompt kept in the tracker inserts a line whose command names the project and works from the seh directory. When it is submitted, the session is named and linked as for other prompts.
- A dependency in another project whose status is in a tracker is read with that project's settings and consent. Without consent it is named as not checked.
- When a turn ends in a session, the tasks linked to it are read again in their own projects, whatever project is chosen.
- For a project where seh is not present (task 107) nothing is read and no consent is asked.
- The app never reads a credentials file.
- `docs/guide/se-harness.md` describes trackers in a seh directory.
- The interface has no new control or text.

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
12. In an ordinary project the command, the stored consent and the stored keys are as before: a consent given earlier is still valid. The existing tracker tests pass.

## Architectural decisions

- The signature is taken from the seh directory's scripts. Taken from a task directory it covers no file, so a changed script would run without a new consent.
- Consent is tied to the address, not the project, because it protects against running changed scripts and calling a new server; both are shared. Where the setting was written does not matter.
- Runner, held content and stored keys are keyed by task directory, consents by seh directory and address.
- No new dependency. No existing behaviour, config or contract is removed or changed incompatibly.
