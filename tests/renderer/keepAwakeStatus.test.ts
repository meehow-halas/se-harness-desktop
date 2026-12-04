import { describe, expect, it } from 'vitest';
import { keepAwakeStatusText } from '../../src/renderer/settings/GeneralView';

// The status line under "Keep the system awake while agents are working" (007).
describe('keep-awake status line (007)', () => {
  it('shows nothing while the setting is off, whatever the assertion says', () => {
    expect(keepAwakeStatusText(false, 'active')).toBe('');
    expect(keepAwakeStatusText(false, 'failed')).toBe('');
  });

  it('says the system is kept awake while the assertion is held', () => {
    expect(keepAwakeStatusText(true, 'active')).toBe('Currently keeping the system awake.');
  });

  it('says nothing is active when the setting is on and no session is working', () => {
    expect(keepAwakeStatusText(true, 'idle')).toBe('Not active: no session is working.');
  });

  it('says the system could not be kept awake when the assertion cannot start', () => {
    expect(keepAwakeStatusText(true, 'failed')).toBe('Could not keep the system awake.');
  });
});
