import type { Db } from '../db/database';

export type BuiltInKind = 'omp' | 'claude-code' | 'cursor-agent';

export interface HarnessProfile {
  id: string;
  name: string;
  builtIn: BuiltInKind | null;
  command: string;
  args: string[];
  env: Record<string, string>;
  icon: string;
  defaultModel: string | null;
  modelTemplate: string;
  promptTemplate: string;
  statusAdapter: 'hooks';
  usageAdapter: string;
  provider: string | null;
  resolvedPath: string | null;
  detectedVersion: string | null;
  // The profile a new project starts with. Exactly one profile is the default (ProfileStore.setDefault).
  isDefault: boolean;
}

export type ProfileInput = Omit<HarnessProfile, 'resolvedPath' | 'detectedVersion' | 'builtIn' | 'isDefault'> & {
  builtIn?: BuiltInKind | null;
};

// Projects and workspaces reference a profile. Their module supplies this (004); until it exists nothing references one.
export interface ProfileReferences {
  usedBy(profileId: string): Array<{ kind: 'project' | 'workspace'; id: string; name: string }>;
  reassign(fromProfileId: string, toProfileId: string): void;
}

export const NO_REFERENCES: ProfileReferences = {
  usedBy: () => [],
  reassign: () => undefined,
};

// Built-in templates from each tool's --help (checked 2026-12-01): model `--model {model}`, prompt `{prompt}`.
export const BUILT_IN_DEFAULTS: Record<BuiltInKind, Omit<ProfileInput, 'id'>> = {
  omp: {
    name: 'omp',
    builtIn: 'omp',
    command: 'omp',
    args: [],
    env: {},
    icon: 'omp',
    defaultModel: null,
    modelTemplate: '--model {model}',
    promptTemplate: '{prompt}',
    statusAdapter: 'hooks',
    usageAdapter: 'omp',
    provider: 'anthropic',
  },
  'claude-code': {
    name: 'Claude Code',
    builtIn: 'claude-code',
    command: 'claude',
    args: [],
    env: {},
    icon: 'claude',
    defaultModel: null,
    modelTemplate: '--model {model}',
    // `--` ends the options: a prompt that starts with a dash is still the prompt (016 live check 2).
    promptTemplate: '-- {prompt}',
    statusAdapter: 'hooks',
    usageAdapter: 'claude-code',
    provider: null,
  },
  'cursor-agent': {
    name: 'Cursor Agent',
    builtIn: 'cursor-agent',
    command: 'cursor-agent',
    args: [],
    env: {},
    icon: 'cursor',
    defaultModel: null,
    modelTemplate: '--model {model}',
    promptTemplate: '{prompt}',
    statusAdapter: 'hooks',
    usageAdapter: 'cursor-agent',
    provider: null,
  },
};

export function builtInId(kind: BuiltInKind): string {
  return `builtin-${kind}`;
}

interface Row {
  id: string;
  name: string;
  built_in: string | null;
  command: string;
  args: string;
  env: string;
  icon: string;
  default_model: string | null;
  model_template: string;
  prompt_template: string;
  status_adapter: string;
  usage_adapter: string;
  provider: string | null;
  resolved_path: string | null;
  detected_version: string | null;
  is_default: number;
}

function fromRow(row: Row): HarnessProfile {
  return {
    id: row.id,
    name: row.name,
    builtIn: (row.built_in as BuiltInKind | null) ?? null,
    command: row.command,
    args: JSON.parse(row.args) as string[],
    env: JSON.parse(row.env) as Record<string, string>,
    icon: row.icon,
    defaultModel: row.default_model,
    modelTemplate: row.model_template,
    promptTemplate: row.prompt_template,
    statusAdapter: 'hooks',
    usageAdapter: row.usage_adapter,
    provider: row.provider,
    resolvedPath: row.resolved_path,
    detectedVersion: row.detected_version,
    isDefault: row.is_default === 1,
  };
}

export function validateProfile(input: ProfileInput): string[] {
  const problems: string[] = [];
  if (input.name.trim() === '') problems.push('Enter a name.');
  if (input.command.trim() === '') problems.push('Enter a command.');
  if (input.builtIn === 'omp' && (input.provider ?? '').trim() === '') {
    problems.push('Enter a provider, for example anthropic.');
  }
  return problems;
}

