import path from 'node:path';

// Where the `sehd-hook` helper is on disk (008). A packed app has it outside app.asar, through the 002 asarUnpack list.
export function sehdHookPath(isPackaged: boolean, appPath: string, resourcesPath: string): string {
  if (isPackaged) return path.join(resourcesPath, 'app.asar.unpacked', 'resources', 'status', 'sehd-hook');
  return path.join(appPath, 'resources', 'status', 'sehd-hook');
}

// Where the Claude Code statusline helper is on disk (013). Same layout and asarUnpack rule as sehd-hook.
export function claudeStatuslinePath(isPackaged: boolean, appPath: string, resourcesPath: string): string {
  if (isPackaged) return path.join(resourcesPath, 'app.asar.unpacked', 'resources', 'status', 'claude-statusline.sh');
  return path.join(appPath, 'resources', 'status', 'claude-statusline.sh');
}

// The directory of the `sehd` orchestration CLI (016). Only sehd lives there: it is put first on PATH in every session.
// Same asarUnpack rule as sehd-hook.
export function sehdBinDir(isPackaged: boolean, appPath: string, resourcesPath: string): string {
  if (isPackaged) return path.join(resourcesPath, 'app.asar.unpacked', 'resources', 'bin');
  return path.join(appPath, 'resources', 'bin');
}
