import { describe, expect, it } from 'vitest';
import { filePathsFromUriList } from '../../src/shared/filePaths';
import { electronClipboardPort } from '../../src/main/clipboard';
import type { ClipboardItem } from 'electron';

// 041: absolute paths of files copied in a file manager, read from the clipboard's file-list text.

describe('filePathsFromUriList', () => {
  it('returns the absolute path of each file URL, decoding percent escapes', () => {
    expect(filePathsFromUriList('file:///Users/me/a.txt\nfile:///Users/me/My%20Folder/b.png\n')).toEqual([
      '/Users/me/a.txt',
      '/Users/me/My Folder/b.png',
    ]);
  });

  it('handles CRLF line endings and skips blank and comment lines', () => {
    expect(filePathsFromUriList('# copied\r\n\r\nfile:///srv/x.md\r\n')).toEqual(['/srv/x.md']);
  });

  it('returns nothing for plain text (no file URL)', () => {
    expect(filePathsFromUriList('hello world\nhttps://example.com/a')).toEqual([]);
  });

  it('returns nothing for an empty payload', () => {
    expect(filePathsFromUriList('')).toEqual([]);
  });

  it('skips a malformed escape on its line and keeps the other files', () => {
    expect(filePathsFromUriList('file:///bad%ZZ\nfile:///good.txt')).toEqual(['/good.txt']);
  });
});

function item(types: readonly string[], text: Record<string, string>): ClipboardItem {
  return {
    types: [...types],
    getType: (type: string) => Promise.resolve(new Blob([text[type] ?? ''])),
  } as unknown as ClipboardItem;
}

function port(items: ClipboardItem[]) {
  return electronClipboardPort({
    writeText: () => Promise.resolve(),
    readText: () => Promise.resolve('name.txt'),
    read: () => Promise.resolve(items),
  });
}

describe('electronClipboardPort.readFilePaths', () => {
  it('reads paths from a text/uri-list item', async () => {
    const p = port([item(['text/plain', 'text/uri-list'], { 'text/uri-list': 'file:///Users/me/a.txt\n' })]);
    expect(await p.readFilePaths()).toEqual(['/Users/me/a.txt']);
  });

  it('reads GNOME copied files (header line skipped) and does not repeat a path listed twice', async () => {
    const gnome = 'copy\nfile:///home/me/a.txt\nfile:///home/me/b.txt';
    const p = port([
      item(['x-special/gnome-copied-files', 'text/uri-list'], {
        'x-special/gnome-copied-files': gnome,
        'text/uri-list': 'file:///home/me/a.txt\nfile:///home/me/b.txt',
      }),
    ]);
    expect(await p.readFilePaths()).toEqual(['/home/me/a.txt', '/home/me/b.txt']);
  });

  it('returns nothing for a text-only clipboard, leaving the text read unchanged', async () => {
    const p = port([item(['text/plain'], { 'text/plain': 'hello' })]);
    expect(await p.readFilePaths()).toEqual([]);
    expect(await p.readText()).toBe('name.txt');
  });
});
