import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cursorHookCommand, CURSOR_HOOK_EVENTS } from '../../src/main/status/cursorHooks';
import { applyCursorRemoval, offerCursorRemoval } from '../../src/main/status/cursorHooksFile';
import { cursorDirectoriesOf, type ProjectArchiveDeps } from '../../src/main/projects/archiveProjectIpc';

let dir: string;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seh-cursor-rm-'));
  fs.mkdirSync(path.join(dir, '.cursor'));
});

afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

function writeHooks(content: unknown): string {
  const file = path.join(dir, '.cursor', 'hooks.json');
  fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  return file;
}

describe('remove the app entries from hooks.json (014 step 5, 010 D11)', () => {
  it('a file with app entries and a foreign entry: the app entries go, the foreign entry stays byte for byte', () => {
    const foreign = { command: 'my-own-hook' };
    const hooks: Record<string, unknown[]> = {};
    for (const e of CURSOR_HOOK_EVENTS) hooks[e] = [{ command: cursorHookCommand(e) }];
    hooks.stop = [foreign, { command: cursorHookCommand('stop') }];
    const file = writeHooks({ version: 1, hooks });
    const offer = offerCursorRemoval(dir);
    expect(offer.kind).toBe('plan');
    expect(applyCursorRemoval(dir)).toEqual({ ok: true });
    const after = JSON.parse(fs.readFileSync(file, 'utf8')) as { hooks: Record<string, unknown[]> };
    expect(after.hooks.stop).toEqual([foreign]);
    expect(after.hooks.sessionStart).toBeUndefined();
    expect(offerCursorRemoval(dir).kind).toBe('none');
  });

  it('a file without app entries, or no file, is left alone', () => {
    expect(offerCursorRemoval(dir).kind).toBe('none');
    const file = writeHooks({ version: 1, hooks: { stop: [{ command: 'other' }] } });
    const before = fs.readFileSync(file, 'utf8');
    expect(applyCursorRemoval(dir)).toEqual({ ok: true });
    expect(fs.readFileSync(file, 'utf8')).toBe(before);
  });

  it('a file that is not valid JSON is reported and not changed', () => {
    const file = writeHooks('{ "hooks": {,');
    const offer = offerCursorRemoval(dir);
    expect(offer.kind).toBe('error');
    const result = applyCursorRemoval(dir);
    expect(result.ok).toBe(false);
    expect(fs.readFileSync(file, 'utf8')).toBe('{ "hooks": {,');
  });
});

describe('folders to check at project delete (014 step 1)', () => {
  function deps(over: Partial<{ profileOf: Record<string, string> }>): ProjectArchiveDeps {
    const profileOf = over.profileOf ?? {};
    return {
      db: undefined as never,
      projects: {
        archiveWorkspace: () => true,
        getProject: (id: string) => (id === 'p' ? ({ id: 'p', name: 'P', harnessProfileId: 'pr', directory: '/proj' } as never) : null),
        findProject: (id: string) => (id === 'p' ? ({ id: 'p', name: 'P', harnessProfileId: 'pr', directory: '/proj' } as never) : null),
        listWorkspaces: () => [
          { id: 'w1', harnessProfileId: 'cursor', directory: null } as never,
          { id: 'w2', harnessProfileId: 'claude', directory: '/w2' } as never,
        ],
        listAllWorkspaces: () => [
          { id: 'w1', harnessProfileId: 'cursor', directory: null } as never,
          { id: 'w2', harnessProfileId: 'claude', directory: '/w2' } as never,
        ],
      },
      sessionsOf: () => [],
      flow: {} as never,
      profileBuiltIn: (id: string) => profileOf[id] ?? null,
      now: () => '',
    };
  }

  it('lists the project folder of a Cursor workspace, and not a folder of another harness', () => {
    expect(cursorDirectoriesOf(deps({ profileOf: { cursor: 'cursor-agent', claude: 'claude-code' } }), 'p')).toEqual(['/proj']);
  });

  it('no Cursor profile anywhere gives an empty list', () => {
    expect(cursorDirectoriesOf(deps({ profileOf: {} }), 'p')).toEqual([]);
  });
});
