import { watch, type FSWatcher } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { locateSeh, readSehRepo, sehHome } from './sehProject';

// Watches what a Tasks view depends on (099): the config (also one created later), the task folders and the seh
// worktrees. Folders are watched, not recursively; a change is reported only when the watched files really differ.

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

interface Targets {
  dirs: string[];
  signature: string;
}

async function mark(file: string): Promise<string> {
  try {
    const st = await stat(file);
    return `${file}:${st.mtimeMs}:${st.size}:${st.mode}`;
  } catch {
    return `${file}:-`;
  }
}

async function targets(directory: string): Promise<Targets> {
  const location = await locateSeh(directory);
  const dirs = new Set(location.chain);
  const marks: string[] = [`root:${location.root ?? ''}`, `registry:${location.registry}`];
  // Without a config, a first spec or a config may appear in any searched directory (109).
  if (location.root === null || (await mark(path.join(location.root, 'harness.config.json'))).endsWith(':-')) {
    for (const at of location.chain) for (const sub of ['docs', 'docs/features']) dirs.add(path.join(at, sub));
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
    for (const root of roots) {
      for (const name of ['harness.config.json', 'harness.config.local.json', '.seh/VERSION']) marks.push(await mark(path.join(root, name)));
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
  }
  return { dirs: [...dirs], signature: marks.join('\n') };
}

class Watch {
  private readonly watchers = new Map<string, FSWatcher>();
  private signature = '';
  private timer: ReturnType<typeof setTimeout> | null = null;
  private closed = false;
  private queue: Promise<void> = Promise.resolve();
  users = 0;

  constructor(
    private readonly directory: string,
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
      const next = await targets(this.directory);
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

export class SehWatches {
  private readonly watches = new Map<string, Watch>();

  constructor(private readonly notify: (scopeKey: string) => void) {}

  // Resolves once the folders are watched, so a read made afterwards misses no change.
  async watch(scopeKey: string, directory: string): Promise<void> {
    let entry = this.watches.get(scopeKey);
    if (entry === undefined) {
      entry = new Watch(directory, () => this.notify(scopeKey));
      this.watches.set(scopeKey, entry);
      entry.users = 1;
      await entry.refresh(false);
      return;
    }
    entry.users += 1;
    await entry.refresh(false);
  }

  unwatch(scopeKey: string): void {
    const entry = this.watches.get(scopeKey);
    if (entry === undefined) return;
    entry.users -= 1;
    if (entry.users > 0) return;
    entry.close();
    this.watches.delete(scopeKey);
  }
}
