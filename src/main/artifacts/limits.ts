// Limits and name rules of artifacts (074). Pure.
export const MAX_CONTENT_BYTES = 256 * 1024;
export const MAX_NAME_LENGTH = 255;
export const MAX_DEPTH = 16;
export const REF_PREFIX = 'artifact:/';
export const STALE_REASON = 'artifact changed since you read it — read again';

// Why a name is not allowed, or null when it is. A file name ends in `.md` (compared case-insensitively).
export function nameProblem(name: string, folder: boolean): string | null {
  if (name === '') return 'the name is empty';
  if ([...name].length > MAX_NAME_LENGTH) return `the name is longer than ${MAX_NAME_LENGTH} characters`;
  if (name === '.' || name === '..') return `the name ${name} is not allowed`;
  if (name.includes('/') || name.includes('\\')) return 'the name contains / or \\';
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f-\u009f]/.test(name)) return 'the name contains a control character';
  if (!folder && !(name.length > 3 && name.toLowerCase().endsWith('.md'))) return 'a file name must end in .md';
  return null;
}

export interface ParsedRef {
  segments: string[];
  // True when the reference ends in `/`: a folder (or the root, with no segments).
  folder: boolean;
}

// `artifact:/a/b.md` or `artifact:/a/`; the root is `artifact:/`. Returns an error text for a malformed reference.
export function parseRef(ref: unknown): ParsedRef | string {
  if (typeof ref !== 'string' || !ref.startsWith(REF_PREFIX)) return `a reference starts with ${REF_PREFIX}`;
  const rest = ref.slice(REF_PREFIX.length);
  if (rest === '') return { segments: [], folder: true };
  const folder = rest.endsWith('/');
  const segments = (folder ? rest.slice(0, -1) : rest).split('/');
  if (segments.some((s) => s === '')) return 'a reference has an empty path part';
  if (segments.some((s) => s === '.' || s === '..')) return 'a reference cannot contain . or ..';
  return { segments, folder };
}

export function refOf(names: string[], folder: boolean): string {
  return `${REF_PREFIX}${names.join('/')}${folder && names.length > 0 ? '/' : ''}`;
}

// " (restored)" before `.md` of a file, or at the end of a folder name (074 lifecycle); a taken name gets a number
// (" (restored 2)") instead of a stacked suffix. The base is cut to stay in the limit.
export function restoredName(name: string, folder: boolean, attempt = 1): string {
  const suffix = attempt <= 1 ? ' (restored)' : ` (restored ${attempt})`;
  const ext = folder ? '' : name.slice(-3);
  const base = (folder ? name : name.slice(0, -3)).replace(/ \(restored(?: \d+)?\)$/, '');
  const room = MAX_NAME_LENGTH - suffix.length - ext.length;
  const chars = [...base];
  return `${chars.length > room ? chars.slice(0, room).join('') : base}${suffix}${ext}`;
}
