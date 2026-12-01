// Shared between main, preload and renderer. Channel names and the bridge shape live here only.

export const IPC = {
  ping: 'app:ping',
  uiStateGet: 'ui-state:get',
  uiStateSet: 'ui-state:set',
  settingsGet: 'settings:get',
  settingsSet: 'settings:set',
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
}
