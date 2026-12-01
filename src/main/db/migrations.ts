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
];
