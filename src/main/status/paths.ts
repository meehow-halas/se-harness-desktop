import path from 'node:path';

// Where the `sehd-hook` helper is on disk (008). A packed app has it outside app.asar, through the 002 asarUnpack list.
export function sehdHookPath(isPackaged: boolean, appPath: string, resourcesPath: string): string {
  if (isPackaged) return path.join(resourcesPath, 'app.asar.unpacked', 'resources', 'status', 'sehd-hook');
  return path.join(appPath, 'resources', 'status', 'sehd-hook');
}
