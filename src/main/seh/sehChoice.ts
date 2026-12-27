import { sehProjectKey } from '../../shared/sehTasks';
import type { JsonValue } from '../../shared/api';
import { isObject } from './sehDirectory';
import { locatePlace, readRegistry } from './sehRegistry';

// Which seh project each view shows (111): one record per session and pane, and the last choice per seh directory.

export interface ChoiceStore {
  get(key: string, fallback?: JsonValue): unknown;
  set(key: string, value: JsonValue): void;
}

const lastKey = (sehDir: string): string => `seh.lastProject.${sehDir}`;

export class SehChoices {
  // The session on screen.
  private open: string | null = null;

  constructor(private readonly store: ChoiceStore) {}

  viewing(sessionId: string | null): void {
    this.open = sessionId;
  }

  // The project the session holds, when it has one.
  shownBy(sessionId: string, sehDir: string): string | null {
    return this.held(`session:${sessionId}`, sehDir);
  }

  // A session started for a task starts with its project (112), before the rules of `created`; not the last choice.
  startsWith(sessionId: string, sehDir: string, name: string): void {
    this.hold(`session:${sessionId}`, sehDir, name);
  }

  private held(scopeKey: string, sehDir: string): string | null {
    const value = this.store.get(sehProjectKey(scopeKey), null);
    return isObject(value) && value.dir === sehDir && typeof value.name === 'string' ? value.name : null;
  }

  private last(sehDir: string): string | null {
    const value = this.store.get(lastKey(sehDir), null);
    return typeof value === 'string' ? value : null;
  }

  private hold(scopeKey: string, sehDir: string, name: string): void {
    this.store.set(sehProjectKey(scopeKey), { dir: sehDir, name });
  }

  // The project of a view. Without a choice of its own it starts from `own` (the project its directory lies in), the
  // last choice and the first entry, and keeps it; a choice that left the registry falls back the same way without `own`.
  resolve(scopeKey: string, sehDir: string, names: string[], own: string | null): string | null {
    if (names.length === 0) return null;
    const held = this.held(scopeKey, sehDir);
    if (held !== null && names.includes(held)) return held;
    const name = [held === null ? own : null, this.last(sehDir)].find((n): n is string => n !== null && names.includes(n)) ?? names[0];
    this.hold(scopeKey, sehDir, name);
    return name;
  }

  // The user's choice.
  choose(scopeKey: string, sehDir: string, name: string): void {
    this.hold(scopeKey, sehDir, name);
    this.store.set(lastKey(sehDir), name);
  }

  // A new session's choice is fixed when it is created: its directory's project, else the one of the session on screen
  // in the same seh directory, else the last one, else the first.
  async created(sessionId: string, directory: string): Promise<void> {
    const open = this.open;
    const place = await locatePlace(directory);
    if (place.sehDir === null) return;
    const registry = await readRegistry(place.sehDir);
    const names = registry.entries.map((e) => e.name);
    const from = open === null ? null : this.held(`session:${open}`, place.sehDir);
    const name = [place.project?.name ?? null, from, this.last(place.sehDir)].find((n): n is string => n !== null && names.includes(n)) ?? names[0];
    if (name !== undefined) this.hold(`session:${sessionId}`, place.sehDir, name);
  }
}
