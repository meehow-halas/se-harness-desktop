import { IPC } from '../shared/api';
import type { IpcHandleTarget } from './ipc';

// The system clipboard as the terminal needs it (006: OSC 52 copy, Cmd/Ctrl+V paste). Electron's `clipboard` fits.
export interface ClipboardPort {
  writeText(text: string): Promise<void>;
  readText(): Promise<string>;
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
}
