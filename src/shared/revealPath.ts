import type { NoteRef } from './reviewNotes';
// Maps an absolute path under a root to a root-relative path (054, Q1 option a). Pure: no file system access.
// Returns '' for the root itself, null when the path lies outside the root, is not absolute, or has an empty, '.' or '..'
// segment. A root of '/' is allowed.
export function relativeUnder(root: string, absolute: string): string | null {
  if (!root.startsWith('/') || !absolute.startsWith('/')) return null;
  const base = root.replace(/\/+$/, '');
  const trimmed = absolute.length > 1 ? absolute.replace(/\/+$/, '') : absolute;
  if (trimmed === base || (trimmed === '/' && base === '')) return '';
  const prefix = `${base}/`;
  if (!trimmed.startsWith(prefix)) return null;
  const rel = trimmed.slice(prefix.length);
  if (rel.split('/').some((segment) => segment === '' || segment === '.' || segment === '..')) return null;
  return rel;
}

// A request from the Changes pane to show a file in the Files pane (054). `scopeKey` is the session the request belongs to;
// `token` changes on every new request, so the same file can be revealed again.
export interface RevealRequest {
  scopeKey: string;
  absolutePath: string;
  token: number;
  // The review note the request comes from (062 fix): the Files preview opens it in the view that can place the note.
  ref?: NoteRef;
}
