import path from 'node:path';
import type { SehOpenKeyResult, SehSnapshotDto, SehTaskDto, SehTrackerReadDto } from '../../shared/sehTasks';
import { writesAny, type SehTrackerConfig } from './sehConfigValues';
import { isTaskKey, locateSeh, NOT_READ, readSehConfig, readSehSnapshot, type TrackerSource } from './sehProject';
import { scriptsSignature, type ConsentState, type TrackerSettings } from './trackerConsent';
import type { CallResult, TrackerRunner } from './trackerRunner';

// What the app reads from a project's tracker (101): when it reads, and what it holds. Content stays in memory.

interface Held {
  read: SehTrackerReadDto;
  item: SehTrackerReadDto;
}

interface Panel {
  directory: string;
  root: string;
  // The write actions the panel was read with.
  writes: string;
}

export interface TrackerServiceDeps {
  settings: TrackerSettings;
  runner: TrackerRunner;
  // What was read for this seh directory changed.
  changed(scopeKeys: string[]): void;
  now?(): string;
}

type Ok = Extract<SehSnapshotDto, { state: 'ok' }>;

export class TrackerService {
  private readonly held = new Map<string, Map<string, Held>>();
  private readonly panels = new Map<string, Panel>();

  constructor(private readonly deps: TrackerServiceDeps) {}

  private entry(root: string, key: string): Held {
    let of = this.held.get(root);
    if (of === undefined) this.held.set(root, (of = new Map()));
    let entry = of.get(key);
    if (entry === undefined) of.set(key, (entry = { read: NOT_READ, item: NOT_READ }));
    return entry;
  }

  private async consent(root: string, config: SehTrackerConfig): Promise<ConsentState> {
    return this.deps.settings.consent(root, await scriptsSignature(root, config.address));
  }

  private changed(root: string): void {
    const keys = [...this.panels].filter(([, panel]) => panel.root === root).map(([key]) => key);
    if (keys.length > 0) this.deps.changed(keys);
  }

  // The project of a view with what was read for it. Nothing read is shown while reading is not allowed.
  async snapshot(directory: string): Promise<SehSnapshotDto> {
    let state: ConsentState = 'needed';
    let tracker: SehTrackerConfig | null = null;
    const snapshot = await readSehSnapshot(directory, async (root, config, idle): Promise<TrackerSource> => {
      // Without seh there is nothing to read with and nothing to ask consent for (109).
      if (idle) return { keys: this.deps.settings.keys(root), read: () => NOT_READ, item: () => NOT_READ };
      tracker = config;
      state = await this.consent(root, config);
      const allowed = state === 'allowed';
      const of = (key: string, which: keyof Held): SehTrackerReadDto => (allowed ? (this.held.get(root)?.get(key)?.[which] ?? NOT_READ) : NOT_READ);
      return {
        keys: this.deps.settings.keys(root),
        // A part whose action was switched off since it was read is dropped.
        read: (key) => {
          const read = of(key, 'read');
          if (read.content === null) return read;
          const { spec, prompt, log } = read.content;
          return { ...read, content: { ...read.content, spec: config.writes.spec ? spec : null, prompt: config.writes.prompt ? prompt : null, log: config.writes.log ? log : null } };
        },
        item: (key) => of(key, 'item'),
      };
    });
    const config = tracker as SehTrackerConfig | null;
    if (snapshot.state !== 'ok' || snapshot.plain !== undefined || config === null) return snapshot;
    const location = await locateSeh(directory);
    const scripts = path.relative(location.dir, path.join(snapshot.root, '.seh', 'scripts'));
    return {
      ...snapshot,
      tracker: {
        name: config.name,
        consent: state,
        command: `.seh/scripts/${config.script} get`,
        directory: snapshot.root,
        always: writesAny(config.writes),
        scripts: scripts.split(path.sep).join('/'),
        keyPattern: config.key.source,
      },
    };
  }

  private async ok(directory: string): Promise<Ok | null> {
    const snapshot = await this.snapshot(directory);
    return snapshot.state === 'ok' && snapshot.tracker !== null ? snapshot : null;
  }

  // Whether the app reads this task by itself.
  private needs(task: SehTaskDto): boolean {
    return task.tracker !== null && (task.byKey || writesAny(task.tracker.writes));
  }

