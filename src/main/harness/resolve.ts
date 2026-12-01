import fs from 'node:fs';
import path from 'node:path';

// Finds an executable named `command` on the given PATH value. A command that contains a slash is taken as a path.
// Returns the absolute path, or null when nothing executable is found.
export function resolveCommand(command: string, pathValue: string): string | null {
  if (command.trim() === '') return null;
  if (command.includes(path.sep)) {
    return isExecutableFile(command) ? path.resolve(command) : null;
  }
  for (const dir of pathValue.split(path.delimiter)) {
    if (dir === '') continue;
    const candidate = path.join(dir, command);
    if (isExecutableFile(candidate)) return candidate;
  }
  return null;
}

function isExecutableFile(file: string): boolean {
  try {
    const stat = fs.statSync(file);
    return stat.isFile() && (stat.mode & 0o111) !== 0;
  } catch {
    return false;
  }
}
