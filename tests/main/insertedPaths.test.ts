import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { insertedPathText, promptPathTexts, registerInsertedPathsIpc } from '../../src/main/sessions/insertedPaths';
import { IPC } from '../../src/shared/api';

// Real directories: "inside" is decided on real paths.
let base: string;
const at = (relative: string): string => path.join(base, relative);
const text = (directory: string | null, ...files: string[]): Promise<string> => insertedPathText('claude-code', directory, files);

beforeEach(() => {
  base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'seh-paths-')));
  for (const dir of ['repo/src', 'repo/.git/seh-worktrees/t/src', 'repo-old', 'wt/src']) fs.mkdirSync(at(dir), { recursive: true });
  for (const file of ['repo/src/a.ts', 'repo-old/a.ts', 'wt/src/a.ts', 'repo/.git/seh-worktrees/t/src/a.ts']) fs.writeFileSync(at(file), '');
});
afterEach(() => fs.rmSync(base, { recursive: true, force: true }));

describe('insertedPathText (105)', () => {
  it.each(['claude-code', 'omp'] as const)('is relative inside the directory %s works in, absolute outside', async (builtIn) => {
    expect(await insertedPathText(builtIn, at('repo'), [at('repo/src/a.ts')])).toBe('@src/a.ts ');
    expect(await insertedPathText(builtIn, at('repo'), [at('wt/src/a.ts')])).toBe(`@${at('wt/src/a.ts')} `);
    expect(await insertedPathText(builtIn, at('wt'), [at('wt/src/a.ts'), at('repo/src/a.ts')])).toBe(`@src/a.ts @${at('repo/src/a.ts')} `);
  });

  it('is absolute while the directory is unknown', async () => {
    expect(await text(null, at('repo/src/a.ts'))).toBe(`@${at('repo/src/a.ts')} `);
  });

  it('is absolute for a sibling whose name starts like the directory, for the directory itself and for its parent', async () => {
    expect(await text(at('repo'), at('repo-old/a.ts'), at('repo'), base)).toBe(`@${at('repo-old/a.ts')} @${at('repo')} @${base} `);
    expect(await text(at('repo'), `${at('repo')}/`)).toBe(`@"${at('repo')}/" `);
  });

  it('reaches a worktree inside the directory and a folder', async () => {
    expect(await text(at('repo'), at('repo/.git/seh-worktrees/t/src/a.ts'), at('repo/src'))).toBe('@.git/seh-worktrees/t/src/a.ts @src ');
  });

  it('compares real paths, whichever side goes through a link', async () => {
    fs.symlinkSync(at('repo'), at('link'));
    expect(await text(at('link'), at('repo/src/a.ts'))).toBe('@src/a.ts ');
    expect(await text(at('repo'), at('link/src/a.ts'))).toBe('@src/a.ts ');
    expect(await text(at('repo'), at('link'))).toBe(`@${at('link')} `);
  });

  it('names a linked file by its own name', async () => {
    fs.symlinkSync(at('wt/src/a.ts'), at('repo/linked.ts'));
    expect(await text(at('repo'), at('repo/linked.ts'))).toBe('@linked.ts ');
  });

  it('is absolute when the directory or the folder of the file is gone', async () => {
    expect(await text(at('gone'), at('gone/a.ts'))).toBe(`@${at('gone/a.ts')} `);
    expect(await text(at('repo'), at('repo/gone/a.ts'))).toBe(`@${at('repo/gone/a.ts')} `);
  });

  it.each([null, 'cursor-agent'] as const)('keeps shell paths for the harness kind %s', async (builtIn) => {
    expect(await insertedPathText(builtIn, '/repo', ['/repo/src/a.ts', '/repo/a b.md'])).toBe("/repo/src/a.ts '/repo/a b.md' ");
  });
});

describe('the insertedPathText request (105)', () => {
  function handler(): (...args: unknown[]) => Promise<string> {
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
    registerInsertedPathsIpc(
      { handle: (channel, listener) => void handlers.set(channel, listener) },
      {
        builtInOf: (id) => {
          if (id === 'gone') throw new Error('Session gone does not exist');
          return id === 'custom' ? null : 'omp';
        },
        directoryOf: (id) => (id === 'in-wt' ? at('wt') : id === 'in-repo' ? at('repo') : null),
        startDirectoryOf: () => null,
      },
    );
    return async (...args) => (await handlers.get(IPC.sessionInsertedPathText)?.({}, ...args)) as string;
  }

  it('uses the harness and the directory of the session it is asked for', async () => {
    const ask = handler();
    const file = at('wt/src/a.ts');
    expect(await ask('in-wt', [file])).toBe('@src/a.ts ');
    expect(await ask('in-repo', [file])).toBe(`@${file} `);
    expect(await ask('new', [file])).toBe(`@${file} `);
    expect(await ask('custom', [file])).toBe(`${file} `);
  });

  it('refuses an unknown session and anything but absolute paths', async () => {
    const ask = handler();
    await expect(ask('gone', ['/a'])).rejects.toThrow('does not exist');
    for (const paths of [[], ['a.ts'], [7], '/a', undefined]) await expect(ask('new', paths)).rejects.toThrow('absolute paths');
    await expect(ask('', ['/a'])).rejects.toThrow('session id');
  });
});

describe('paths of a plain prompt (109)', () => {
  it('are relative inside the harness directory, also for a file and folder not there yet, else absolute and unquoted', async () => {
    const files = [at('wt/src/a.ts'), at('wt/docs/new/001 a.log.md'), at('repo/x.md')];
    expect(await promptPathTexts(at('wt'), files)).toEqual(['src/a.ts', 'docs/new/001 a.log.md', files[2]]);
    expect(await promptPathTexts(null, files)).toEqual(files);
  });

  it('use the directory the session started in while its harness has reported none', async () => {
    const handlers = new Map<string, (event: unknown, ...args: unknown[]) => unknown>();
    registerInsertedPathsIpc(
      { handle: (channel, listener) => void handlers.set(channel, listener) },
      { builtInOf: () => 'omp', directoryOf: () => null, startDirectoryOf: () => at('wt') },
    );
    expect(await handlers.get(IPC.sessionPromptPaths)?.({}, 'new', [at('wt/src/a.ts')])).toEqual(['src/a.ts']);
  });
});
