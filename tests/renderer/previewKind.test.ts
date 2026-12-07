import { describe, expect, it } from 'vitest';
import { textPreviewKindFor } from '../../src/renderer/files/previewKind';

describe('textPreviewKindFor', () => {
  it.each([
    ['README.md', 'markdown'],
    ['notes.MARKDOWN', 'markdown'],
    ['data.json', 'json'],
    ['rows.csv', 'csv'],
    ['app.ts', 'code'],
    ['Main.KT', 'code'],
    ['config.yaml', 'code'],
    ['notes.txt', 'text'],
    ['LICENSE', 'text'],
    ['.env', 'text'],
    ['archive.tar.gz', 'text'],
  ])('%s is %s', (name, expected) => {
    expect(textPreviewKindFor(name)).toBe(expected);
  });
});
