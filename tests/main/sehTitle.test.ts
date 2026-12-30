import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { IpcHandleTarget } from '../../src/main/ipc';
import { registerSehTasksIpc } from '../../src/main/seh/ipc';
import { frontmatter } from '../../src/main/seh/sehProject';
import { retitled } from '../../src/main/seh/sehTitle';
import { IPC } from '../../src/shared/api';
import { git, sehDirectory, tempDir, write } from './sehFixtures';

// 128: changing a title, over the real main-process handlers and real files.
let root: string;
let handlers: Map<string, (event: unknown, ...args: unknown[]) => unknown>;
const scope = { kind: 'workspace', id: 'w1' };

beforeEach(() => {
  root = tempDir();
  handlers = new Map();
  const ipc: IpcHandleTarget = { handle: (channel, listener) => void handlers.set(channel, listener) };
  registerSehTasksIpc(ipc, { rootFor: () => root, sessionsOf: () => [], workspacesOf: () => [], send: () => undefined });
  write(root, 'harness.config.json', {});
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

const abs = (rel: string): string => path.join(root, rel);
const bytes = (file: string): Buffer => fs.readFileSync(file);
const read = async (file: string): Promise<unknown> => handlers.get(IPC.sehTasksReadTitle)?.(undefined, scope, file);
const save = async (file: string, from: string, to: string): Promise<unknown> => handlers.get(IPC.sehTasksWriteTitle)?.(undefined, scope, file, from, to);
const SPEC = 'docs/features/001-a.feature.md';

const rewritten = (text: string, title: string): string => {
  const result = retitled(text, title);
  if (!result.ok) throw new Error(result.refusal);
  return result.text;
};

describe('the text of a retitled file', () => {
  it('changes the title and a heading that repeats it, and no other byte', () => {
    for (const eol of ['\n', '\r\n']) {
      for (const bom of ['', '\uFEFF']) {
        const file = (title: string, heading: string): string =>
          bom + ['---', 'id: 001-a', `title: ${title}   # keep`, 'status: todo', '---', '', '```', '# Old', '```', `# ${heading}`, '', '# Old', ''].join(eol);
        expect(rewritten(file('Old', 'Old'), 'New')).toBe(file('New', 'New'));
        expect(rewritten(file('"Old"', 'Old'), 'New')).toBe(file('"New"', 'New'));
        expect(rewritten(file("'Old'", 'Different'), 'New')).toBe(file("'New'", 'Different'));
      }
    }
  });

  it('writes any one-line text so that it reads back exactly, quoted where YAML needs it', () => {
    const titles = ['a: b', 'a #b', `it's "x"`, 'back\\slash', '[WIP] x', '- x', '@x', '123', 'true', 'null', 'Zażółć gęślą', 'ends:', '{x}', '*x', 'x # #'];
    for (const title of titles) {
      for (const old of ['Old', "'Old'", '"Old"']) {
        const next = rewritten(`---\ntitle: ${old}\n---\n\n# Old\n`, title);
        expect(frontmatter(next, 'title')).toBe(title);
        // Never a bare value that a YAML reader takes for something else.
        const written = /^title: (.*)$/m.exec(next)?.[1] ?? '';
        if (/^[^\p{L}]|: |:$| #|^(true|null)$/u.test(title)) expect(written).toMatch(/^['"]/);
      }
    }
    expect(rewritten('---\ntitle: Old\n---\n# Old\n', 'x #')).toBe("---\ntitle: 'x #'\n---\n# x # #\n");
  });

  it('adds a missing title line or front matter and keeps the rest', () => {
    expect(rewritten('---\r\nid: a\r\n---\r\n# Head\r\n', 'New')).toBe('---\r\ntitle: New\r\nid: a\r\n---\r\n# Head\r\n');
    expect(rewritten('\uFEFF# Head\r\ntext', 'New')).toBe('\uFEFF---\r\ntitle: New\r\n---\r\n# Head\r\ntext');
    expect(rewritten('---\n---\nbody\n', 'New')).toBe('---\ntitle: New\n---\nbody\n');
    expect(rewritten('---\ntitle:\nid: a\n---\n', 'New')).toBe('---\ntitle: New\nid: a\n---\n');
    expect(rewritten('---\ntitle: # c\n---\n', 'New')).toBe('---\ntitle: New # c\n---\n');
    expect(rewritten('---\ntitle: Old\n---\nOld\n===\n', 'New')).toBe('---\ntitle: New\n---\nNew\n===\n');
  });

  it('refuses front matter that is not closed and a title over several lines', () => {
    expect(retitled('---\ntitle: Old\n', 'New')).toEqual({ ok: false, refusal: 'front-matter-open' });
    for (const value of ['|\n  Old', '>-\n  Old', '"Old\n  more"', 'Old\n  more', 'Old\n\n  more', '\n  Old']) {
      expect(retitled(`---\ntitle: ${value}\n---\n`, 'New')).toEqual({ ok: false, refusal: 'multi-line' });
    }
  });
});

describe('writing a title', () => {
  const text = '---\ntitle: Old\nstatus: todo\n---\n\n# Old\n';

  it('writes the listed spec and backlog item, keeping the mode', async () => {
    for (const rel of [SPEC, 'docs/backlog/idea.md']) {
      write(root, rel, text);
      fs.chmodSync(abs(rel), 0o640);
      expect(await read(abs(rel))).toEqual({ ok: true, title: 'Old' });
      expect(await save(abs(rel), 'Old', '  New\r\ntitle  ')).toEqual({ status: 'written' });
      expect(bytes(abs(rel)).toString()).toBe(text.replace(/Old/g, 'New title'));
      expect(fs.statSync(abs(rel)).mode & 0o7777).toBe(0o640);
      expect(fs.readdirSync(path.dirname(abs(rel)))).toEqual([path.basename(rel)]);
    }
  });

  it('writes the worktree copy of a task read from there, not the checkout, and commits nothing', async () => {
    git(root, 'init', '-q', '-b', 'main');
    write(root, SPEC, text);
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'init');
    const tree = path.join(root, '.git/seh-worktrees/001-a');
    git(root, 'worktree', 'add', '-q', '-b', '001-a', tree);
    const head = git(tree, 'rev-parse', 'HEAD');
    expect(await save(path.join(tree, SPEC), 'Old', 'New')).toEqual({ status: 'written' });
    expect(fs.readFileSync(path.join(tree, SPEC), 'utf8')).toContain('title: New');
    expect(bytes(abs(SPEC)).toString()).toBe(text);
    expect(git(tree, 'rev-parse', 'HEAD')).toBe(head);
  });

  it('writes the shared and a project item of a seh directory', async () => {
    fs.rmSync(abs('harness.config.json'));
    sehDirectory(root, false);
    for (const rel of ['docs/backlog/shared.md', 'app/docs/backlog/own.md']) {
      write(root, rel, text);
      expect(await save(abs(rel), 'Old', 'New')).toEqual({ status: 'written' });
      expect(bytes(abs(rel)).toString()).toContain('title: New');
    }
  });

  it('writes nothing for a stale, unchanged or empty title; a change elsewhere is kept', async () => {
    write(root, SPEC, text);
    write(root, SPEC, text.replace('title: Old', 'title: Theirs'));
    const theirs = bytes(abs(SPEC));
    expect(await save(abs(SPEC), 'Old', 'Mine')).toEqual({ status: 'stale', title: 'Theirs' });
    expect(await save(abs(SPEC), 'Theirs', 'Theirs')).toEqual({ status: 'unchanged' });
    expect(await save(abs(SPEC), 'Theirs', ' \n ')).toEqual({ status: 'refused', refusal: 'empty' });
    expect(bytes(abs(SPEC))).toEqual(theirs);
    write(root, SPEC, `${text}more\n`);
    expect(await save(abs(SPEC), 'Old', 'Mine')).toEqual({ status: 'written' });
    expect(bytes(abs(SPEC)).toString()).toBe(`${text.replace(/Old/g, 'Mine')}more\n`);
  });

  it('leaves a refused file as it is and says why', async () => {
    write(root, SPEC, text);
    const cases: [Buffer, string][] = [
      [Buffer.from('---\ntitle: Old\n'), 'front-matter-open'],
      [Buffer.from('---\ntitle: |\n  Old\n---\n'), 'multi-line'],
      [Buffer.from([0x2d, 0xff, 0xfe]), 'not-text'],
      [Buffer.from('x'.repeat(1024 * 1024 + 1)), 'too-large'],
    ];
    for (const [content, refusal] of cases) {
      fs.writeFileSync(abs(SPEC), content);
      expect(await read(abs(SPEC))).toEqual({ ok: false, refusal });
      expect(await save(abs(SPEC), '', 'New')).toEqual({ status: 'refused', refusal });
      expect(bytes(abs(SPEC))).toEqual(content);
    }
    const target = abs('elsewhere.md');
    fs.writeFileSync(target, text);
    fs.rmSync(abs(SPEC));
    fs.symlinkSync(target, abs(SPEC));
    expect(await save(abs(SPEC), 'Old', 'New')).not.toEqual({ status: 'written' });
    expect(bytes(target).toString()).toBe(text);
  });

  it('refuses a prompt, a log and any other path', async () => {
    write(root, SPEC, text);
    for (const rel of ['docs/prompt/001-a.prompt.md', 'docs/feature-log/001-a.log.md', 'docs/features/notes.md', 'README.md']) {
      write(root, rel, text);
      expect(await save(abs(rel), 'Old', 'New')).toEqual({ status: 'refused', refusal: 'not-listed' });
      expect(bytes(abs(rel)).toString()).toBe(text);
    }
  });

  it('keeps the old file whole when the write fails', async () => {
    write(root, SPEC, text);
    fs.chmodSync(abs('docs/features'), 0o500);
    try {
      await expect(save(abs(SPEC), 'Old', 'New')).rejects.toThrow(/EACCES|EPERM/);
    } finally {
      fs.chmodSync(abs('docs/features'), 0o700);
    }
    expect(bytes(abs(SPEC)).toString()).toBe(text);
  });
});
