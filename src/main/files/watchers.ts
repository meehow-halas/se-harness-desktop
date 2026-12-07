import { watch, type FSWatcher } from 'node:fs';

// Non-recursive watches of expanded folders (031). A watch exists only while its folder is expanded in the tree; the
// renderer releases it on collapse, on hide and on unmount. Nothing is watched recursively.
export class FolderWatchers {
  private readonly watchers = new Map<string, FSWatcher>();

  constructor(private readonly notify: (scopeKey: string, relPath: string) => void) {}

  // Starts watching `absolutePath` for one scope and relative path. A second call for the same key is a no-op.
  watch(scopeKey: string, relPath: string, absolutePath: string): void {
    const key = `${scopeKey}\u0000${relPath}`;
    if (this.watchers.has(key)) return;
    try {
      const watcher = watch(absolutePath, { persistent: false }, () => this.notify(scopeKey, relPath));
      watcher.on('error', () => this.unwatch(scopeKey, relPath));
      this.watchers.set(key, watcher);
    } catch {
      // The folder disappeared between the listing and the watch: the next listing reports it.
    }
  }

  unwatch(scopeKey: string, relPath: string): void {
    const key = `${scopeKey}\u0000${relPath}`;
    const watcher = this.watchers.get(key);
    if (watcher === undefined) return;
    watcher.close();
    this.watchers.delete(key);
  }

  get size(): number {
    return this.watchers.size;
  }
}
