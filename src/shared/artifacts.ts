// The artifact tree as the Artifacts pane sees it (075). Pure: no Electron and no database.

export type ArtifactScopeName = 'project' | 'workspace' | 'session';

export interface ArtifactNodeDto {
  // `artifact:/<path>`; a folder ends in `/`.
  ref: string;
  kind: 'file' | 'folder';
  scope: ArtifactScopeName;
  // The name of the project, workspace or session that owns the node.
  owner: string;
  context: boolean;
  version: number;
}

export interface ArtifactTreeDto {
  nodes: ArtifactNodeDto[];
  // References (drag, "Copy reference") only work for a session whose harness has artifact support (074).
  supported: boolean;
}

export interface ArtifactReadDto {
  content: string;
  version: number;
}

export type ArtifactContextState = 'none' | 'same' | 'changed' | 'error';

// 078: the owner whose artifacts the Archive view exports (archived or not).
export interface ArtifactExportOwner {
  kind: ArtifactScopeName;
  id: string;
}

// An export: written (the file name the user chose), cancelled in the native dialog (nothing written), or nothing to export.
export type ArtifactExportResult = { status: 'saved'; name: string } | { status: 'cancelled' } | { status: 'empty' };

export interface ArtifactsApi {
  tree(scope: { kind: 'session' | 'workspace' | 'project'; id: string }): Promise<ArtifactTreeDto>;
  read(scope: { kind: 'session' | 'workspace' | 'project'; id: string }, ref: string): Promise<ArtifactReadDto>;
  // Turns the context flag of a node on or off; `version` is the node's version the user saw (074). A stale version rejects.
  setContext(scope: { kind: 'session' | 'workspace' | 'project'; id: string }, ref: string, on: boolean, version: number): Promise<ArtifactNodeDto>;
  // Whether a session's agent context differs from what it got at start (076). `none`: no comparison applies.
  contextState(sessionId: string): Promise<ArtifactContextState>;
  // 078, user only: saves the artifacts of the refs (null: everything the scope sees) through the native save dialog;
  // one file is a `.md`, anything else a `.zip` with the tree paths.
  exportNodes(scope: { kind: 'session' | 'workspace' | 'project'; id: string }, refs: string[] | null): Promise<ArtifactExportResult>;
  // 078: the same for an owner's whole set (its own and what it owns) from the Archive view; always a `.zip`.
  exportOwner(owner: ArtifactExportOwner): Promise<ArtifactExportResult>;
  // 078: how many artifact files each owner has, in the order given.
  exportCounts(owners: ArtifactExportOwner[]): Promise<number[]>;
  // The tree of a project changed (074 event).
  onChanged(listener: (event: { projectId: string }) => void): () => void;
}

// The one drag type of an artifact drag; the payload is a JSON array of references.
export const ARTIFACT_DRAG_TYPE = 'application/x-seh-artifacts';

// The message of a refusal for an out-of-date version (074 STALE_REASON).
export const ARTIFACT_STALE_REASON = 'artifact changed since you read it — read again';

// A reference with a space or a shell special character is quoted like a path in Files (031).
const SAFE_REF = /^[A-Za-z0-9_\/.,:+@%-]+$/;
export function quoteRef(ref: string): string {
  return SAFE_REF.test(ref) ? ref : `'${ref.replace(/'/g, `'\\''`)}'`;
}

// The text a drag or "Copy reference" inserts: references separated by spaces, one trailing space, no Enter.
export function referenceText(refs: readonly string[]): string {
  return refs.map(quoteRef).join(' ') + ' ';
}

export function parseDraggedRefs(value: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return [];
  }
  return Array.isArray(parsed) ? parsed.filter((p): p is string => typeof p === 'string') : [];
}

export interface ArtifactRow {
  node: ArtifactNodeDto;
  name: string;
  level: number;
  // The ref of the containing folder; null at the root.
  parent: string | null;
  expanded: boolean;
}

export function nameOfRef(ref: string): string {
  const trimmed = ref.endsWith('/') ? ref.slice(0, -1) : ref;
  return trimmed.slice(trimmed.lastIndexOf('/') + 1);
}

export function parentOfRef(ref: string): string | null {
  const trimmed = ref.endsWith('/') ? ref.slice(0, -1) : ref;
  const slash = trimmed.lastIndexOf('/');
  const parent = trimmed.slice(0, slash + 1);
  return parent === 'artifact:/' ? null : parent;
}

// The visible rows: one tree, folders before files, each alphabetical (case-insensitive); the children of a collapsed
// folder are left out.
export function flattenArtifacts(nodes: readonly ArtifactNodeDto[], expanded: ReadonlySet<string>): ArtifactRow[] {
  const kids = new Map<string | null, ArtifactNodeDto[]>();
  const known = new Set(nodes.map((n) => n.ref));
  for (const node of nodes) {
    const parent = parentOfRef(node.ref);
    const key = parent !== null && known.has(parent) ? parent : null;
    const list = kids.get(key) ?? [];
    list.push(node);
    kids.set(key, list);
  }
  const rows: ArtifactRow[] = [];
  const walk = (parent: string | null, level: number): void => {
    const list = [...(kids.get(parent) ?? [])].sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
      return nameOfRef(a.ref).toLowerCase().localeCompare(nameOfRef(b.ref).toLowerCase()) || nameOfRef(a.ref).localeCompare(nameOfRef(b.ref));
    });
    for (const node of list) {
      const open = node.kind === 'folder' && expanded.has(node.ref);
      rows.push({ node, name: nameOfRef(node.ref), level, parent, expanded: open });
      if (open) walk(node.ref, level + 1);
    }
  };
  walk(null, 1);
  return rows;
}
