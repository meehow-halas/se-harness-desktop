import { describe, expect, it } from 'vitest';
import { acceptsHarnessDrop, FILES_DRAG_TYPE, osFilePaths } from '../../src/renderer/files/filesModel';

// 041: which drags the harness pane accepts, and how OS files become paths.

describe('acceptsHarnessDrop', () => {
  it('accepts an OS file drag and a Files-panel drag', () => {
    expect(acceptsHarnessDrop(['Files'])).toBe(true);
    expect(acceptsHarnessDrop([FILES_DRAG_TYPE])).toBe(true);
  });

  it('rejects text and link drags (no preventDefault, no highlight)', () => {
    expect(acceptsHarnessDrop(['text/plain'])).toBe(false);
    expect(acceptsHarnessDrop(['text/uri-list', 'text/html'])).toBe(false);
    expect(acceptsHarnessDrop([])).toBe(false);
  });
});

describe('osFilePaths', () => {
  const resolve = (file: { path: string }) => file.path;

  it('returns the path of each file in order', () => {
    expect(osFilePaths([{ path: '/a/one.ts' }, { path: '/a/two.ts' }], resolve)).toEqual(['/a/one.ts', '/a/two.ts']);
  });

  it('skips a file with no path and keeps the resolvable ones', () => {
    expect(osFilePaths([{ path: '' }, { path: '/a/two.ts' }], resolve)).toEqual(['/a/two.ts']);
  });

  it('skips a file whose resolver throws (not a local file)', () => {
    const throwing = (file: { path: string }) => {
      if (file.path === 'remote') throw new Error('not a local file');
      return file.path;
    };
    expect(osFilePaths([{ path: 'remote' }, { path: '/a/ok.txt' }], throwing)).toEqual(['/a/ok.txt']);
  });

  it('returns nothing for an empty file list', () => {
    expect(osFilePaths([], resolve)).toEqual([]);
  });
});