  // Queues one call. `userRequest`: every part is read; otherwise only what the tracker stores.
  private call(root: string, key: string, options: { userRequest?: string; owner?: string | null; first?: boolean }): Promise<CallResult | null> {
    const userRequest = options.userRequest ?? null;
    const which: keyof Held = userRequest === null ? 'read' : 'item';
    const update = (patch: Partial<SehTrackerReadDto>): void => {
      const entry = this.entry(root, key);
      entry[which] = { ...entry[which], ...patch };
    };
    return new Promise((resolve) => {
      // The config as it is when the call starts: its write actions say what the answer may hold.
      const started: { config?: SehTrackerConfig } = {};
      const prepare = async (): Promise<boolean> => {
        const config = (await readSehConfig(root)).tracker;
        if (config === null || !config.key.test(key)) return false;
        started.config = config;
        return (await this.consent(root, config)) === 'allowed';
      };
      // The script is chosen by the config as it is when the call is queued.
      void readSehConfig(root)
        .then((read) => {
          const tracker = read.tracker;
          if (tracker === null || !tracker.key.test(key)) {
            resolve(null);
            return;
          }
          const running = this.deps.runner.has(`${root}\n${key}`, userRequest);
          if (!running) update({ reading: true });
          this.deps.runner.add(
            {
              id: `${root}\n${key}`,
              root,
              script: tracker.script,
              key,
              userRequest,
              owners: options.owner ? new Set([options.owner]) : null,
              allowed: prepare,
              started: () => undefined,
              done: (result) => {
                // Not this request's answer: an equal call is queued or running.
                if (result === null && this.deps.runner.has(`${root}\n${key}`, userRequest)) {
                  resolve(null);
                  return;
                }
                if (result === null) update({ reading: false });
                else if (!result.ok) {
                  update({ reading: false, failure: result.failure });
                  // The parts the tracker stores are shown from `read`: a failed user's read is said there too.
                  if (which === 'item' && writesAny(tracker.writes)) {
                    const entry = this.entry(root, key);
                    entry.read = { ...entry.read, failure: result.failure };
                  }
                } else this.store(root, key, which, result, started.config ?? tracker);
                this.changed(root);
                resolve(result);
              },
            },
            options.first,
          );
          this.changed(root);
        })
        .catch(() => resolve(null));
    });
  }

  private store(root: string, key: string, which: keyof Held, result: Extract<CallResult, { ok: true }>, config: SehTrackerConfig): void {
    const entry = this.entry(root, key);
    const readAt = this.deps.now?.() ?? new Date().toISOString();
    const { content } = result;
    const stored = {
      ...content,
      spec: config.writes.spec ? content.spec : null,
      prompt: config.writes.prompt ? content.prompt : null,
      log: config.writes.log ? content.log : null,
    };
    // A user's read answers the app's own question too.
    entry.read = { reading: which === 'read' ? false : entry.read.reading, readAt, failure: null, content: stored };
    if (which === 'item') entry.item = { reading: false, readAt, failure: null, content };
  }

  private async readAll(scopeKey: string, snapshot: Ok): Promise<void> {
    if (snapshot.tracker?.consent !== 'allowed') return;
    const keys = new Set<string>();
    for (const task of snapshot.tasks) {
      if (task.archived) continue;
      if (this.needs(task) && task.tracker !== null) keys.add(task.tracker.key);
      for (const key of task.trackerDepends) keys.add(key);
    }
    for (const key of keys) void this.call(snapshot.root, key, { owner: scopeKey });
  }

  // The panel of a view opened, or "Refresh tasks".
  async refresh(scopeKey: string, directory: string): Promise<void> {
    const snapshot = await this.ok(directory);
    if (snapshot === null) return;
    this.panels.set(scopeKey, { directory, root: snapshot.root, writes: await this.writesOf(snapshot.root) });
    await this.readAll(scopeKey, snapshot);
  }

  close(scopeKey: string): void {
    this.panels.delete(scopeKey);
    this.deps.runner.drop(scopeKey);
  }

  private async writesOf(root: string): Promise<string> {
    return JSON.stringify((await readSehConfig(root).catch(() => null))?.tracker?.writes ?? null);
  }

