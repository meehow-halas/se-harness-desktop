export interface Migration {
  readonly version: number;
  readonly name: string;
  readonly up: string;
}

// Applied in version order, each once. Never edit a shipped migration; add a new one.
export const migrations: readonly Migration[] = [
  {
    version: 1,
    name: 'ui_state and settings tables',
    up: `
      CREATE TABLE ui_state (
        key   TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );
      CREATE TABLE settings (
        key   TEXT PRIMARY KEY NOT NULL,
        value TEXT NOT NULL
      );
    `,
  },
  {
    version: 2,
    name: 'harness profiles',
    up: `
      CREATE TABLE harness_profiles (
        id                TEXT PRIMARY KEY NOT NULL,
        name              TEXT NOT NULL,
        built_in          TEXT,
        command           TEXT NOT NULL,
        args              TEXT NOT NULL DEFAULT '[]',
        env               TEXT NOT NULL DEFAULT '{}',
        icon              TEXT NOT NULL DEFAULT '',
        default_model     TEXT,
        model_template    TEXT NOT NULL DEFAULT '',
        prompt_template   TEXT NOT NULL DEFAULT '',
        status_adapter    TEXT NOT NULL DEFAULT 'hooks',
        usage_adapter     TEXT NOT NULL DEFAULT '',
        provider          TEXT,
        resolved_path     TEXT,
        detected_version  TEXT
      );
    `,
  },
  {
    version: 3,
    name: 'projects and workspaces',
    up: `
      CREATE TABLE projects (
        id                 TEXT PRIMARY KEY NOT NULL,
        name               TEXT NOT NULL,
        harness_profile_id TEXT NOT NULL REFERENCES harness_profiles(id),
        directory          TEXT,
        created_at         TEXT NOT NULL,
        deleted_at         TEXT
      );
      CREATE TABLE workspaces (
        id                 TEXT PRIMARY KEY NOT NULL,
        project_id         TEXT NOT NULL REFERENCES projects(id),
        name               TEXT NOT NULL,
        harness_profile_id TEXT NOT NULL REFERENCES harness_profiles(id),
        directory          TEXT,
        x                  INTEGER NOT NULL DEFAULT 0,
        y                  INTEGER NOT NULL DEFAULT 0,
        width              INTEGER NOT NULL DEFAULT 784,
        height             INTEGER NOT NULL DEFAULT 224,
        created_at         TEXT NOT NULL,
        deleted_at         TEXT
      );
    `,
  },
  {
    version: 4,
    name: 'sessions',
    // harness_profile_id has no foreign key: a profile in use by a session must not block a profile delete
    // (the session keeps its snapshot of the profile id; see 005 known gaps in the feature log).
    up: `
      CREATE TABLE sessions (
        id                 TEXT PRIMARY KEY NOT NULL,
        workspace_id       TEXT NOT NULL REFERENCES workspaces(id),
        harness_profile_id TEXT NOT NULL,
        name               TEXT NOT NULL,
        model              TEXT,
        initial_prompt     TEXT,
        tmux_name          TEXT NOT NULL UNIQUE,
        status             TEXT NOT NULL CHECK (status IN ('running', 'exited')),
        exit_code          INTEGER,
        exit_reason        TEXT CHECK (exit_reason IN ('killed', 'lost') OR exit_reason IS NULL),
        kill_requested     INTEGER NOT NULL DEFAULT 0,
        created_at         TEXT NOT NULL,
        ended_at           TEXT,
        deleted_at         TEXT
      );
      CREATE INDEX sessions_by_workspace ON sessions(workspace_id);
    `,
  },
  {
    version: 5,
    name: 'session_thumbnails',
    // Last thumbnail per session (006): one row, overwritten. Not an archive; the full scrollback is 014.
    up: `
      CREATE TABLE session_thumbnails (
        session_id  TEXT PRIMARY KEY NOT NULL REFERENCES sessions(id),
        text        TEXT NOT NULL,
        captured_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 6,
    name: 'session directory',
    // Per-session working directory chosen in New session (006 D12). NULL: the session uses its workspace's directory.
    up: `ALTER TABLE sessions ADD COLUMN directory TEXT;`,
  },
  {
    version: 7,
    name: 'usage records',
    // One row per model turn (013). cost_usd_equiv NULL = no price (never 0). Names are denormalized for history.
    up: `
      CREATE TABLE usage_records (
        id                        INTEGER PRIMARY KEY AUTOINCREMENT,
        ts                        TEXT NOT NULL,
        project_id                TEXT NOT NULL,
        project_name              TEXT NOT NULL,
        workspace_id              TEXT NOT NULL,
        workspace_name            TEXT NOT NULL,
        session_id                TEXT NOT NULL,
        session_name              TEXT NOT NULL,
        harness                   TEXT NOT NULL,
        provider                  TEXT NOT NULL,
        model                     TEXT NOT NULL,
        model_source              TEXT NOT NULL CHECK (model_source IN ('log', 'config')),
        input_tokens              INTEGER NOT NULL,
        output_tokens             INTEGER NOT NULL,
        cache_read_tokens        INTEGER NOT NULL,
        cache_write_5m_tokens    INTEGER NOT NULL,
        cache_write_1h_tokens    INTEGER NOT NULL,
        cache_write_unknown_tokens INTEGER NOT NULL,
        context_tier              TEXT NOT NULL CHECK (context_tier IN ('base', 'over_100k')),
        mode                      TEXT NOT NULL,
        source                    TEXT NOT NULL CHECK (source IN ('log', 'estimate')),
        cost_usd_equiv            REAL,
        price_version             TEXT
      );
      CREATE INDEX usage_by_session ON usage_records(session_id);
      CREATE INDEX usage_by_workspace ON usage_records(workspace_id);
      CREATE INDEX usage_by_project ON usage_records(project_id);
    `,
  },
  {
    version: 8,
    name: 'session output',
    // Stored scrollback of a session, kept when it ends or is archived (014). One row per session; `truncated` is 1
    // when the oldest lines were dropped to stay within the 5 MB cap.
    up: `
      CREATE TABLE session_output (
        session_id  TEXT PRIMARY KEY NOT NULL REFERENCES sessions(id),
        body        TEXT NOT NULL,
        truncated   INTEGER NOT NULL DEFAULT 0 CHECK (truncated IN (0, 1)),
        captured_at TEXT NOT NULL
      );
    `,
  },
  {
    version: 9,
    name: 'agent links',
    // The orchestrator relation (016): a child session started by an orchestrator session. One row per child; the
    // relation survives app restart and is removed by hardDeleteProject (no cascade). `pending_prompt` holds a first prompt the
    // harness profile had no template for (delivered by the wake paste, 016).
    up: `
      CREATE TABLE agent_links (
        child_id        TEXT PRIMARY KEY NOT NULL REFERENCES sessions(id),
        orchestrator_id TEXT NOT NULL REFERENCES sessions(id),
        pending_prompt  TEXT
      );
      CREATE INDEX agent_links_by_orchestrator ON agent_links(orchestrator_id);
    `,
  },
  {
    version: 10,
    name: 'session turns',
    // The last turn end of a session (016 `last_turn_end`, `last_reply`): one row per session, written by the turn-end
    // hook. `last_reply` is null for a harness whose turn-end payload has no reply text (Cursor Agent).
    up: `
      CREATE TABLE session_turns (
        session_id  TEXT PRIMARY KEY NOT NULL REFERENCES sessions(id),
        ended_at    TEXT NOT NULL,
        last_reply  TEXT
      );
    `,
  },
  {
    version: 11,
    name: 'status tokens',
    // The per-session status tokens (008) survive app restart, so hooks of sessions that are still running keep working.
    // Only the SHA-256 of a token is stored. Rows are removed when the session ends (invalidate).
    up: `
      CREATE TABLE status_tokens (
        token_hash  TEXT PRIMARY KEY NOT NULL,
        session_id  TEXT NOT NULL
      );
      CREATE INDEX status_tokens_by_session ON status_tokens(session_id);
    `,
  },
  {
    version: 12,
    name: 'session name source',
    // Where a session's name came from (021): 'default' (generated, 005), 'auto' (from the first prompt) or 'user'
    // (given at start or by Rename). Only a 'default' name is replaced automatically. Existing sessions are 'user',
    // so no name changes retroactively.
    up: `ALTER TABLE sessions ADD COLUMN name_source TEXT NOT NULL DEFAULT 'user' CHECK (name_source IN ('default', 'auto', 'user'));`,
  },
  {
    version: 13,
    name: 'default harness profile',
    // The harness a new project starts with. At most one profile has is_default = 1 (the partial unique index). Existing
    // and new installs get Claude Code as the default from the built-in seed (ProfileStore.ensureDefault).
    up: `
      ALTER TABLE harness_profiles ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1));
      CREATE UNIQUE INDEX harness_profiles_one_default ON harness_profiles(is_default) WHERE is_default = 1;
    `,
  },
  {
    version: 14,
    name: 'agent session id',
    // The coding agent's own session id (036) for Claude Code and omp sessions, used to resume the conversation.
    // NULL for cursor-agent, custom profiles and sessions started before this version.
    up: `ALTER TABLE sessions ADD COLUMN agent_session_id TEXT;`,
  },
  {
    version: 15,
    name: 'artifacts',
    // The artifact tree (074): one tree per project; a node is a markdown file or a folder with its own scope
    // (project, workspace or session; `scope_id` is the owner's id, the project id for the project scope). `version`
    // is the revision a change must carry. `displaced` marks a hidden node moved to the root when its folder was
    // deleted: on restore it gets the " (restored)" name. No cascade: the app removes rows in order.
    up: `
      CREATE TABLE artifacts (
        id         TEXT PRIMARY KEY NOT NULL,
        project_id TEXT NOT NULL REFERENCES projects(id),
        parent_id  TEXT REFERENCES artifacts(id),
        name       TEXT NOT NULL,
        is_folder  INTEGER NOT NULL CHECK (is_folder IN (0, 1)),
        scope_kind TEXT NOT NULL CHECK (scope_kind IN ('project', 'workspace', 'session')),
        scope_id   TEXT NOT NULL,
        context    INTEGER NOT NULL DEFAULT 0 CHECK (context IN (0, 1)),
        version    INTEGER NOT NULL DEFAULT 1,
        content    TEXT,
        displaced  INTEGER NOT NULL DEFAULT 0 CHECK (displaced IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        CHECK (is_folder = 0 OR content IS NULL)
      );
      CREATE INDEX artifacts_by_project ON artifacts(project_id);
      CREATE INDEX artifacts_by_parent ON artifacts(parent_id);
      CREATE INDEX artifacts_by_scope ON artifacts(scope_kind, scope_id);
    `,
  },
  {
    version: 16,
    name: 'session tasks',
    // Which seh tasks a session worked on (100): it was opened from the task's action, or submitted a seh command or the
    // prompt path of the task. `seh_root` is the directory of the project's harness.config.json, `task_key` the basename.
    up: `
      CREATE TABLE session_tasks (
        session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
        seh_root   TEXT NOT NULL,
        task_key   TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (session_id, seh_root, task_key)
      );
      CREATE INDEX session_tasks_by_root ON session_tasks(seh_root);
    `,
  },
];
