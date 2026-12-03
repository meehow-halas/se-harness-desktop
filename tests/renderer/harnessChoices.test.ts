import { describe, expect, it } from 'vitest';
import { defaultNewSessionHarness, selectableHarnesses } from '../../src/renderer/harnessChoices';
import type { HarnessProfileDto } from '../../src/shared/api';

// Cursor Agent (WiP) is not offered in the harness pickers; a profile already selected stays listed.

function profile(id: string, builtIn: HarnessProfileDto['builtIn']): HarnessProfileDto {
  return { id, name: id, builtIn } as HarnessProfileDto;
}

const profiles = [
  profile('builtin-omp', 'omp'),
  profile('builtin-claude-code', 'claude-code'),
  profile('builtin-cursor-agent', 'cursor-agent'),
  profile('custom-1', null),
];

describe('selectableHarnesses', () => {
  it('hides the Cursor Agent profile when it is not the current choice', () => {
    const ids = selectableHarnesses(profiles, 'builtin-omp').map((p) => p.id);
    expect(ids).toEqual(['builtin-omp', 'builtin-claude-code', 'custom-1']);
  });

  it('keeps the Cursor Agent profile when it is the current choice', () => {
    const ids = selectableHarnesses(profiles, 'builtin-cursor-agent').map((p) => p.id);
    expect(ids).toEqual(['builtin-omp', 'builtin-claude-code', 'builtin-cursor-agent', 'custom-1']);
  });

  it('keeps a custom profile that is not built-in', () => {
    const ids = selectableHarnesses(profiles, '').map((p) => p.id);
    expect(ids).toContain('custom-1');
  });
});

describe('defaultNewSessionHarness', () => {
  it('keeps the workspace harness when it is offered', () => {
    expect(defaultNewSessionHarness(profiles, 'custom-1')).toBe('custom-1');
  });

  it('starts a Cursor Agent workspace on the first offered harness, never on Cursor Agent', () => {
    expect(defaultNewSessionHarness(profiles, 'builtin-cursor-agent')).toBe('builtin-omp');
  });
});
