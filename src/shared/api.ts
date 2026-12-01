// Shared between main, preload and renderer. Channel names and the bridge shape live here only.

export const IPC = {
  ping: 'app:ping',
  uiStateGet: 'ui-state:get',
  uiStateSet: 'ui-state:set',
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
  harnessList: 'harness:list',
  harnessSave: 'harness:save',
  harnessRemove: 'harness:remove',
  harnessRestore: 'harness:restore',
  harnessTmux: 'harness:tmux',
} as const;

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

export interface KeyValueApi {
  get(key: string, fallback?: JsonValue): Promise<JsonValue | undefined>;
  set(key: string, value: JsonValue): Promise<void>;
}

export interface SehApi {
  ping(): Promise<string>;
  uiState: KeyValueApi;
  settings: KeyValueApi;
  harness: HarnessApi;
}

// Harness profiles (003). Plain data across the bridge; the renderer never sees main-process objects.
export type HarnessBuiltIn = 'omp' | 'claude-code' | 'cursor-agent';

export interface HarnessStatusDto {
  level: 'ready' | 'warning' | 'unavailable';
  reason?: string;
}

export interface HarnessProfileDto {
  id: string;
  name: string;
  builtIn: HarnessBuiltIn | null;
  command: string;
  args: string[];
  env: Record<string, string>;
  icon: string;
  defaultModel: string | null;
  modelTemplate: string;
  promptTemplate: string;
  usageAdapter: string;
  provider: string | null;
  resolvedPath: string | null;
  detectedVersion: string | null;
  status: HarnessStatusDto;
}

export interface HarnessProfileInput {
  id?: string;
  name: string;
  builtIn: HarnessBuiltIn | null;
  command: string;
  args: string[];
  env: Record<string, string>;
  icon: string;
  defaultModel: string | null;
  modelTemplate: string;
  promptTemplate: string;
  usageAdapter: string;
  provider: string | null;
}

export type TmuxStatusDto = { allowed: true; version: string } | { allowed: false; reason: string; command: string };

export interface HarnessApi {
  list(): Promise<HarnessProfileDto[]>;
  save(input: HarnessProfileInput): Promise<HarnessProfileDto>;
  remove(id: string, replacementId?: string): Promise<void>;
  restoreBuiltIns(): Promise<HarnessProfileDto[]>;
  tmux(): Promise<TmuxStatusDto>;
}
