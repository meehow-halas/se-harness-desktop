import { describe, expect, it } from 'vitest';
import {
  effectiveSessionLimit,
  globalSessionLimit,
  isSessionLimitKey,
  isValidSessionLimit,
  overrideSessionLimit,
  projectSessionLimitKey,
  SESSION_LIMIT_GLOBAL_KEY,
  sessionLimitSaveError,
  workspaceSessionLimitKey,
} from '../../src/shared/sessionLimit';

describe('session limit validation (045)', () => {
  it('accepts whole numbers from 0 to 100 and rejects everything else', () => {
    for (const ok of [0, 1, 30, 99, 100]) expect(isValidSessionLimit(ok)).toBe(true);
    for (const bad of [-1, 101, 2.5, Number.NaN, Number.POSITIVE_INFINITY, '30', null, undefined, true]) {
      expect(isValidSessionLimit(bad)).toBe(false);
    }
  });

  it('the global value falls back to 30 when nothing valid is stored', () => {
    expect(globalSessionLimit(undefined)).toBe(30);
    expect(globalSessionLimit(-5)).toBe(30);
    expect(globalSessionLimit(101)).toBe(30);
    expect(globalSessionLimit(7)).toBe(7);
    expect(globalSessionLimit(0)).toBe(0);
  });

  it('an override is null (inherit) unless it is a valid value; 0 is a real override', () => {
    expect(overrideSessionLimit(null)).toBeNull();
    expect(overrideSessionLimit(undefined)).toBeNull();
    expect(overrideSessionLimit(150)).toBeNull();
    expect(overrideSessionLimit(0)).toBe(0);
    expect(overrideSessionLimit(12)).toBe(12);
  });
});

describe('effective session limit (045)', () => {
  it('workspace override beats project override, which beats global', () => {
    expect(effectiveSessionLimit({ workspace: 5, project: 10, global: 30 })).toEqual({ value: 5, source: 'workspace' });
    expect(effectiveSessionLimit({ workspace: null, project: 10, global: 30 })).toEqual({ value: 10, source: 'project' });
    expect(effectiveSessionLimit({ workspace: null, project: null, global: 42 })).toEqual({ value: 42, source: 'global' });
  });

  it('clearing a workspace override returns to the project value; clearing both returns to global', () => {
    expect(effectiveSessionLimit({ workspace: null, project: 8, global: 30 }).value).toBe(8);
    expect(effectiveSessionLimit({ workspace: null, project: null, global: 30 })).toEqual({ value: 30, source: 'global' });
  });

  it('a project override of 0 (no limit) still beats the global value', () => {
    expect(effectiveSessionLimit({ workspace: null, project: 0, global: 30 })).toEqual({ value: 0, source: 'project' });
  });

  it('a workspace override of 0 beats a project override', () => {
    expect(effectiveSessionLimit({ workspace: 0, project: 4, global: 30 })).toEqual({ value: 0, source: 'workspace' });
  });
});

describe('session limit save check (045)', () => {
  it('refuses an out-of-range or non-integer global value', () => {
    expect(sessionLimitSaveError(SESSION_LIMIT_GLOBAL_KEY, -1)).not.toBeNull();
    expect(sessionLimitSaveError(SESSION_LIMIT_GLOBAL_KEY, 101)).not.toBeNull();
    expect(sessionLimitSaveError(SESSION_LIMIT_GLOBAL_KEY, 2.5)).not.toBeNull();
    expect(sessionLimitSaveError(SESSION_LIMIT_GLOBAL_KEY, null)).not.toBeNull();
    expect(sessionLimitSaveError(SESSION_LIMIT_GLOBAL_KEY, 100)).toBeNull();
    expect(sessionLimitSaveError(SESSION_LIMIT_GLOBAL_KEY, 0)).toBeNull();
  });

  it('an override accepts a valid value or null (inherit), and refuses anything else', () => {
    const key = workspaceSessionLimitKey('w-9');
    expect(sessionLimitSaveError(key, null)).toBeNull();
    expect(sessionLimitSaveError(key, 0)).toBeNull();
    expect(sessionLimitSaveError(projectSessionLimitKey('p-1'), 100)).toBeNull();
    expect(sessionLimitSaveError(key, 100.5)).not.toBeNull();
    expect(sessionLimitSaveError(key, 'ten')).not.toBeNull();
    expect(sessionLimitSaveError(projectSessionLimitKey('p-1'), -3)).not.toBeNull();
  });
});

describe('session limit setting keys (045)', () => {
  it('keys are scoped by project and workspace id, and only this feature owns them', () => {
    expect(projectSessionLimitKey('p-1')).toBe('sessionLimit.project.p-1');
    expect(workspaceSessionLimitKey('w-9')).toBe('sessionLimit.workspace.w-9');
    expect(isSessionLimitKey('sessionLimit.global')).toBe(true);
    expect(isSessionLimitKey(projectSessionLimitKey('p-1'))).toBe(true);
    expect(isSessionLimitKey(workspaceSessionLimitKey('w-9'))).toBe(true);
    expect(isSessionLimitKey('orchestration.maxChildren')).toBe(false);
  });
});
