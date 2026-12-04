import { describe, expect, it } from 'vitest';
import { validateSessionName } from '../../src/renderer/sessions/SessionDialogs';

// D21: a blank name (empty or only spaces) is refused with the inline message; any other name is accepted.
describe('validateSessionName', () => {
  it.each([
    ['', 'Enter a session name.'],
    ['   ', 'Enter a session name.'],
    ['\t \n', 'Enter a session name.'],
  ])('refuses %j', (name, message) => {
    expect(validateSessionName(name)).toBe(message);
  });

  it.each(['Review', '  padded  ', 'a'])('accepts %j', (name) => {
    expect(validateSessionName(name)).toBeNull();
  });
});
