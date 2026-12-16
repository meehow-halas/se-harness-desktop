import { describe, expect, it } from 'vitest';
import { inheritedLabel, parseLimitText, planLimitSave } from '../../src/renderer/projects/sessionLimitView';

describe('session limit text (045)', () => {
  it('reads whole numbers 0 to 100, an empty box, and refuses everything else', () => {
    expect(parseLimitText('0')).toEqual({ kind: 'value', value: 0 });
    expect(parseLimitText(' 100 ')).toEqual({ kind: 'value', value: 100 });
    expect(parseLimitText('')).toEqual({ kind: 'empty' });
    expect(parseLimitText('   ')).toEqual({ kind: 'empty' });
    for (const bad of ['101', '-1', '2.5', '1e2', 'ten', '3 0']) {
      expect(parseLimitText(bad)).toEqual({ kind: 'invalid' });
    }
  });

  it('an invalid value saves nothing; the same value saves nothing; a new value is saved', () => {
    expect(planLimitSave('150', 30)).toEqual({ kind: 'invalid' });
    expect(planLimitSave('30', 30)).toEqual({ kind: 'same' });
    expect(planLimitSave('', 30)).toEqual({ kind: 'same' });
    expect(planLimitSave('0', 30)).toEqual({ kind: 'save', value: 0 });
    expect(planLimitSave('12', null)).toEqual({ kind: 'save', value: 12 });
  });

  it('the inherited line names the real source, project or global', () => {
    expect(inheritedLabel('project', 8)).toBe('Inherited from project: 8');
    expect(inheritedLabel('global', 30)).toBe('Inherited from global: 30');
  });
});