  // The config of an open panel may have changed: parts switched on are read.
  async configChanged(scopeKey: string): Promise<void> {
    const panel = this.panels.get(scopeKey);
    if (panel === undefined || (await this.writesOf(panel.root)) === panel.writes) return;
    await this.refresh(scopeKey, panel.directory);
  }

  // A task was opened: it and what it depends on go first.
  async open(scopeKey: string, directory: string, taskKey: string): Promise<void> {
    const snapshot = await this.ok(directory);
    const task = snapshot?.tasks.find((t) => t.key === taskKey);
    if (snapshot === null || task === undefined || snapshot.tracker?.consent !== 'allowed') return;
    for (const key of task.trackerDepends) void this.call(snapshot.root, key, { owner: scopeKey, first: true });
    if (this.needs(task) && task.tracker !== null) void this.call(snapshot.root, task.tracker.key, { owner: scopeKey, first: true });
  }

  // A turn ended in a session linked to these tasks.
  async turnEnded(directory: string, links: { root: string; taskKey: string }[]): Promise<void> {
    if (links.length === 0) return;
    const snapshot = await this.ok(directory);
    if (snapshot === null || snapshot.tracker?.consent !== 'allowed' || !snapshot.tracker.always) return;
    for (const link of links) {
      if (link.root !== snapshot.root) continue;
      const task = snapshot.tasks.find((t) => isTaskKey(t, link.taskKey));
      if (task !== undefined && this.needs(task) && task.tracker !== null) void this.call(snapshot.root, task.tracker.key, {});
    }
  }

  async show(scopeKey: string, directory: string, taskKey: string, label: string): Promise<void> {
    const snapshot = await this.ok(directory);
    const task = snapshot?.tasks.find((t) => t.key === taskKey);
    if (snapshot === null || !task?.tracker || label === '') return;
    void this.call(snapshot.root, task.tracker.key, { userRequest: label, owner: scopeKey, first: true });
  }

  async openKey(scopeKey: string, directory: string, key: string, label: string): Promise<SehOpenKeyResult> {
    const refused = (kind: 'consent' | 'other'): SehOpenKeyResult => ({ ok: false, failure: { kind, line: null, program: null } });
    const snapshot = await this.ok(directory);
    if (snapshot === null || snapshot.tracker === null || label === '' || !new RegExp(snapshot.tracker.keyPattern).test(key)) return refused('other');
    const local = snapshot.tasks.find((t) => isTaskKey(t, key));
    if (local !== undefined) return { ok: true, taskKey: local.key };
    if (snapshot.tracker.consent !== 'allowed') return refused('consent');
    const result = await this.call(snapshot.root, key, { userRequest: label, owner: scopeKey, first: true });
    if (result === null) return refused('other');
    if (!result.ok) return { ok: false, failure: result.failure };
    this.deps.settings.addKey(snapshot.root, key);
    this.changed(snapshot.root);
    return { ok: true, taskKey: key };
  }

  async removeKey(directory: string, key: string): Promise<void> {
    const { root } = await locateSeh(directory);
    if (root === null) return;
    this.deps.settings.removeKey(root, key);
    this.changed(root);
  }

  // "Undo" of a removal: what was read is still held.
  async restoreKey(directory: string, key: string): Promise<void> {
    const { root } = await locateSeh(directory);
    const tracker = root === null ? null : (await readSehConfig(root)).tracker;
    if (root === null || tracker === null || !tracker.key.test(key)) return;
    this.deps.settings.addKey(root, key);
    this.changed(root);
  }

  async allow(directory: string): Promise<void> {
    const { root } = await locateSeh(directory);
    const tracker = root === null ? null : (await readSehConfig(root)).tracker;
    if (root === null || tracker === null) return;
    // What was read, or is being read, under another consent is gone.
    this.deps.runner.cancel(root);
    this.held.delete(root);
    this.deps.settings.allow(root, await scriptsSignature(root, tracker.address));
    // The panel that asked reads next, with `refresh`.
    this.changed(root);
  }

  async withdraw(directory: string): Promise<void> {
    const { root } = await locateSeh(directory);
    if (root === null) return;
    this.deps.settings.withdraw(root);
    this.deps.runner.cancel(root);
    this.held.delete(root);
    this.changed(root);
  }
}
