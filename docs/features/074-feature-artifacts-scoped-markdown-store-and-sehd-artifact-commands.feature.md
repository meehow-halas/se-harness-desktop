---
id: 074-feature-artifacts-scoped-markdown-store-and-sehd-artifact-commands
title: "Artifacts: scoped markdown store and sehd artifact commands"
status: todo
type: feature
depends: []
relates: [075-feature-artifacts-tab-tree-preview-drag-to-harness-context-toggle, 076-feature-artifacts-as-agent-context-start-instruction-and-injection, 077-feature-review-notes-on-artifact-previews, 078-feature-export-artifacts-as-md-or-zip, 016-agent-session-orchestration]
tracker:
ui: false
---

# Artifacts: scoped markdown store and sehd artifact commands

## Abstract

Engineers want an agent to keep markdown notes (plans, findings, checklists) that belong to the app, not to the project repository, and to organise them in a tree. This task adds the artifact store in the app database and the `sehd artifact` commands an agent uses to create, read, change, move and delete artifacts on the user's request. Every node has a scope (project, workspace or session) and the app enforces the scope rules, visibility and concurrent-write safety. The UI (075), context injection (076), notes (077) and export (078) build on it.

## Requirements

### Model

- One artifact tree per project, stored in the app database (`seh.db`, new migration). Nothing is written to the project directory or to disk files outside the database.
- A node is a file (markdown, name ends in `.md`) or a folder. Each node has: name, parent folder (or the tree root), scope, a `context` flag (default off), a version (revision), and its content (files only).
- Scope is one of `project` (the project), `workspace(<id>)` (a workspace of that project) or `session(<id>)` (a session of that project).
- Scope order, broadest first: project, workspace, session.

### Scope rule

- A child's scope is the same as or narrower than its folder's, and in the same owner chain: in a `workspace(W)` folder only `workspace(W)` or `session(S)` with S in W; in a `session(S)` folder only `session(S)`. Nodes at the tree root may have any scope.
- The rule holds for the whole tree after every operation; an operation that would break it changes nothing and is refused with a reason.
- Narrowing a folder whose subtree holds a broader node is refused, unless the call passes `--cascade`: then every such node is narrowed to the folder's scope and the reply lists each changed node.
- Widening a folder does not change its children.
- Moving a node into a folder narrower than the node is refused; the agent narrows the node explicitly first. Nothing is narrowed implicitly by a move.

### Visibility and writes

- A session S in workspace W of project P sees nodes with scope P, W and S. A workspace view sees P and W. A project view sees P only. Nodes of other sessions and workspaces are hidden; a visible folder stays visible when some children are hidden.
- `sehd artifact` sees exactly what the calling session's view sees and may create, change, move, rescope and delete any node it sees. The caller is the session of the token (as in 016); no argument names the caller.
- A child session started through orchestration is its own session: it sees the project and workspace artifacts, not the orchestrator session's own ones.

### Commands

- `sehd artifact list [<ref>]`, `find <text>`, `read <ref>`, `create <ref> [--folder] [--scope …]`, `write <ref>`, `move <ref> <dest-ref>` (also rename), `scope <ref> <scope> [--cascade]`, `context on|off <ref>`, `delete <ref> [--recursive]`.
- `list`, `find` and `read` return each node's reference, scope, `context` flag and version.
- File content for `write` and for `create` of a file with content is read from stdin, never from a command-line argument.
- Every change to an existing node (`write`, `move`, `scope`, `context`, `delete`) carries the version the agent read; a stale version is refused with `artifact changed since you read it — read again` and changes nothing.
- `create` needs no version; a name already used in the target folder is refused.
- Deleting a folder with content needs `--recursive`; without it the call is refused. Delete is final (no trash, no history).
- A reference is `artifact:/<path>` from the project tree root; a folder reference ends in `/`. A reference outside the caller's view is refused with a reason and returns no content.

### Limits

- Files only `.md`, content valid UTF-8, at most 256 KB.
- Name unique in its folder, compared case-insensitively; at most 255 characters; no `/`, `\`, control characters; not `.` or `..`.
- Tree depth at most 16 levels.

### Harnesses

- `sehd artifact` works for sessions of Claude Code and omp. A session of any other harness (Cursor Agent, custom profiles) is refused with a reason.

### Lifecycle

- Archiving a session, workspace or project hides its scope's nodes (from every view and from `sehd`); restoring brings them back.
- On restore, if a node's folder is gone or its name is taken, the node returns at the tree root with ` (restored)` added before `.md` (or at the end of a folder name); nothing is overwritten.
- Hard delete of a session, workspace or project deletes its scope's nodes in the same operation.

### Change events

- The main process emits a "tree changed" event (with the project) after every change, for the renderer (075).

## Acceptance criteria

- Every operation that would break the scope rule is refused and leaves the tree unchanged; `scope --cascade` narrows the subtree and the reply lists each changed node.
- A move into a narrower folder is refused; widening a folder leaves children's scopes unchanged.
- Session S1 cannot list, read, change or delete a node scoped to S2; a session in W2 cannot see W1's nodes; project-scope nodes are visible from every session of the project.
- A write, move, scope, context or delete with a stale version is refused with the "read again" reason and the node is unchanged.
- `write` and file `create` take the content from stdin; content of 256 KB is accepted and 256 KB + 1 byte is refused; a content argument on the command line is not accepted.
- Wrong extension, invalid UTF-8, bad name characters, a case-insensitive name clash and depth 17 are each refused with a reason.
- `delete` of a non-empty folder without `--recursive` is refused; with it the subtree is gone.
- Archiving a session hides its nodes, restoring shows them again; a name clash on restore yields the ` (restored)` name and overwrites nothing; hard delete removes the nodes.
- A call from a Cursor Agent or custom-profile session is refused.
- Tests run the real `sehd` command against the app socket with fixtures of at least two projects, two workspaces and two sessions.

## Architectural decisions

- Store in `seh.db` (Q2): tree moves and cascades run in one transaction; archive and restore follow the existing session flows; the agent has no disk path to bypass the scope checks.
- Per-node scope with a single tree per project (Q3) instead of three fixed roots: the user wants mixed scopes in one folder.
- Optimistic concurrency with a version per node (Q10) instead of last-write-wins: parallel sessions write to shared project artifacts.
- Content on stdin: argv limits and shell quoting make 256 KB arguments unreliable.
- Reuse the 016 socket and token: the app, not the agent, decides the caller and its scope.
- Do not change the existing `sehd session` commands, the socket protocol or the token scheme.
- Version bump: this changes shipped paths and adds behaviour, so a minor bump is proposed at implementation time for user approval; one bump and one CHANGELOG entry cover the unreleased set (074–078).
