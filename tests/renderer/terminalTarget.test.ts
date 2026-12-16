import { describe, expect, it } from 'vitest';
import { cdCommandFor, terminalDirectoryOf } from '../../src/renderer/files/terminalTarget';

describe('Open in terminal target (046)', () => {
  it('targets a directory itself', () => {
    expect(terminalDirectoryOf({ kind: 'directory', absolutePath: '/work/app/src' })).toBe('/work/app/src');
  });

  it('targets the directory that contains a file, not the file', () => {
    expect(terminalDirectoryOf({ kind: 'file', absolutePath: '/work/app/src/index.ts' })).toBe('/work/app/src');
  });

  it('targets the root for a file directly under it', () => {
    expect(terminalDirectoryOf({ kind: 'file', absolutePath: '/README.md' })).toBe('/');
  });

  it('quotes a plain path in single quotes followed by Enter', () => {
    expect(cdCommandFor('/work/app')).toBe("cd -- '/work/app'\r");
  });

  it('keeps a space and an apostrophe inside one quoted word', () => {
    expect(cdCommandFor("/Users/ana/it's a folder")).toBe("cd -- '/Users/ana/it'\\''s a folder'\r");
  });

  it('leaves shell metacharacters unexpanded inside the quotes', () => {
    expect(cdCommandFor('/tmp/$HOME `id` ;rm')).toBe("cd -- '/tmp/$HOME `id` ;rm'\r");
  });
});
