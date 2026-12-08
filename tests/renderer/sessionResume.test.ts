import { describe, expect, it } from 'vitest';
import type { SessionDto, SessionStatusDto } from '../../src/shared/api';
import { plainResumeReason, resumesOnOpen } from '../../src/renderer/sessions/useSessionResume';
import { menuActionsFor, openViewActionsFor } from '../../src/renderer/sessions/sessionMenu';

// 036: lost and exited sessions resume on open; a killed one only by the Resume action; running and archived never.
function session(status: SessionStatusDto, resumable: boolean): SessionDto {
  return {
    id: 's1',
    workspaceId: 'w1',
    harnessProfileId: 'p1',
    name: 'Claude 1',
    status,
    exitCode: null,
    createdAt: 'now',
    endedAt: null,
    resumable,
  };
}

describe('resume on open', () => {
  it.each([
    ['lost', true, true],
    ['exited', true, true],
    ['killed', true, false],
    ['running', true, false],
    ['lost', false, false],
    ['exited', false, false],
  ] as const)('status %s, resumable %s: auto %s', (status, resumable, expected) => {
    expect(resumesOnOpen(session(status, resumable))).toBe(expected);
  });
});

describe('failure reason', () => {
  it('drops the IPC wrapper and keeps the main-process reason', () => {
    const wrapped = "Error invoking remote method 'sessions:resume': Error: The session directory does not exist: /x/gone";
    expect(plainResumeReason(wrapped)).toBe('The session directory does not exist: /x/gone');
  });

  it('leaves a plain reason unchanged', () => {
    expect(plainResumeReason('This session is still running.')).toBe('This session is still running.');
  });
});

describe('Resume menu item', () => {
  it('is offered only for a killed, resumable session', () => {
    expect(menuActionsFor('killed', 0, true)).toContain('resume');
    expect(openViewActionsFor('killed', 0, true)).toContain('resume');
    expect(menuActionsFor('killed', 0, false)).not.toContain('resume');
    expect(menuActionsFor('lost', 0, true)).not.toContain('resume');
    expect(menuActionsFor('exited', 0, true)).not.toContain('resume');
    expect(menuActionsFor('running', 0, true)).not.toContain('resume');
  });
});
