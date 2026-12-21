import { randomUUID } from 'node:crypto';
import type { Db } from '../db/database';
import { RefusedError } from '../orchestration/commands';
import { MAX_CONTENT_BYTES, MAX_DEPTH, STALE_REASON, nameProblem, parseRef, refOf, restoredName } from './limits';
import { type Scope, type View, type WorkspaceOf, fitsUnder, formatScope, inView, narrowestScope, sameScope } from './scope';

// The artifact tree in seh.db (074): one tree per project, nodes with their own scope. Every operation takes the
// caller's view (what its session, workspace or project can see) and refuses what lies outside it. Each change runs in
// one transaction: a refusal changes nothing.

export interface NodeInfo {
  ref: string;
  kind: 'file' | 'folder';
  scope: string;
  context: boolean;
  version: number;
  // Content size in bytes (files only).
  size?: number;
}

// A file of an export: its tree path without `artifact:/`, and its stored text (078).
export interface ExportFile {
  path: string;
  content: string;
}

export interface ScopeChange {
  ref: string;
  scope: string;
  version: number;
}

export interface ArtifactStoreOptions {
  now?(): string;
  newId?(): string;
  // The tree of a project changed (074 change events): called after the change is committed.
  changed?(projectId: string): void;
}

interface Node {
  id: string;
  parentId: string | null;
  name: string;
  folder: boolean;
  scope: Scope;
  context: boolean;
  version: number;
  displaced: boolean;
  size: number;
}

interface Row {
  id: string;
  parent_id: string | null;
  name: string;
  is_folder: number;
  scope_kind: Scope['kind'];
  scope_id: string;
  context: number;
  version: number;
  displaced: number;
  size: number | null;
}

// One project's tree in memory, with the owners that are archived (their nodes are hidden from every view).
class Tree {
  readonly byId = new Map<string, Node>();
  readonly children = new Map<string | null, Node[]>();
  constructor(
    rows: Row[],
    private readonly archivedOwners: Set<string>,
    readonly workspaceOf: WorkspaceOf,
  ) {
    for (const r of rows) {
      const node: Node = {
        id: r.id,
        parentId: r.parent_id,
        name: r.name,
        folder: r.is_folder === 1,
        scope: { kind: r.scope_kind, id: r.scope_id },
        context: r.context === 1,
        version: r.version,
        displaced: r.displaced === 1,
        size: r.size ?? 0,
      };
      this.byId.set(node.id, node);
      const list = this.children.get(node.parentId) ?? [];
      list.push(node);
      this.children.set(node.parentId, list);
    }
  }

  // Not hidden by an archived session, workspace or project.
  live(node: Node): boolean {
    return !this.archivedOwners.has(`${node.scope.kind}:${node.scope.id}`);
  }

  visible(view: View, node: Node): boolean {
    return this.live(node) && inView(view, node.scope);
  }

  kids(parentId: string | null): Node[] {
    return this.children.get(parentId) ?? [];
  }

  parent(node: Node): Node | null {
    return node.parentId === null ? null : (this.byId.get(node.parentId) ?? null);
  }

  names(node: Node): string[] {
    const names: string[] = [];
    for (let n: Node | null = node; n !== null; n = this.parent(n)) names.unshift(n.name);
    return names;
  }

  ref(node: Node): string {
    return refOf(this.names(node), node.folder);
  }

  // Levels from the root: a node at the root is at depth 1.
  depth(node: Node | null): number {
    let depth = 0;
    for (let n = node; n !== null; n = this.parent(n)) depth += 1;
    return depth;
  }

  // Levels of the subtree, the node included: a leaf is 1.
  height(node: Node): number {
    let deepest = 0;
    for (const child of this.kids(node.id)) deepest = Math.max(deepest, this.height(child));
    return deepest + 1;
  }

  descendants(node: Node): Node[] {
    const out: Node[] = [];
    const queue = [...this.kids(node.id)];
    for (let n = queue.shift(); n !== undefined; n = queue.shift()) {
      out.push(n);
      queue.push(...this.kids(n.id));
    }
    return out;
  }

  isWithin(node: Node, ancestor: Node): boolean {
    for (let n: Node | null = node; n !== null; n = this.parent(n)) if (n.id === ancestor.id) return true;
    return false;
  }

