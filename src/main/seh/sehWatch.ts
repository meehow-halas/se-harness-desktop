import { watch, type FSWatcher } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import type { SehCountDto } from '../../shared/sehTasks';
import { findSehDirectory, REGISTRY } from './sehDirectory';
import { sehBacklogBases } from './sehBacklog';
import { isItemName, locateSeh, readSehRepo, sehHome } from './sehProject';
import { locatePlace, readRegistry, within, type SehEntry } from './sehRegistry';

// Watches what a Tasks view depends on (099): the config (also one created later), the task folders and the seh
// worktrees. In a seh directory (111) the registry and its shared files are one watcher and each project another, shared
// by all views. Folders are watched, not recursively; a change is reported only when the watched files really differ.

const DEBOUNCE_MS = 150;
const DOC_DIRS = [
  '',
  'docs',
  'docs/features',
  'docs/prompt',
  'docs/feature-log',
  'docs/tests',
  'docs/archive',
  'docs/archive/features',
  'docs/archive/prompt',
  'docs/archive/feature-log',
];

const CONFIG_FILES = ['harness.config.json', 'harness.config.local.json', 'harness.config.project.json', 'harness.config.project.local.json', '.seh/VERSION'];

interface Targets {
  dirs: string[];
  signature: string;
}

// Whether a `.git` is there, and which: its times change with every git command.
async function gitMark(directory: string): Promise<string> {
  try {
    return `git:${directory}:${(await stat(path.join(directory, '.git'))).ino}`;
  } catch {
    return `git:${directory}:-`;
  }
}

async function mark(file: string): Promise<string> {
  try {
    const st = await stat(file);
    return `${file}:${st.mtimeMs}:${st.size}:${st.mode}`;
  } catch {
    return `${file}:-`;
  }
}

// The config files of one project root and, with `docs`, its task files.
async function addRoot(root: string, dirs: Set<string>, marks: string[], docs = true): Promise<void> {
  dirs.add(root);
  for (const name of CONFIG_FILES) marks.push(await mark(path.join(root, name)));
  if (!docs) return;
  for (const sub of DOC_DIRS) {
    const dir = path.join(root, sub);
    dirs.add(dir);
    if (!sub.startsWith('docs/')) continue;
    let names: string[] = [];
    try {
      names = (await readdir(dir)).filter((n) => n.endsWith('.md')).sort();
    } catch {
      marks.push(await mark(dir));
    }
    for (const name of names) marks.push(await mark(path.join(dir, name)));
  }
}

// `directory` and what is above it up to `top`: a missing one is reported by the nearest that exists.
function addUpTo(dirs: Set<string>, directory: string, top: string): void {
  for (let at = directory; ; at = path.dirname(at)) {
    dirs.add(at);
    if (at === top || !within(at, top) || path.dirname(at) === at) return;
  }
}

// A view outside a seh directory.
async function plainTargets(directory: string): Promise<Targets> {
  const location = await locateSeh(directory);
  const dirs = new Set(location.chain);
  const marks: string[] = [`root:${location.root ?? ''}`, `seh-directory:${(await findSehDirectory(location.dir)) ?? ''}`];
  // A registry above may make this a seh directory: with `artifacts` the key alone does.
  for (let at = location.dir; ; at = path.dirname(at)) {
    const registry = await mark(path.join(at, REGISTRY));
    if (!registry.endsWith(':-')) {
      dirs.add(at);
      marks.push(registry);
    }
    if (path.dirname(at) === at) break;
  }
  // Without a config, a first spec, a first parked item (115) or a config may appear in any searched directory (109).
  if (location.root === null || (await mark(path.join(location.root, 'harness.config.json'))).endsWith(':-')) {
    for (const at of location.chain) for (const sub of ['docs', 'docs/features', 'docs/backlog']) dirs.add(path.join(at, sub));
  }
  if (location.root !== null) {
    const repo = await readSehRepo(location.root);
    const roots = [location.root, ...repo.worktrees.map((w) => w.root)];
    if (repo.commonDir !== null) {
      dirs.add(repo.commonDir);
      dirs.add(path.join(repo.commonDir, 'seh-worktrees'));
    }
    // `.seh/` decides between commands and plain prompts, also the main checkout's (109).
    const home = await sehHome(location.root, repo.main);
    marks.push(`seh:${home ?? ''}`);
    for (const at of [location.root, repo.main]) {
      if (at === null) continue;
      dirs.add(at);
      dirs.add(path.join(at, '.seh'));
      marks.push(await mark(path.join(at, '.seh/PREFIX')));
    }
    if (repo.main !== null) marks.push(await mark(path.join(repo.main, '.seh/VERSION')));
    for (const root of roots) await addRoot(root, dirs, marks);
  }
  return { dirs: [...dirs], signature: marks.join('\n') };
}

