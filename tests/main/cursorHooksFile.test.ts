import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cursorHookCommand } from '../../src/main/status/cursorHooks';
import { applyCursorHooks, cursorHooksPath, offerCursorHooks } from '../../src/main/status/cursorHooksFile';

// The file layer runs against a real temporary project folder; only the folder is faked.
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'cursor-hooks-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('Cursor hooks.json on disk (010 D1–D6)', () => {
  it('a folder without the file gets a new-file plan; apply writes it', () => {
    const offer = offerCursorHooks(dir);
    expect(offer.kind).toBe('plan');
    expect(applyCursorHooks(dir)).toEqual({ ok: true });
    const written = JSON.parse(readFileSync(cursorHooksPath(dir), 'utf8')) as { hooks: Record<string, unknown> };
    expect(written.hooks.stop).toEqual([{ command: cursorHookCommand('stop') }]);
    expect(offerCursorHooks(dir).kind).toBe('unchanged');
  });

  it('an existing file keeps its unrelated bytes when apply merges it', () => {
    mkdirSync(join(dir, '.cursor'));
    const original = '{\n  "hooks": {\n    "stop": [ {"command":"notify-me",   "timeout":5} ]\n  }\n}\n';
    writeFileSync(cursorHooksPath(dir), original);
    expect(applyCursorHooks(dir)).toEqual({ ok: true });
    const after = readFileSync(cursorHooksPath(dir), 'utf8');
    expect(after).toContain('{"command":"notify-me",   "timeout":5}');
    expect(after.startsWith('{\n  "hooks": {\n    "stop": [ {"command":"notify-me",   "timeout":5}')).toBe(true);
  });

  it('a file that is not valid JSON is an error offer and apply leaves it byte-identical', () => {
    mkdirSync(join(dir, '.cursor'));
    const broken = '{\n  "hooks": {,\n}\n';
    writeFileSync(cursorHooksPath(dir), broken);
    const offer = offerCursorHooks(dir);
    expect(offer).toMatchObject({ kind: 'error', line: 2 });
    const result = applyCursorHooks(dir);
    expect(result.ok).toBe(false);
    expect(readFileSync(cursorHooksPath(dir), 'utf8')).toBe(broken);
  });
});
