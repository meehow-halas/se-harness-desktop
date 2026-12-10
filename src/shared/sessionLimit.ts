// Session limit per workspace (045). Shared by the main process and the window.
// Settings keys live in the app's key-value settings table: the global value, and one override per project and per workspace.
// An override that is absent or null means "inherit".

export const SESSION_LIMIT_DEFAULT = 30;
export const SESSION_LIMIT_MIN = 0;
export const SESSION_LIMIT_MAX = 100;
export const SESSION_LIMIT_GLOBAL_KEY = 'sessionLimit.global';

export function projectSessionLimitKey(projectId: string): string {
  return `sessionLimit.project.${projectId}`;
}

export function workspaceSessionLimitKey(workspaceId: string): string {
  return `sessionLimit.workspace.${workspaceId}`;
}

// True for every key this feature owns, so the main-process save can validate them.
export function isSessionLimitKey(key: string): boolean {
  return key === SESSION_LIMIT_GLOBAL_KEY || key.startsWith('sessionLimit.project.') || key.startsWith('sessionLimit.workspace.');
}

// A limit is a whole number from 0 to 100. 0 means no limit.
export function isValidSessionLimit(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= SESSION_LIMIT_MIN && value <= SESSION_LIMIT_MAX;
}

// The reason a save of a session-limit setting is refused, or null when it may be saved.
// The global value must be a valid limit; an override is a valid limit or null (clear = inherit).
export function sessionLimitSaveError(key: string, value: unknown): string | null {
  if (key === SESSION_LIMIT_GLOBAL_KEY) {
    return isValidSessionLimit(value) ? null : 'The session limit must be a whole number from 0 to 100.';
  }
  return value === null || isValidSessionLimit(value) ? null : 'The session limit must be a whole number from 0 to 100, or inherited.';
}

// The global value the app uses: a stored valid value, otherwise the default.
export function globalSessionLimit(stored: unknown): number {
  return isValidSessionLimit(stored) ? stored : SESSION_LIMIT_DEFAULT;
}

// An override the app uses: a valid value, or null when none is set (absent, null or invalid).
export function overrideSessionLimit(stored: unknown): number | null {
  return isValidSessionLimit(stored) ? stored : null;
}

export type SessionLimitSource = 'workspace' | 'project' | 'global';

export interface EffectiveSessionLimit {
  value: number;
  source: SessionLimitSource;
}

// Effective limit = workspace override, else project override, else global (045).
export function effectiveSessionLimit(input: {
  workspace: unknown;
  project: unknown;
  global: unknown;
}): EffectiveSessionLimit {
  const workspace = overrideSessionLimit(input.workspace);
  if (workspace !== null) return { value: workspace, source: 'workspace' };
  const project = overrideSessionLimit(input.project);
  if (project !== null) return { value: project, source: 'project' };
  return { value: globalSessionLimit(input.global), source: 'global' };
}