// What every project of a seh directory shares: the registry, the config files, `.seh/` and the entries' directories.
async function directoryTargets(sehDir: string): Promise<Targets> {
  const registry = await readRegistry(sehDir);
  const dirs = new Set([sehDir, path.join(sehDir, '.seh')]);
  const marks = [JSON.stringify([registry.entries, registry.entryProblems, registry.problem, registry.artifacts, registry.gitMissing])];
  for (const name of [REGISTRY, ...CONFIG_FILES, '.seh/PREFIX', '.seh']) marks.push(await mark(path.join(sehDir, name)));
  for (const entry of registry.entries) {
    addUpTo(dirs, entry.dir, sehDir);
    addUpTo(dirs, entry.taskDir, sehDir);
    // A `.git` that cannot be used yet may still be written, as by `git init`.
    if (registry.entryProblems.some((p) => p.name === entry.name && p.why === 'unreadable')) dirs.add(path.join(entry.dir, '.git'));
  }
  // A repository may appear or go in the seh directory, a project or a directory between them (123).
  for (const dir of [...dirs].sort()) marks.push(await gitMark(dir));
  return { dirs: [...dirs], signature: marks.join('\n') };
}

// One project: its task folders, config files and task worktrees.
async function projectTargets(sehDir: string, name: string): Promise<Targets> {
  const registry = await readRegistry(sehDir);
  const entry: SehEntry | undefined = registry.entries.find((e) => e.name === name);
  const dirs = new Set<string>();
  const marks: string[] = [];
  if (entry === undefined) return { dirs: [], signature: '' };
  await addRoot(entry.taskDir, dirs, marks);
  if (entry.git && !registry.entryProblems.some((p) => p.name === name)) {
    const repo = await readSehRepo(entry.dir);
    if (repo.commonDir !== null) {
      dirs.add(repo.commonDir);
      dirs.add(path.join(repo.commonDir, 'seh-worktrees'));
    }
    if (registry.artifacts) await addRoot(entry.dir, dirs, marks, false);
    for (const worktree of repo.worktrees) {
      marks.push(`worktree:${worktree.name}:${worktree.branch}`);
      if (!registry.artifacts) await addRoot(worktree.root, dirs, marks);
    }
  }
  return { dirs: [...dirs], signature: marks.join('\n') };
}

// The backlog folders of one view (115), apart from the task folders: a change there reads no tasks again for a count.
async function backlogTargets(bases: readonly string[]): Promise<Targets> {
  const dirs = new Set<string>();
  const marks: string[] = [];
  for (const base of bases) {
    const folder = path.join(base, 'docs', 'backlog');
    for (const dir of [base, path.join(base, 'docs'), folder]) dirs.add(dir);
    let names: string[] = [];
    try {
      names = (await readdir(folder)).filter(isItemName).sort();
    } catch (err) {
      // A folder that appears empty is no change; one that cannot be read is.
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') marks.push(await mark(folder));
    }
    for (const name of names) marks.push(await mark(path.join(folder, name)));
  }
  return { dirs: [...dirs], signature: marks.join('\n') };
}

class Watch {
  private readonly watchers = new Map<string, FSWatcher>();
  private signature = '';
  private timer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  private queue: Promise<void> = Promise.resolve();

