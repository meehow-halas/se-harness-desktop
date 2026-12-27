import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

// The seh version whose rules the app mirrors (107). Every mirrored rule uses this one declaration.
export const MIRRORED_SEH_VERSION = '4.0.0';

const major = (version: string): number => Number(version.split('.')[0]);

// What to say about the project's `.seh/VERSION`; null when the mirrored rules apply silently. `version: null`: unknown.
export async function sehSkew(root: string): Promise<{ version: string | null } | null> {
  try {
    await stat(path.join(root, '.seh'));
  } catch (err) {
    return (err as NodeJS.ErrnoException).code === 'ENOENT' ? null : { version: null };
  }
  let version: string;
  try {
    version = (await readFile(path.join(root, '.seh', 'VERSION'), 'utf8')).trim();
  } catch {
    return { version: null };
  }
  if (!/^\d+\.\d+\.\d+([-+][\w.+-]+)?$/.test(version)) return { version: null };
  return major(version) > major(MIRRORED_SEH_VERSION) ? { version } : null;
}
