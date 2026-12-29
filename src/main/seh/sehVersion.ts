import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

// The seh version whose rules the app mirrors (107). Every mirrored rule uses this one declaration.
export const MIRRORED_SEH_VERSION = '5.1.0';

const major = (version: string): number => Number(version.split('.')[0]);

// The installed version of `<root>/.seh`: null without `.seh/`, `version: null` when it cannot be told.
export async function installedSeh(root: string): Promise<{ version: string | null } | null> {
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
  return /^\d+\.\d+\.\d+([-+][\w.+-]+)?$/.test(version) ? { version } : { version: null };
}

// What to say about the project's `.seh/VERSION`; null when the mirrored rules apply silently. `version: null`: unknown.
export async function sehSkew(root: string): Promise<{ version: string | null } | null> {
  const installed = await installedSeh(root);
  if (installed === null || installed.version === null) return installed;
  return major(installed.version) > major(MIRRORED_SEH_VERSION) ? installed : null;
}

// What a refused reading adds to its reason (110): another major version may accept the file. '' for the declared major.
export async function refusalNote(root: string): Promise<string> {
  const installed = await installedSeh(root);
  if (installed === null) return '';
  if (installed.version === null) return ' The installed seh version is unknown.';
  return major(installed.version) === major(MIRRORED_SEH_VERSION) ? '' : ` The installed seh is ${installed.version}.`;
}
