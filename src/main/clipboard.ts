import type { ClipboardItem } from 'electron';
import { IPC } from '../shared/api';
import { filePathsFromUriList } from '../shared/filePaths';
import type { IpcHandleTarget } from './ipc';

// The file-list formats a file manager puts on the clipboard (041): "text/uri-list" (Finder, GNOME, KDE, and Electron on
// Linux) and GNOME's "x-special/gnome-copied-files" (its first line is "copy" or "cut", then file URLs).
const FILE_LIST_TYPES = ['text/uri-list', 'x-special/gnome-copied-files'] as const;

// Electron's clipboard as the port: file paths come from the clipboard items, text and writes stay as they were.
export function electronClipboardPort(source: {
  writeText(text: string): Promise<void>;
  readText(): Promise<string>;
  read(): Promise<ClipboardItem[]>;
}): ClipboardPort {
  return {
    writeText: (text) => source.writeText(text),
    readText: () => source.readText(),
    readFilePaths: async () => {
      const paths = new Set<string>();
      for (const item of await source.read()) {
        for (const type of FILE_LIST_TYPES) {
          if (!item.types.includes(type)) continue;
          for (const path of filePathsFromUriList(await (await item.getType(type)).text())) paths.add(path);
        }
      }
      return [...paths];
    },
  };
}

// The system clipboard as the terminal needs it (006: OSC 52 copy, Cmd/Ctrl+V paste). Electron's `clipboard` fits.
export interface ClipboardPort {
  writeText(text: string): Promise<void>;
  readText(): Promise<string>;
  // The file paths on the clipboard, read from its file-list formats (041). [] when there are none.
  readFilePaths(): Promise<string[]>;
}

// A copy from the pane is bounded: a larger one is refused, not truncated.
export const MAX_CLIPBOARD_CHARS = 1_000_000;

export function registerClipboardIpc(ipc: IpcHandleTarget, port: ClipboardPort): void {
  ipc.handle(IPC.clipboardWrite, async (_e, text) => {
    if (typeof text !== 'string') throw new Error('Clipboard text must be a string');
    if (text.length > MAX_CLIPBOARD_CHARS) throw new Error(`The text is too large to copy (over ${MAX_CLIPBOARD_CHARS} characters)`);
    await port.writeText(text);
  });
  ipc.handle(IPC.clipboardRead, () => port.readText());
  ipc.handle(IPC.clipboardReadFiles, () => port.readFilePaths());
}