  constructor(
    private readonly targets: () => Promise<Targets>,
    private readonly changed: () => void,
  ) {}

  private arm(dirs: readonly string[]): void {
    for (const [dir, watcher] of this.watchers) {
      if (dirs.includes(dir)) continue;
      watcher.close();
      this.watchers.delete(dir);
    }
    for (const dir of dirs) {
      if (this.watchers.has(dir)) continue;
      try {
        const watcher = watch(dir, { persistent: false }, () => this.schedule());
        watcher.on('error', () => {
          watcher.close();
          this.watchers.delete(dir);
          this.schedule();
        });
        this.watchers.set(dir, watcher);
      } catch {
        // A folder that is not there yet: its parent is watched and reports its creation.
      }
    }
  }

  private schedule(): void {
    if (this.closed || this.timer !== null) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.refresh(true);
    }, DEBOUNCE_MS);
  }

  refresh(report: boolean): Promise<void> {
    this.queue = this.queue.then(async () => {
      const next = await this.targets();
      if (this.closed) return;
      this.arm(next.dirs);
      const differs = next.signature !== this.signature;
      this.signature = next.signature;
      if (report && differs) this.changed();
    }).catch(() => undefined);
    return this.queue;
  }

  close(): void {
    this.closed = true;
    if (this.timer !== null) clearTimeout(this.timer);
    for (const watcher of this.watchers.values()) watcher.close();
    this.watchers.clear();
  }
}

interface Unit {
  watch: Watch;
  users: Set<View>;
  ready: Promise<void>;
}

// What one view (a scope) watches.
interface View {
  scopeKey: string;
  directory: string;
  users: number;
  // How many open Tasks tabs want the counts of all projects (111).
  counting: number;
  units: Set<string>;
  queue: Promise<void>;
}

const projectKey = (sehDir: string, name: string): string => `project:${sehDir}\0${name}`;
// The folders are in the key: another project or root is another unit.
const backlogKey = (bases: readonly string[]): string => `backlog:${bases.join('\0')}`;

export class SehWatches {
  private readonly views = new Map<string, View>();
  private readonly units = new Map<string, Unit>();
  // The counts of watched projects, until their files change.
  private readonly counts = new Map<string, Promise<SehCountDto | null>>();

  constructor(
    private readonly notify: (scopeKey: string, itemsOnly?: boolean) => void,
    // The project a view in a seh directory shows.
    private readonly chosen: (scopeKey: string, sehDir: string, names: string[], own: string | null) => string | null = (_k, _d, names, own) => own ?? names[0] ?? null,
  ) {}

  // Resolves once the folders are watched, so a read made afterwards misses no change.
  async watch(scopeKey: string, directory: string): Promise<void> {
    let view = this.views.get(scopeKey);
    if (view === undefined) {
      view = { scopeKey, directory, users: 0, counting: 0, units: new Set(), queue: Promise.resolve() };
      this.views.set(scopeKey, view);
    }
    view.users += 1;
    await this.sync(view);
    // Reported, so that a change whose event is still waiting is not taken in silently.
    await Promise.all([...view.units].map((key) => this.units.get(key)?.watch.refresh(true)));
  }

  unwatch(scopeKey: string): void {
    const view = this.views.get(scopeKey);
    if (view === undefined) return;
    view.users -= 1;
    if (view.users > 0) return;
    this.views.delete(scopeKey);
    for (const key of view.units) this.release(key, view);
    view.units.clear();
  }

  // A Tasks tab opened (+1) or closed (-1): the projects that are not chosen are watched only while one is open.
  async count(scopeKey: string, change: 1 | -1): Promise<void> {
    const view = this.views.get(scopeKey);
    if (view === undefined) return;
    view.counting = Math.max(0, view.counting + change);
    await this.sync(view);
    if (change > 0) this.notify(scopeKey);
  }

  counting(scopeKey: string): boolean {
    return (this.views.get(scopeKey)?.counting ?? 0) > 0;
  }

