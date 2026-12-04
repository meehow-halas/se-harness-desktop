import { IPC } from '../../shared/api';
import type { IpcHandleTarget } from '../ipc';

// The native dialog is the only way to choose a directory: the renderer never types a path (004 Directory selection).
export interface DirectoryDialog {
  showOpenDialog(options: { properties: Array<'openDirectory'> }): Promise<{ canceled: boolean; filePaths: string[] }>;
}

export function registerDirectoryPicker(ipc: IpcHandleTarget, dialog: DirectoryDialog): void {
  ipc.handle(IPC.dialogPickDirectory, async () => {
    const result = await dialog.showOpenDialog({ properties: ['openDirectory'] });
    return result.canceled ? null : (result.filePaths[0] ?? null);
  });
}