  // The live sibling of a folder (or the root) that already uses the name, case-insensitively.
  nameTaken(parentId: string | null, name: string, except: ReadonlySet<string>): Node | undefined {
    const lower = name.toLowerCase();
    return this.kids(parentId).find((n) => this.live(n) && !except.has(n.id) && n.name.toLowerCase() === lower);
  }
}

export class ArtifactStore {
  private readonly now: () => string;
  private readonly newId: () => string;

  constructor(
    private readonly db: Db,
    private readonly options: ArtifactStoreOptions = {},
  ) {
    this.now = options.now ?? ((): string => new Date().toISOString());
    this.newId = options.newId ?? ((): string => randomUUID());
  }

  // --- reads ---

  // The visible nodes under a reference (default: the whole tree), folders before their content.
  list(view: View, ref?: string): NodeInfo[] {
    const tree = this.load(view.projectId);
    const target = ref === undefined ? null : this.resolve(tree, view, ref);
    if (target !== null && !target.folder) return [this.info(tree, target)];
    const out: NodeInfo[] = [];
    const walk = (parentId: string | null): void => {
      const visible = tree.kids(parentId).filter((n) => tree.visible(view, n));
      visible.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || a.name.localeCompare(b.name));
      for (const n of visible) {
        out.push(this.info(tree, n));
        if (n.folder) walk(n.id);
      }
    };
    walk(target === null ? null : target.id);
    return out;
  }

  // The active artifacts the view can see (076): files with `context` on, or under a folder with `context` on, in path
  // order. A node under such a folder cannot be left out on its own.
  activeContext(view: View): { ref: string; content: string }[] {
    const tree = this.load(view.projectId);
    const contentOf = this.db.prepare('SELECT content FROM artifacts WHERE id = ?');
    const out: { ref: string; content: string }[] = [];
    for (const node of this.visibleInOrder(tree, view)) {
      if (node.folder) continue;
      let active = false;
      for (let n: Node | null = node; n !== null && !active; n = tree.parent(n)) active = n.context;
      if (!active) continue;
      const row = contentOf.get(node.id) as { content: string | null } | undefined;
      out.push({ ref: tree.ref(node), content: row?.content ?? '' });
    }
    return out;
  }

  // 078: the files an export of a selection writes, with their tree paths (`a/b.md`), in path order. `refs` null is the
  // whole view; a folder brings the visible files below it. Visibility is the view's (archived owners stay hidden).
  exportView(view: View, refs: readonly string[] | null): ExportFile[] {
    const tree = this.load(view.projectId);
    let wanted: Set<string> | null = null;
    if (refs !== null) {
      wanted = new Set<string>();
      for (const ref of refs) {
        const node = this.resolve(tree, view, ref);
        if (node === null) wanted = null;
        else if (!node.folder) wanted?.add(node.id);
        else for (const d of tree.descendants(node)) if (!d.folder && tree.visible(view, d)) wanted?.add(d.id);
        if (wanted === null) break;
      }
    }
    const out: ExportFile[] = [];
    for (const node of this.visibleInOrder(tree, view)) {
      if (node.folder || (wanted !== null && !wanted.has(node.id))) continue;
      out.push({ path: tree.names(node).join('/'), content: this.contentText(node.id) });
    }
    return out;
  }

  // 078: everything an owner has, for the Archive view: its own artifacts and those of what it owns (a project: its
  // workspaces and sessions; a workspace: its sessions). Archived or not; the tree paths are the Artifacts tab's.
  exportOwner(owner: Scope): { name: string; files: ExportFile[] } {
    const row =
      owner.kind === 'project'
        ? (this.db.prepare('SELECT name, id AS project_id FROM projects WHERE id = ?').get(owner.id) as { name: string; project_id: string } | undefined)
        : owner.kind === 'workspace'
          ? (this.db.prepare('SELECT name, project_id FROM workspaces WHERE id = ?').get(owner.id) as { name: string; project_id: string } | undefined)
          : (this.db
              .prepare('SELECT s.name AS name, w.project_id AS project_id FROM sessions s JOIN workspaces w ON w.id = s.workspace_id WHERE s.id = ?')
              .get(owner.id) as { name: string; project_id: string } | undefined);
    if (row === undefined) throw new RefusedError(`no ${owner.kind} ${owner.id}`);
    const tree = this.load(row.project_id);
    const owns = (scope: Scope): boolean => {
      if (owner.kind === 'project') return true;
      if (owner.kind === 'session') return scope.kind === 'session' && scope.id === owner.id;
      return (scope.kind === 'workspace' && scope.id === owner.id) || (scope.kind === 'session' && tree.workspaceOf(scope.id) === owner.id);
    };
    const files: ExportFile[] = [];
    const walk = (parentId: string | null): void => {
      const kids = [...tree.kids(parentId)].sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || a.name.localeCompare(b.name));
      for (const n of kids) {
        if (n.folder) walk(n.id);
        else if (owns(n.scope)) files.push({ path: tree.names(n).join('/'), content: this.contentText(n.id) });
      }
    };
    walk(null);
    return { name: row.name, files };
  }

  // Nodes whose name or content contains the text (case-insensitive).
  find(view: View, text: string): (NodeInfo & { matches: ('name' | 'content')[] })[] {
    if (text === '') throw new RefusedError('find needs some text');
    const needle = text.toLowerCase();
    const tree = this.load(view.projectId);
    const contentOf = this.db.prepare('SELECT content FROM artifacts WHERE id = ?');
    const out: (NodeInfo & { matches: ('name' | 'content')[] })[] = [];
    for (const node of this.visibleInOrder(tree, view)) {
      const matches: ('name' | 'content')[] = [];
      if (node.name.toLowerCase().includes(needle)) matches.push('name');
      if (!node.folder && (((contentOf.get(node.id) as { content: string | null }).content) ?? '').toLowerCase().includes(needle)) matches.push('content');
      if (matches.length > 0) out.push({ ...this.info(tree, node), matches });
    }
    return out;
  }

  read(view: View, ref: string): NodeInfo & { content: string } {
    const tree = this.load(view.projectId);
    const node = this.resolveNode(tree, view, ref, 'file');
    const row = this.db.prepare('SELECT content FROM artifacts WHERE id = ?').get(node.id) as { content: string | null };
    return { ...this.info(tree, node), content: row.content ?? '' };
  }

  // --- changes ---

  create(view: View, ref: string, options: { folder: boolean; scope?: Scope; content?: Buffer }): NodeInfo {
    return this.change(view, (tree) => {
      const parsed = parseRef(ref);
      if (typeof parsed === 'string') throw new RefusedError(parsed);
      if (parsed.segments.length === 0) throw new RefusedError('the tree root already exists');
      if (parsed.folder && !options.folder) throw new RefusedError('a reference ending in / is a folder: pass --folder');
      const name = parsed.segments[parsed.segments.length - 1] as string;
      const parent = this.folderAt(tree, view, parsed.segments.slice(0, -1));
      const problem = nameProblem(name, options.folder);
      if (problem !== null) throw new RefusedError(problem);
      if (tree.depth(parent) + 1 > MAX_DEPTH) throw new RefusedError(`the tree is at most ${MAX_DEPTH} levels deep`);
      let scope: Scope;
      if (options.scope !== undefined) {
        scope = options.scope;
        if (!inView(view, scope)) throw new RefusedError(`scope ${formatScope(scope)} is outside this view`);
        if (parent !== null && !fitsUnder(parent.scope, scope, tree.workspaceOf)) {
          throw new RefusedError(`scope ${formatScope(scope)} is broader than its folder (scope ${formatScope(parent.scope)})`);
        }
      } else {
        scope = parent !== null ? parent.scope : narrowestScope(view);
      }
      if (options.folder && options.content !== undefined && options.content.length > 0) throw new RefusedError('a folder has no content');
      const content = options.folder ? null : decodeContent(options.content ?? Buffer.alloc(0));
      if (tree.nameTaken(parent?.id ?? null, name, new Set())) throw new RefusedError(`the name ${name} is already used in ${parent === null ? 'the tree root' : tree.ref(parent)}`);
      const id = this.newId();
      const at = this.now();
      this.db
        .prepare(
          `INSERT INTO artifacts (id, project_id, parent_id, name, is_folder, scope_kind, scope_id, context, version, content, displaced, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1, ?, 0, ?, ?)`,
        )
        .run(id, view.projectId, parent?.id ?? null, name, options.folder ? 1 : 0, scope.kind, scope.id, content, at, at);
      const reloaded = this.load(view.projectId);
      return this.info(reloaded, reloaded.byId.get(id) as Node);
    });
  }

  write(view: View, ref: string, content: Buffer, version: unknown): NodeInfo {
    return this.change(view, (tree) => {
      const node = this.resolveNode(tree, view, ref, 'file');
      requireVersion(node, version);
      const text = decodeContent(content);
      this.db.prepare('UPDATE artifacts SET content = ?, version = version + 1, updated_at = ? WHERE id = ?').run(text, this.now(), node.id);
      return this.infoOf(view.projectId, node.id);
    });
  }

  // Moves into a folder (a destination ending in /) or to a new full path (a rename, also in another folder).
  move(view: View, ref: string, dest: string, version: unknown): NodeInfo {
    return this.change(view, (tree) => {
      const node = this.resolveNode(tree, view, ref, 'any');
      requireVersion(node, version);
      const target = parseRef(dest);
      if (typeof target === 'string') throw new RefusedError(target);
      let parent: Node | null;
      let name: string;
      if (target.folder) {
        parent = this.folderAt(tree, view, target.segments);
        name = node.name;
      } else {
        parent = this.folderAt(tree, view, target.segments.slice(0, -1));
        name = target.segments[target.segments.length - 1] as string;
      }
      const problem = nameProblem(name, node.folder);
      if (problem !== null) throw new RefusedError(problem);
      if (parent !== null && tree.isWithin(parent, node)) throw new RefusedError('a folder cannot be moved into itself');
      if ((parent?.id ?? null) === node.parentId && name === node.name) return this.info(tree, node);
      if (parent !== null && !fitsUnder(parent.scope, node.scope, tree.workspaceOf)) {
        throw new RefusedError(`${tree.ref(node)} (scope ${formatScope(node.scope)}) is broader than ${tree.ref(parent)} (scope ${formatScope(parent.scope)}); narrow it first`);
      }
      if (tree.depth(parent) + tree.height(node) > MAX_DEPTH) throw new RefusedError(`the tree is at most ${MAX_DEPTH} levels deep`);
      const clash = tree.nameTaken(parent?.id ?? null, name, new Set([node.id]));
      if (clash) {
        const hint = clash.folder && !target.folder ? ' (to move into that folder, end the destination with /)' : '';
        throw new RefusedError(`the name ${name} is already used in ${parent === null ? 'the tree root' : tree.ref(parent)}${hint}`);
      }
      this.db
        .prepare('UPDATE artifacts SET parent_id = ?, name = ?, version = version + 1, updated_at = ? WHERE id = ?')
        .run(parent?.id ?? null, name, this.now(), node.id);
      return this.infoOf(view.projectId, node.id);
    });
  }

  // Changes a node's scope. Narrowing a folder over broader content is refused unless `cascade`; then each such node is
  // narrowed to the folder's scope and listed. Widening leaves the content as it is.
  setScope(view: View, ref: string, scope: Scope, version: unknown, cascade: boolean): NodeInfo & { changed: ScopeChange[] } {
    return this.change(view, (tree) => {
      const node = this.resolveNode(tree, view, ref, 'any');
      requireVersion(node, version);
      if (!inView(view, scope)) throw new RefusedError(`scope ${formatScope(scope)} is outside this view`);
      if (sameScope(node.scope, scope)) return { ...this.info(tree, node), changed: [] };
      const parent = tree.parent(node);
      if (parent !== null && !fitsUnder(parent.scope, scope, tree.workspaceOf)) {
        throw new RefusedError(`scope ${formatScope(scope)} is broader than its folder ${tree.ref(parent)} (scope ${formatScope(parent.scope)})`);
      }
      const narrowed: { node: Node; scope: Scope }[] = [];
      const effective = new Map<string, Scope>([[node.id, scope]]);
      const queue: Node[] = [node];
      for (let current = queue.shift(); current !== undefined; current = queue.shift()) {
        const folderScope = effective.get(current.id) as Scope;
        for (const child of tree.kids(current.id)) {
          if (fitsUnder(folderScope, child.scope, tree.workspaceOf)) {
            effective.set(child.id, child.scope);
          } else if (fitsUnder(child.scope, folderScope, tree.workspaceOf)) {
            effective.set(child.id, folderScope);
            narrowed.push({ node: child, scope: folderScope });
          } else {
            // Another owner chain: not narrowable. A node the caller cannot see is not named.
            const named = tree.visible(view, child) ? ` (${tree.ref(child)})` : '';
            throw new RefusedError(`the folder holds a node of scope ${tree.visible(view, child) ? formatScope(child.scope) : 'another owner'}${named} that cannot be narrowed to ${formatScope(scope)}`);
          }
          queue.push(child);
        }
      }
      if (narrowed.length > 0 && !cascade) {
        const visible = narrowed.filter((n) => tree.visible(view, n.node)).map((n) => tree.ref(n.node));
        const hidden = narrowed.length - visible.length;
        const named = [...visible.slice(0, 5), ...(visible.length > 5 ? [`${visible.length - 5} more`] : []), ...(hidden > 0 ? [`${hidden} not visible to you`] : [])];
        throw new RefusedError(`narrowing to ${formatScope(scope)} breaks the scope rule for ${narrowed.length} node(s): ${named.join(', ')}; pass --cascade to narrow them`);
      }
      const changed: ScopeChange[] = [];
      const at = this.now();
      const update = this.db.prepare('UPDATE artifacts SET scope_kind = ?, scope_id = ?, version = version + 1, updated_at = ? WHERE id = ?');
      for (const item of [{ node, scope }, ...narrowed]) {
        update.run(item.scope.kind, item.scope.id, at, item.node.id);
        changed.push({ ref: tree.ref(item.node), scope: formatScope(item.scope), version: item.node.version + 1 });
      }
      return { ...this.infoOf(view.projectId, node.id), changed };
    });
  }

  setContext(view: View, ref: string, on: boolean, version: unknown): NodeInfo {
    return this.change(view, (tree) => {
      const node = this.resolveNode(tree, view, ref, 'any');
      requireVersion(node, version);
      this.db.prepare('UPDATE artifacts SET context = ?, version = version + 1, updated_at = ? WHERE id = ?').run(on ? 1 : 0, this.now(), node.id);
      return this.infoOf(view.projectId, node.id);
    });
  }

  // Final: no trash, no history. A folder with content needs `recursive`. Nodes of the subtree that the caller cannot see
  // (another session's, or an archived owner's) are not deleted: they move to the tree root.
  delete(view: View, ref: string, recursive: boolean, version: unknown): { deleted: string[] } {
    return this.change(view, (tree) => {
      const node = this.resolveNode(tree, view, ref, 'any');
      requireVersion(node, version);
      if (node.folder && tree.kids(node.id).length > 0 && !recursive) {
        throw new RefusedError(`${tree.ref(node)} is not empty; pass --recursive to delete it with its content`);
      }
      const subtree = [node, ...tree.descendants(node)];
      const gone = new Set<string>();
      for (const n of subtree) if (tree.visible(view, n)) gone.add(n.id);
      const deleted = subtree.filter((n) => gone.has(n.id)).map((n) => tree.ref(n));
      // A node that stays hides under a deleted folder: it moves to the root.
      const at = this.now();
      const keptTop = subtree.filter((n) => !gone.has(n.id) && n.parentId !== null && gone.has(n.parentId));
      const used = new Set<string>();
      for (const kept of keptTop) {
        let name = kept.name;
        let displaced = 0;
        if (!tree.live(kept)) {
          // Its owner is archived: it gets the " (restored)" name when the owner comes back.
          displaced = 1;
        } else {
          for (let attempt = 1; tree.nameTaken(null, name, gone) || used.has(name.toLowerCase()); attempt += 1) name = restoredName(kept.name, kept.folder, attempt);
          used.add(name.toLowerCase());
        }
        this.db.prepare('UPDATE artifacts SET parent_id = NULL, name = ?, displaced = ?, version = version + 1, updated_at = ? WHERE id = ?').run(name, displaced, at, kept.id);
      }
      const remove = this.db.prepare('DELETE FROM artifacts WHERE id = ?');
      for (const n of [...subtree].reverse()) if (gone.has(n.id)) remove.run(n.id);
      return { deleted };
    });
  }

  // --- lifecycle (074): archive hides by owner, restore settles names, hard delete removes ---

  // Runs a restore of sessions, a workspace or a project and settles the nodes it brings back: a node whose folder is gone
  // or whose name is taken returns at the root with " (restored)" (nothing is overwritten). One transaction.
  withRestore<T>(projectId: string, restore: () => T): T {
    const run = this.db.transaction((): T => {
      const before = this.hiddenIds(this.load(projectId));
      const result = restore();
      const tree = this.load(projectId);
      const returned = [...tree.byId.values()].filter((n) => before.has(n.id) && tree.live(n));
      if (returned.length > 0) this.settleReturned(projectId, new Set(returned.map((n) => n.id)));
      return result;
    });
    const result = run();
    this.options.changed?.(projectId);
    return result;
  }

  // The project an owner belongs to, for events (null when it does not exist).
  projectOfWorkspace(workspaceId: string): string | null {
    const row = this.db.prepare('SELECT project_id FROM workspaces WHERE id = ?').get(workspaceId) as { project_id: string } | undefined;
    return row?.project_id ?? null;
  }

  projectOfSession(sessionId: string): string | null {
    const row = this.db
      .prepare('SELECT w.project_id AS project_id FROM sessions s JOIN workspaces w ON w.id = s.workspace_id WHERE s.id = ?')
      .get(sessionId) as { project_id: string } | undefined;
    return row?.project_id ?? null;
  }

  // Emits the "tree changed" event (074) for a project, for a change made outside this store (archive, hard delete).
  notify(projectId: string | null): void {
    if (projectId !== null) this.options.changed?.(projectId);
  }

  // --- internals ---

  private contentText(id: string): string {
    const row = this.db.prepare('SELECT content FROM artifacts WHERE id = ?').get(id) as { content: string | null } | undefined;
    return row?.content ?? '';
  }

  private hiddenIds(tree: Tree): Set<string> {
    return new Set([...tree.byId.values()].filter((n) => !tree.live(n)).map((n) => n.id));
  }

  private settleReturned(projectId: string, pendingIds: Set<string>): void {
    const pending = new Set(pendingIds);
    const first = this.load(projectId);
    const order = [...pendingIds].map((id) => first.byId.get(id) as Node).sort((a, b) => first.depth(a) - first.depth(b));
    for (const original of order) {
      const tree = this.load(projectId);
      const node = tree.byId.get(original.id) as Node;
      pending.delete(node.id);
      const except = new Set<string>([node.id, ...pending]);
      const clash = tree.nameTaken(node.parentId, node.name, except) !== undefined;
      if (!node.displaced && !clash) continue;
      let name = restoredName(node.name, node.folder);
      for (let attempt = 2; tree.nameTaken(null, name, except); attempt += 1) name = restoredName(node.name, node.folder, attempt);
      this.db
        .prepare('UPDATE artifacts SET parent_id = NULL, name = ?, displaced = 0, version = version + 1, updated_at = ? WHERE id = ?')
        .run(name, this.now(), node.id);
    }
  }

  private change<T>(view: View, run: (tree: Tree) => T): T {
    const result = this.db.transaction((): T => run(this.load(view.projectId)))();
    this.options.changed?.(view.projectId);
    return result;
  }

  private load(projectId: string): Tree {
    const rows = this.db
      .prepare(
        `SELECT id, parent_id, name, is_folder, scope_kind, scope_id, context, version, displaced, length(CAST(content AS BLOB)) AS size
           FROM artifacts WHERE project_id = ? ORDER BY rowid`,
      )
      .all(projectId) as Row[];
    const archived = new Set<string>();
    const project = this.db.prepare('SELECT deleted_at FROM projects WHERE id = ?').get(projectId) as { deleted_at: string | null } | undefined;
    const projectArchived = project === undefined || project.deleted_at !== null;
    if (projectArchived) archived.add(`project:${projectId}`);
    const workspaces = this.db.prepare('SELECT id, deleted_at FROM workspaces WHERE project_id = ?').all(projectId) as { id: string; deleted_at: string | null }[];
    const archivedWorkspaces = new Set<string>();
    for (const w of workspaces) {
      if (projectArchived || w.deleted_at !== null) {
        archived.add(`workspace:${w.id}`);
        archivedWorkspaces.add(w.id);
      }
    }
    const sessionWorkspace = new Map<string, string>();
    for (const s of this.db
      .prepare('SELECT s.id AS id, s.workspace_id AS workspace_id, s.deleted_at AS deleted_at FROM sessions s JOIN workspaces w ON w.id = s.workspace_id WHERE w.project_id = ?')
      .all(projectId) as { id: string; workspace_id: string; deleted_at: string | null }[]) {
      sessionWorkspace.set(s.id, s.workspace_id);
      if (s.deleted_at !== null || archivedWorkspaces.has(s.workspace_id)) archived.add(`session:${s.id}`);
    }
    return new Tree(rows, archived, (sessionId) => sessionWorkspace.get(sessionId));
  }

  private visibleInOrder(tree: Tree, view: View): Node[] {
    const out: Node[] = [];
    const walk = (parentId: string | null): void => {
      const visible = tree.kids(parentId).filter((n) => tree.visible(view, n));
      visible.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()) || a.name.localeCompare(b.name));
      for (const n of visible) {
        out.push(n);
        if (n.folder) walk(n.id);
      }
    };
    walk(null);
    return out;
  }

  // The visible node at a path, or null for the root. A reference outside the view is refused like a missing one.
  private resolve(tree: Tree, view: View, ref: string): Node | null {
    const parsed = parseRef(ref);
    if (typeof parsed === 'string') throw new RefusedError(parsed);
    const step = (parentId: string | null, segment: string): Node => {
      const lower = segment.toLowerCase();
      const next = tree.kids(parentId).find((n) => tree.visible(view, n) && n.name.toLowerCase() === lower);
      if (next === undefined) throw new RefusedError(`no artifact ${ref} in this view`);
      return next;
    };
    let current: Node | null = null;
    for (const segment of parsed.segments) current = step(current === null ? null : current.id, segment);
    if (current !== null && current.folder !== parsed.folder) {
      throw new RefusedError(current.folder ? `${ref} is a folder: a folder reference ends in /` : `${ref} is a file: a file reference does not end in /`);
    }
    return current;
  }

  private resolveNode(tree: Tree, view: View, ref: string, kind: 'file' | 'any'): Node {
    const node = this.resolve(tree, view, ref);
    if (node === null) throw new RefusedError('the tree root cannot be used here');
    if (kind === 'file' && node.folder) throw new RefusedError(`${ref} is a folder: use list`);
    return node;
  }

  // The folder at the path (null: the tree root); it must exist and be visible.
  private folderAt(tree: Tree, view: View, segments: string[]): Node | null {
    if (segments.length === 0) return null;
    const ref = refOf(segments, true);
    const node = this.resolve(tree, view, ref);
    return node;
  }

  private info(tree: Tree, node: Node): NodeInfo {
    const info: NodeInfo = {
      ref: tree.ref(node),
      kind: node.folder ? 'folder' : 'file',
      scope: formatScope(node.scope),
      context: node.context,
      version: node.version,
    };
    if (!node.folder) info.size = node.size;
    return info;
  }

  private infoOf(projectId: string, id: string): NodeInfo {
    const tree = this.load(projectId);
    return this.info(tree, tree.byId.get(id) as Node);
  }
}

function requireVersion(node: Node, version: unknown): void {
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new RefusedError('a change needs the version you read (--version N)');
  }
  if (node.version !== version) throw new RefusedError(STALE_REASON);
}

// The text of valid UTF-8 content of at most 256 KB; anything else is refused.
export function decodeContent(bytes: Buffer): string {
  if (bytes.length > MAX_CONTENT_BYTES) throw new RefusedError(`content is ${bytes.length} bytes; at most ${MAX_CONTENT_BYTES} (256 KB)`);
  try {
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new RefusedError('content is not valid UTF-8');
  }
}
