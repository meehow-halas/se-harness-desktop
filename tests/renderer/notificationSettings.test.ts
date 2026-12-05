import { describe, expect, it } from 'vitest';
import { ALL_OFF, allOffText, testResultText } from '../../src/renderer/settings/NotificationSettings';

describe('Settings > Notifications texts (012)', () => {
  it('says all notifications are off only with all three off', () => {
    expect(allOffText({ needs_input: false, idle: false, error: false })).toBe(ALL_OFF);
    expect(allOffText({ needs_input: false, idle: true, error: false })).toBe('');
  });

  it('reports the test result', () => {
    expect(testResultText({ ok: true })).toBe('Test notification sent.');
    expect(testResultText({ ok: false, message: 'nope' })).toBe('nope');
  });
});
