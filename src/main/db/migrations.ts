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
];
