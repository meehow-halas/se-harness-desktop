# Terminal

Each session, workspace and project has its own **Terminal**: a shell in the app, kept in tmux so it keeps running when you hide its pane. The Terminal sits beside the session in Replace or Split, and fills the view for a workspace or a project.

## Where the shell starts

When a shell starts, it opens in the first folder that is set, in this order:

1. the session's folder,
2. else the workspace's folder,
3. else the project's folder.

If that folder no longer exists, the Terminal shows an error and does not start.

## Worktrees in a seh directory

The Terminal has no project choice. In a session, its **Worktree** select lists the worktrees of all registered projects, grouped by project.

- **Session directory** is offered when your session's folder is in no project's worktree.
- With two or more projects the closed select and the bar above the terminal name the project of the chosen worktree.
- A project whose worktrees cannot be read is listed with the reason and cannot be chosen.
- A [project without git](se-harness.md#projects-without-git) has one entry, **Project directory — path**. Choosing it opens the terminal in that directory. When it is marked **(current)**, your session's folder lies in the project and the entry is your session's shell in that folder.
- With nested projects only the nearest one that holds your folder is marked **(current)**.
- `git init` in a project, or removing its `.git`, changes the entry between **Project directory** and the main worktree; a running shell keeps running and stays shown.
- Choosing a worktree opens the terminal there and changes no project choice.

## Screen reader mode

**Settings > Sessions > Terminal > Screen reader mode for terminals** turns it on if your system does not report assistive technology.

## Open in terminal

The Files item menu has **Open in terminal** (see [Files](files.md#item-menu)). It shows the same scope's Terminal in the row's folder and puts keyboard focus in it.

- **A shell is already running:** the app types `cd` into it, quoted so that spaces and apostrophes stay in the path, and presses Enter. Your history and any running process stay as they are.
- **No shell is running, or it has exited:** a new shell starts in the folder.
- **The folder no longer exists:** the error appears as a notice. A running shell is not changed.

### Limit

The `cd` goes to whatever is in the foreground of the terminal. If a program such as an editor or a test run is active there, the `cd` text goes to that program instead of the shell. Finish or stop the program first, or open a new shell by ending the current one.