  // The view's choice changed.
  async resync(scopeKey: string): Promise<void> {
    const view = this.views.get(scopeKey);
    if (view !== undefined) await this.sync(view);
  }

  // Read again only after the project's files changed; a project nothing watches is read every time.
  projectCount(sehDir: string, name: string, read: () => Promise<SehCountDto | null>): Promise<SehCountDto | null> {
    const key = projectKey(sehDir, name);
    if (!this.units.has(key)) return read();
    let count = this.counts.get(key);
    if (count === undefined) {
      count = read();
      this.counts.set(key, count);
      count.catch(() => this.counts.delete(key));
    }
    return count;
  }

  // What a count is made of changed outside the files (114).
  forgetCounts(sehDir: string): void {
    const prefix = projectKey(sehDir, '');
    for (const key of this.counts.keys()) if (key.startsWith(prefix)) this.counts.delete(key);
  }

  private sync(view: View): Promise<void> {
    view.queue = view.queue.then(() => this.syncNow(view)).catch(() => undefined);
    return view.queue;
  }

  private async syncNow(view: View): Promise<void> {
    const place = await locatePlace(view.directory);
    const wanted = new Map<string, () => Promise<Targets>>();
    const { sehDir } = place;
    const backlog = (bases: string[]): void => void wanted.set(backlogKey(bases), () => backlogTargets(bases));
    if (sehDir === null) {
      wanted.set(`plain:${view.directory}`, () => plainTargets(view.directory));
      const { root } = await locateSeh(view.directory);
      if (root !== null) backlog([root]);
    } else {
      wanted.set(`dir:${sehDir}`, () => directoryTargets(sehDir));
      const registry = await readRegistry(sehDir);
      const names = registry.entries.map((e) => e.name);
      const shown = registry.problem === null ? this.chosen(view.scopeKey, sehDir, names, place.project?.name ?? null) : null;
      for (const name of view.counting > 0 ? names : shown === null ? [] : [shown]) {
        wanted.set(projectKey(sehDir, name), () => projectTargets(sehDir, name));
      }
      const entry = registry.entries.find((e) => e.name === shown);
      if (entry !== undefined) backlog(sehBacklogBases(sehDir, [entry]));
    }
    if (this.views.get(view.scopeKey) !== view) return;
    for (const key of view.units) {
      if (wanted.has(key)) continue;
      view.units.delete(key);
      this.release(key, view);
    }
    const ready: Promise<void>[] = [];
    for (const [key, targets] of wanted) {
      let unit = this.units.get(key);
      if (unit === undefined) {
        const watch = new Watch(targets, () => void this.changed(key).catch(() => undefined));
        unit = { watch, users: new Set(), ready: watch.refresh(false) };
        this.units.set(key, unit);
      }
      unit.users.add(view);
      view.units.add(key);
      ready.push(unit.ready);
    }
    await Promise.all(ready);
  }

  private release(key: string, view: View): void {
    const unit = this.units.get(key);
    if (unit === undefined) return;
    unit.users.delete(view);
    if (unit.users.size > 0) return;
    unit.watch.close();
    this.units.delete(key);
    this.counts.delete(key);
  }

  private async changed(key: string): Promise<void> {
    const unit = this.units.get(key);
    if (unit === undefined) return;
    if (key.startsWith('dir:')) {
      // The shared files and the registry concern every project of the directory.
      const prefix = projectKey(key.slice('dir:'.length), '');
      const projects = [...this.units].filter(([k]) => k.startsWith(prefix));
      for (const [k] of projects) this.counts.delete(k);
      // A directory that came back is watched for items again.
      const backlogs = [...this.units].filter(([k]) => k.startsWith('backlog:'));
      await Promise.all([...projects, ...backlogs].map(([, u]) => u.watch.refresh(true)));
    } else this.counts.delete(key);
    for (const view of [...unit.users]) {
      await this.sync(view);
      if (this.views.get(view.scopeKey) !== view) continue;
      if (key.startsWith('backlog:')) this.notify(view.scopeKey, true);
      else this.notify(view.scopeKey);
    }
  }
}
