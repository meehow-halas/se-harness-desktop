import { describe, expect, it } from 'vitest';
import { smokeOutputPassed } from '../../scripts/lib/packaged-checks.mjs';

// The line the packed app prints (src/main/main.ts), with the parts given by the test.
function line(ok: boolean, pty: boolean, sqlite: boolean): string {
  return JSON.stringify({ packagingSmoke: { ok, pty: { ok: pty }, sqlite: { ok: sqlite } } });
}

describe('smokeOutputPassed (064 R6: PTY and better-sqlite3 both required)', () => {
  it('passes when the result and both parts are ok, among other output lines', () => {
    expect(smokeOutputPassed(`Gtk warning\n${line(true, true, true)}\n`)).toBe(true);
  });

  it('fails when the PTY part fails, even though better-sqlite3 is ok', () => {
    expect(smokeOutputPassed(`${line(false, false, true)}\n`)).toBe(false);
  });

  it('fails when the better-sqlite3 part fails, even though the PTY is ok', () => {
    expect(smokeOutputPassed(`${line(false, true, false)}\n`)).toBe(false);
  });

  it('fails when the overall ok is false while both parts report ok', () => {
    expect(smokeOutputPassed(`${line(false, true, true)}\n`)).toBe(false);
  });

  it('fails when the result line is missing', () => {
    expect(smokeOutputPassed('smoke output without the result line\n')).toBe(false);
  });
});
