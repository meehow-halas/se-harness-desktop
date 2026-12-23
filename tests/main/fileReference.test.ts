import { describe, expect, it } from 'vitest';
import { fileReference, joinInserted, leadingReference, resolveReference } from '../../src/shared/fileReference';

const inRepo = (relative: string): string => fileReference(`/repo/${relative}`, relative);

describe('fileReference (105)', () => {
  it.each([
    ['src/a.ts', '@src/a.ts'],
    ['.env', '@.env'],
    ['src', '@src'],
    ['.git/seh-worktrees/x/a.ts', '@.git/seh-worktrees/x/a.ts'],
    // Brackets, quotes and punctuation inside a name are not cut.
    ['a(1).txt', '@a(1).txt'],
    ["it's.txt", "@it's.txt"],
    ['q"m.txt', '@q"m.txt'],
    ['a:2.txt', '@a:2.txt'],
  ])('writes the plain name %s unquoted', (relative, expected) => {
    expect(inRepo(relative)).toBe(expected);
  });

  it.each([
    'a b.md', 'logo@2x.png', 'foo(1)', '[id].tsx', '(group)/page.tsx', "'x.ts", '`x.ts', '{a}.ts', '<a>.ts',
    'end.', 'end,', 'end;', 'end:', 'end!', 'end?', "end'", 'end`', 'end]', 'end}', 'end>',
    // Claude Code ends an unquoted name at the last ASCII word character.
    'c++', 'tail-', 'x~', 'zażółć', 'tab\u00a0name.md',
  ])('quotes %s, which a harness would cut', (relative) => {
    expect(inRepo(relative)).toBe(`@"${relative}"`);
  });

  it.each([
    ['~x', '@/repo/~x'],
    ['agent-x.md', '@/repo/agent-x.md'],
    ['~a b', '@"/repo/~a b"'],
  ])('uses the absolute form for the relative name %s', (relative, expected) => {
    expect(inRepo(relative)).toBe(expected);
  });

  it('keeps names with ~ or agent- further down relative', () => {
    expect(inRepo('docs/agent-x.md')).toBe('@docs/agent-x.md');
    expect(inRepo('docs/~x')).toBe('@docs/~x');
  });

  it('uses the absolute form when only that one carries the name', () => {
    expect(inRepo('"a')).toBe('@/repo/"a');
  });

  it.each([
    ['a "b" c.md', `'/repo/a "b" c.md'`],
    ['say"', `'/repo/say"'`],
    ['two\nlines.md', `'/repo/two\nlines.md'`],
    ['x#y.md', `'/repo/x#y.md'`],
  ])('keeps the shell form of %j, which no reference carries', (relative, expected) => {
    expect(inRepo(relative)).toBe(expected);
  });

  it('is absolute outside the directory, for the directory itself and while it is unknown', () => {
    expect(fileReference('/other/b.ts', null)).toBe('@/other/b.ts');
    expect(fileReference('/other/my b.ts', null)).toBe('@"/other/my b.ts"');
    expect(fileReference('/repo', '')).toBe('@/repo');
  });

  it('separates several references by one space, with one trailing space', () => {
    expect(joinInserted([inRepo('src/a.ts'), fileReference('/other/b.ts', null)])).toBe('@src/a.ts @/other/b.ts ');
  });
});

describe('leadingReference (105)', () => {
  it.each(['src/a.ts', 'a b.md', 'logo@2x.png', "it's.txt", 'q"m.txt', '[id].tsx', '.env'])('reads back the reference to %s', (relative) => {
    expect(leadingReference(inRepo(relative))).toBe(relative);
    expect(leadingReference(`${inRepo(relative)} and more`)).toBe(relative);
    expect(leadingReference(fileReference(`/x/${relative}`, null))).toBe(`/x/${relative}`);
  });

  it.each(['', 'see @a.ts', '@', '@ a.ts', '/repo/a.ts', '@"a b.md', '@"a b.md"x', '@a@b'])('gives null for %j', (line) => {
    expect(leadingReference(line)).toBeNull();
  });

  it('resolves a relative reference only against a known directory', () => {
    expect(resolveReference('src/a.ts', '/repo')).toBe('/repo/src/a.ts');
    expect(resolveReference('src/a.ts', '/')).toBe('/src/a.ts');
    expect(resolveReference('../x.ts', '/repo')).toBe('/repo/../x.ts');
    expect(resolveReference('/x/a.ts', null)).toBe('/x/a.ts');
    expect(resolveReference('src/a.ts', null)).toBeNull();
  });
});