export class ProfileStore {
  constructor(
    private readonly db: Db,
    private readonly references: ProfileReferences = NO_REFERENCES,
  ) {}

  list(): HarnessProfile[] {
    const rows = this.db.prepare('SELECT * FROM harness_profiles').all() as Row[];
    return rows
      .map(fromRow)
      .sort((a, b) => {
        if ((a.builtIn === null) !== (b.builtIn === null)) return a.builtIn === null ? 1 : -1;
        return a.name.localeCompare(b.name);
      });
  }

  get(id: string): HarnessProfile | null {
    const row = this.db.prepare('SELECT * FROM harness_profiles WHERE id = ?').get(id) as Row | undefined;
    return row ? fromRow(row) : null;
  }

  // Creates or replaces a profile by id. Resolved path and detected version come from the service that probes.
  write(input: ProfileInput, resolved: { resolvedPath: string | null; detectedVersion: string | null }): HarnessProfile {
    const problems = validateProfile(input);
    if (problems.length > 0) throw new Error(problems.join(' '));
    this.db
      .prepare(
        `INSERT INTO harness_profiles (id, name, built_in, command, args, env, icon, default_model,
           model_template, prompt_template, status_adapter, usage_adapter, provider, resolved_path, detected_version)
         VALUES (@id, @name, @builtIn, @command, @args, @env, @icon, @defaultModel,
           @modelTemplate, @promptTemplate, @statusAdapter, @usageAdapter, @provider, @resolvedPath, @detectedVersion)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name, built_in = excluded.built_in, command = excluded.command, args = excluded.args,
           env = excluded.env, icon = excluded.icon, default_model = excluded.default_model,
           model_template = excluded.model_template, prompt_template = excluded.prompt_template,
           status_adapter = excluded.status_adapter, usage_adapter = excluded.usage_adapter,
           provider = excluded.provider, resolved_path = excluded.resolved_path,
           detected_version = excluded.detected_version`,
      )
      .run({
        id: input.id,
        name: input.name,
        builtIn: input.builtIn ?? null,
        command: input.command,
        args: JSON.stringify(input.args),
        env: JSON.stringify(input.env),
        icon: input.icon,
        defaultModel: input.defaultModel,
        modelTemplate: input.modelTemplate,
        promptTemplate: input.promptTemplate,
        statusAdapter: input.statusAdapter,
        usageAdapter: input.usageAdapter,
        provider: input.provider,
        resolvedPath: resolved.resolvedPath,
        detectedVersion: resolved.detectedVersion,
      });
    const saved = this.get(input.id);
    if (!saved) throw new Error('profile was not saved');
    return saved;
  }

  // Deletes a profile. When projects or workspaces use it, a replacement must be given; they are moved first.
  remove(id: string, replacementId?: string): void {
    const users = this.references.usedBy(id);
    if (users.length > 0) {
      if (!replacementId) throw new Error('Choose a replacement profile before deleting this one.');
      if (replacementId === id || this.get(replacementId) === null) {
        throw new Error('The replacement must be another existing profile.');
      }
      this.references.reassign(id, replacementId);
    }
    this.db.prepare('DELETE FROM harness_profiles WHERE id = ?').run(id);
    this.ensureDefault();
  }

  // Makes one profile the default; the previous default is cleared in the same transaction.
  setDefault(id: string): void {
    if (this.get(id) === null) throw new Error('The default must be an existing profile.');
    this.db.transaction(() => {
      this.db.prepare('UPDATE harness_profiles SET is_default = 0 WHERE is_default = 1').run();
      this.db.prepare('UPDATE harness_profiles SET is_default = 1 WHERE id = ?').run(id);
    })();
  }

  // When no profile is the default (none was set, or the default was removed), Claude Code is, or else the first profile.
  ensureDefault(): void {
    const has = this.db.prepare('SELECT 1 FROM harness_profiles WHERE is_default = 1').get();
    if (has !== undefined) return;
    const claude = this.get(builtInId('claude-code'));
    const first = claude ?? this.list()[0];
    if (first) this.setDefault(first.id);
  }
}
