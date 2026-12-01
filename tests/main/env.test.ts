import { beforeEach, describe, expect, it } from 'vitest';
import { FALLBACK_LANG, getSessionEnv, importLoginShellEnv } from '../../src/main/env';

// Each test resets the module-level session env by importing a fresh copy is not needed:
// every call to importLoginShellEnv overwrites it.

describe('importLoginShellEnv', () => {
  let target: NodeJS.ProcessEnv;

  beforeEach(() => {
    target = { HOME: '/Users/tester', PATH: '/usr/bin:/bin', LANG: undefined };
  });

  it('imports PATH and LC_* from the login shell and nothing else', async () => {
    await importLoginShellEnv(
      async () => ({ PATH: '/opt/homebrew/bin:/usr/bin', LC_CTYPE: 'UTF-8', SECRET_TOKEN: 'nope', HOME: '/elsewhere' }),
      target,
    );
    expect(target.PATH).toBe('/opt/homebrew/bin:/usr/bin');
    expect(target.LC_CTYPE).toBe('UTF-8');
    expect(target.SECRET_TOKEN).toBeUndefined();
    expect(target.HOME).toBe('/Users/tester');
  });

  it('exposes LANG=en_US.UTF-8 to sessions when the login shell has no LANG', async () => {
    await importLoginShellEnv(async () => ({ PATH: '/usr/bin' }), target);
    expect(getSessionEnv().LANG).toBe(FALLBACK_LANG);
    expect(FALLBACK_LANG).toBe('en_US.UTF-8');
  });

  it('keeps the login shell LANG when one is present', async () => {
    await importLoginShellEnv(async () => ({ LANG: 'de_DE.UTF-8', PATH: '/usr/bin' }), target);
    expect(getSessionEnv().LANG).toBe('de_DE.UTF-8');
    expect(target.LANG).toBe('de_DE.UTF-8');
  });

  it('keeps the current environment and still gives sessions the fallback LANG when the shell fails', async () => {
    const before = { ...target };
    await importLoginShellEnv(async () => {
      throw new Error('shell exited 1');
    }, target);
    expect(target).toEqual(before);
    expect(getSessionEnv().LANG).toBe(FALLBACK_LANG);
  });

  it('session env is a copy: changing it does not change the next session env', async () => {
    await importLoginShellEnv(async () => ({ PATH: '/usr/bin' }), target);
    getSessionEnv().PATH = 'mutated';
    expect(getSessionEnv().PATH).toBe('/usr/bin');
  });
});
