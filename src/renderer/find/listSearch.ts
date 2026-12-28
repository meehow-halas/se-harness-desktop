// Matching and row building for the search fields above the lists (120). Pure: plain text, case-insensitive.
import { flattenArtifacts, nameOfRef, parentOfRef, type ArtifactNodeDto, type ArtifactRow } from '../../shared/artifacts';
import type { ChangeEntryDto } from '../../shared/changes';
import { nameMatches, normalizeQuery, textMatches } from '../../shared/textSearch';

export { normalizeQuery };

// Changed files by path, a renamed file also by its old path.
export function filterChanges(entries: readonly ChangeEntryDto[], search: string): ChangeEntryDto[] {
  const query = normalizeQuery(search);
  if (query === '') return [...entries];
  return entries.filter((e) => textMatches(e.path, query) || (e.origPath !== null && textMatches(e.origPath, query)));
}

const pathOfRef = (ref: string): string => ref.replace(/^artifact:\//, '').replace(/\/$/, '');

// Matches under their parents. A folder matched by name shows its whole contents when open. A folder starts open when
// it holds a match; `toggled` holds the user's choices for this query.
export function searchArtifacts(
  nodes: readonly ArtifactNodeDto[],
  search: string,
  toggled: Readonly<Record<string, boolean>>,
): { rows: ArtifactRow[]; matched: Set<string> } {
  const query = normalizeQuery(search);
  const matched = new Set(nodes.filter((n) => nameMatches(nameOfRef(n.ref), pathOfRef(n.ref), query)).map((n) => n.ref));
  const holds = new Set<string>();
  for (const ref of matched) for (let p = parentOfRef(ref); p !== null; p = parentOfRef(p)) holds.add(p);
  const inMatched = (ref: string): boolean => {
    for (let p = parentOfRef(ref); p !== null; p = parentOfRef(p)) if (matched.has(p)) return true;
    return false;
  };
  const shown = nodes.filter((n) => matched.has(n.ref) || holds.has(n.ref) || inMatched(n.ref));
  const open = new Set(shown.filter((n) => n.kind === 'folder' && (toggled[n.ref] ?? holds.has(n.ref))).map((n) => n.ref));
  return { rows: flattenArtifacts(shown, open), matched };
}
