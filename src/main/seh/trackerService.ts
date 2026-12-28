import { realpath } from 'node:fs/promises';
import path from 'node:path';
import type { SehOpenKeyResult, SehSnapshotDto, SehTaskDto, SehTrackerDto, SehTrackerReadDto } from '../../shared/sehTasks';
import { isTaskKey } from '../../shared/frontMatter';
import { readProjectConfig } from './sehComposed';
import { writesAny, type SehTrackerConfig } from './sehConfigValues';
import { locateSeh, NOT_READ, readSehConfig, readSehSnapshot, type TrackerSource } from './sehProject';
import { locatePlace, readRegistry, type SehEntry, type SehRegistry } from './sehRegistry';
import { readSehPrompts, readSehViewSnapshot, type SehTrackerHooks, type SehViewOptions } from './sehView';
import type { SehPrompts } from './sessionTasks';
import { scriptsSignature, type ConsentState, type TrackerSettings } from './trackerConsent';
import type { CallResult, TrackerRunner } from './trackerRunner';

// What the app reads from a project's tracker (101): when it reads, and what it holds. Content stays in memory. In a seh
// directory (114) content and opened keys belong to one project, consent to the seh directory and the tracker address.

// The project a read is of.
interface Target {
  // The directory of its task files: held content, opened keys and call ids.
  root: string;
  // Where the scripts are and run.
  home: string;
  // The registered project of a seh directory; null in an ordinary project.
  project: string | null;
}

interface Held {
  // The consent it was read under.
  consent: string;
  read: SehTrackerReadDto;
  item: SehTrackerReadDto;
}

interface Panel extends Target {
  directory: string;
  // The write actions the panel was read with.
  writes: string;
}

export interface TrackerServiceDeps {
  settings: TrackerSettings;
  runner: TrackerRunner;
  // What was read for these views changed.
  changed(scopeKeys: string[]): void;
  // The seh project a view of a seh directory shows (111).
  choose?(scopeKey: string, sehDir: string, names: string[], own: string | null): string | null;
  now?(): string;
}

type Ok = Extract<SehSnapshotDto, { state: 'ok' }>;

// What consent is tied to: an ordinary project's directory (101), else the seh directory and the address.
const consentOf = (target: Target, config: SehTrackerConfig): string => (target.project === null ? target.root : `seh\n${target.home}\n${JSON.stringify(config.address)}`);

const targetOf = (snapshot: Ok): Target => ({ root: snapshot.root, home: snapshot.seh?.dir ?? snapshot.root, project: snapshot.seh?.project ?? null });

// The host a user is asked about, with the organisation for Azure DevOps; nothing else of the URL, above all no login.
export function trackerServer([kind, url]: readonly string[]): string {
  try {
    const parsed = new URL(url);
    const organisation = kind === 'ado' ? (parsed.pathname.split('/').find(Boolean) ?? '') : '';
    return organisation === '' ? parsed.host : `${parsed.host}/${organisation}`;
  } catch {
    return '';
  }
}

// The config of a registered project that the app reads a tracker with; null when seh is not present for it, its config
// cannot be read or it has no tracker.
async function entryTracker(sehDir: string, entry: SehEntry): Promise<SehTrackerConfig | null> {
  const { config, errors, plain } = await readProjectConfig(sehDir, entry);
  return errors.length > 0 || plain !== null ? null : config.tracker;
}

export class TrackerService {
  private readonly held = new Map<string, Map<string, Held>>();
  private readonly panels = new Map<string, Panel>();
  private readonly contentListeners: ((home: string) => void)[] = [];
  private readonly hooks: SehTrackerHooks = {
    source: (sehDir, entry, config, idle) => this.source({ root: entry.taskDir, home: sehDir, project: entry.name }, config, idle),
    describe: (sehDir, registry, entry, config, viewDir) => this.describe(sehDir, registry, entry, config, viewDir),
  };

  constructor(private readonly deps: TrackerServiceDeps) {}

  // Told when what is held for a directory changed, for what is cached from it.
  onContent(listener: (home: string) => void): void {
    this.contentListeners.push(listener);
  }

  // The tracker side of a seh directory's reading.
  viewHooks(): SehTrackerHooks {
    return this.hooks;
  }

  private entry(root: string, key: string, consent: string): Held {
    let of = this.held.get(root);
    if (of === undefined) this.held.set(root, (of = new Map()));
    let entry = of.get(key);
    if (entry === undefined || entry.consent !== consent) of.set(key, (entry = { consent, read: NOT_READ, item: NOT_READ }));
    return entry;
  }

  private async consent(target: Target, config: SehTrackerConfig): Promise<ConsentState> {
    return this.deps.settings.consent(consentOf(target, config), await scriptsSignature(target.home, config.address));
  }

  private changed(target: Target): void {
    for (const listener of this.contentListeners) listener(target.home);
    // In a seh directory a view shows names and dependencies of other projects too.
    const keys = [...this.panels].filter(([, panel]) => (target.project === null ? panel.root === target.root : panel.home === target.home)).map(([key]) => key);
    if (keys.length > 0) this.deps.changed(keys);
  }

  // What was read for one project; nothing is shown while reading is not allowed.
  private async source(target: Target, config: SehTrackerConfig, idle: boolean): Promise<TrackerSource & { state?: ConsentState }> {
    const keys = this.deps.settings.keys(target.root);
    // Without seh there is nothing to read with and nothing to ask consent for (109).
    if (idle) return { keys, read: () => NOT_READ, item: () => NOT_READ };
    const state = await this.consent(target, config);
    const allowed = state === 'allowed';
    const consent = consentOf(target, config);
    const of = (key: string, which: 'read' | 'item'): SehTrackerReadDto => {
      const entry = this.held.get(target.root)?.get(key);
      return allowed && entry?.consent === consent ? entry[which] : NOT_READ;
    };
    return {
      keys,
      state,
      allowed,
      // A part whose action was switched off since it was read is dropped.
      read: (key) => {
        const read = of(key, 'read');
        if (read.content === null) return read;
        const { spec, prompt, log } = read.content;
        return { ...read, content: { ...read.content, spec: config.writes.spec ? spec : null, prompt: config.writes.prompt ? prompt : null, log: config.writes.log ? log : null } };
      },
      item: (key) => of(key, 'item'),
    };
  }

  private async describe(sehDir: string, registry: SehRegistry, entry: SehEntry, config: SehTrackerConfig, viewDir: string): Promise<SehTrackerDto> {
    const target: Target = { root: entry.taskDir, home: sehDir, project: entry.name };
    let covered: string[] | undefined;
    if (registry.entries.length > 1) {
      const address = JSON.stringify(config.address);
      const of = await Promise.all(registry.entries.map(async (e) => (JSON.stringify((await entryTracker(sehDir, e))?.address) === address ? e.name : null)));
      covered = of.filter((name): name is string => name !== null);
    }
    return {
      name: config.name,
      consent: await this.consent(target, config),
      command: `.seh/scripts/${config.script} --project ${entry.name} get`,
      directory: sehDir,
      always: writesAny(config.writes),
      scripts: path.relative(viewDir, path.join(sehDir, '.seh', 'scripts')).split(path.sep).join('/'),
      keyPattern: config.key.source,
      seh: { server: trackerServer(config.address), ...(covered === undefined ? {} : { covered }) },
    };
  }

  private viewOptions(scopeKey: string, own: string | null, sehDir: string): SehViewOptions {
    return { project: (names) => (this.deps.choose ? this.deps.choose(scopeKey, sehDir, names, own) : (own ?? names[0] ?? null)), tracker: this.hooks };
  }

  // The project of a view with what was read for it. Nothing read is shown while reading is not allowed.
  async snapshot(directory: string, scopeKey = '', count?: SehViewOptions['count']): Promise<SehSnapshotDto> {
    const { sehDir, project } = await locatePlace(directory);
    if (sehDir !== null) return readSehViewSnapshot(directory, sehDir, { ...this.viewOptions(scopeKey, project?.name ?? null, sehDir), ...(count ? { count } : {}) });
    let state: ConsentState = 'needed';
    let tracker: SehTrackerConfig | null = null;
    const snapshot = await readSehSnapshot(directory, async (root, config, idle): Promise<TrackerSource> => {
      tracker = config;
      const source = await this.source({ root, home: root, project: null }, config, idle);
      state = source.state ?? 'needed';
      return source;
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

  // The projects of a seh directory as a prompt is matched against them (112), with what was read.
  prompts(directory: string): Promise<SehPrompts | null> {
    return readSehPrompts(directory, this.hooks);
  }

  private async ok(scopeKey: string, directory: string): Promise<Ok | null> {
    const snapshot = await this.snapshot(directory, scopeKey);
    return snapshot.state === 'ok' && snapshot.tracker !== null ? snapshot : null;
  }

  // The project a view's request is about.
  private async target(scopeKey: string, directory: string): Promise<Target | null> {
    const { sehDir, project } = await locatePlace(directory);
    if (sehDir === null) {
      const { root } = await locateSeh(directory);
      return root === null ? null : { root, home: root, project: null };
    }
    const registry = await readRegistry(sehDir);
    const names = registry.entries.map((e) => e.name);
    const name = registry.problem === null ? this.viewOptions(scopeKey, project?.name ?? null, sehDir).project(names) : null;
    const entry = registry.entries.find((e) => e.name === name);
    return entry === undefined ? null : { root: entry.taskDir, home: sehDir, project: entry.name };
  }

  private async config(target: Target): Promise<SehTrackerConfig | null> {
    if (target.project === null) return (await readSehConfig(target.root)).tracker;
    const entry = (await readRegistry(target.home)).entries.find((e) => e.name === target.project);
    return entry === undefined || entry.taskDir !== target.root ? null : entryTracker(target.home, entry);
  }

  // Whether the app reads this task by itself.
  private needs(task: SehTaskDto): boolean {
    return task.tracker !== null && (task.byKey || writesAny(task.tracker.writes));
  }

  // Queues one call. `userRequest`: every part is read; otherwise only what the tracker stores.
  private call(target: Target, key: string, options: { userRequest?: string; owner?: string | null; first?: boolean }): Promise<CallResult | null> {
    const userRequest = options.userRequest ?? null;
    const which = userRequest === null ? 'read' : 'item';
    const id = `${target.root}\n${key}`;
    let consent = '';
    const update = (patch: Partial<SehTrackerReadDto>): void => {
      const entry = this.entry(target.root, key, consent);
      entry[which] = { ...entry[which], ...patch };
    };
    return new Promise((resolve) => {
      // The config as it is when the call starts: its write actions say what the answer may hold.
      const started: { config?: SehTrackerConfig } = {};
      const prepare = async (): Promise<boolean> => {
        const config = await this.config(target);
        if (config === null || !config.key.test(key)) return false;
        started.config = config;
        consent = consentOf(target, config);
        request.consent = consent;
        return (await this.consent(target, config)) === 'allowed';
      };
      const request = {
        id,
        root: target.home,
        ...(target.project === null ? {} : { project: target.project }),
        consent,
        script: 'jira' as SehTrackerConfig['script'],
        key,
        userRequest,
        owners: options.owner ? new Set([options.owner]) : null,
        allowed: prepare,
        started: () => undefined,
        done: (result: CallResult | null) => {
          // Not this request's answer: an equal call is queued or running.
          if (result === null && this.deps.runner.has(id, userRequest)) {
            resolve(null);
            return;
          }
          if (result === null) {
            // A withdrawn consent dropped what it held: nothing is put back.
            if (this.held.get(target.root)?.get(key)?.consent === consent) update({ reading: false });
          } else if (!result.ok) {
            update({ reading: false, failure: result.failure });
            // The parts the tracker stores are shown from `read`: a failed user's read is said there too.
            if (which === 'item' && writesAny(started.config?.writes ?? queued.writes)) {
              const entry = this.entry(target.root, key, consent);
              entry.read = { ...entry.read, failure: result.failure };
            }
          } else this.store(target.root, key, which, result, started.config ?? queued, consent);
          this.changed(target);
          resolve(result);
        },
      };
      let queued: SehTrackerConfig;
      // The script is chosen by the config as it is when the call is queued.
      void this.config(target)
        .then((tracker) => {
          if (tracker === null || !tracker.key.test(key)) {
            resolve(null);
            return;
          }
          queued = tracker;
          consent = consentOf(target, tracker);
          request.consent = consent;
          request.script = tracker.script;
          if (!this.deps.runner.has(id, userRequest)) update({ reading: true });
          this.deps.runner.add(request, options.first);
          this.changed(target);
        })
        .catch(() => resolve(null));
    });
  }

  private store(root: string, key: string, which: 'read' | 'item', result: Extract<CallResult, { ok: true }>, config: SehTrackerConfig, consent: string): void {
    const entry = this.entry(root, key, consent);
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

  // Dependencies in other projects, read with their settings and consent (114).
  private async readOthers(scopeKey: string, home: string, task: SehTaskDto, first: boolean): Promise<void> {
    const depends = task.crossDepends ?? [];
    if (depends.length === 0) return;
    const { entries } = await readRegistry(home);
    for (const { project, key } of depends) {
      const entry = entries.find((e) => e.name === project);
      if (entry === undefined) continue;
      const target = { root: entry.taskDir, home, project };
      const config = await this.config(target);
      if (config === null || (await this.consent(target, config)) !== 'allowed') continue;
      void this.call(target, key, { owner: scopeKey, first });
    }
  }

  private async readAll(scopeKey: string, snapshot: Ok): Promise<void> {
    const target = targetOf(snapshot);
    const allowed = snapshot.tracker?.consent === 'allowed';
    const keys = new Set<string>();
    for (const task of snapshot.tasks) {
      if (task.archived) continue;
      if (this.needs(task) && task.tracker !== null) keys.add(task.tracker.key);
      for (const key of task.trackerDepends) keys.add(key);
    }
    if (allowed) for (const key of keys) void this.call(target, key, { owner: scopeKey });
    for (const task of snapshot.tasks) if (!task.archived) await this.readOthers(scopeKey, target.home, task, false);
  }

  // The panel of a view opened, or "Refresh tasks".
  async refresh(scopeKey: string, directory: string): Promise<void> {
    const snapshot = await this.snapshot(directory, scopeKey);
    // In a seh directory a project without a tracker can depend on one that has.
    if (snapshot.state !== 'ok' || (snapshot.seh === undefined ? snapshot.tracker === null : snapshot.seh.project === null)) return;
    const target = targetOf(snapshot);
    this.panels.set(scopeKey, { ...target, directory, writes: await this.writesOf(target) });
    await this.readAll(scopeKey, snapshot);
  }

  close(scopeKey: string): void {
    this.panels.delete(scopeKey);
    this.deps.runner.drop(scopeKey);
  }

  private async writesOf(target: Target): Promise<string> {
    return JSON.stringify((await this.config(target).catch(() => null))?.writes ?? null);
  }

  // The config of an open panel may have changed: parts switched on are read.
  async configChanged(scopeKey: string): Promise<void> {
    const panel = this.panels.get(scopeKey);
    if (panel === undefined || (await this.writesOf(panel)) === panel.writes) return;
    await this.refresh(scopeKey, panel.directory);
  }

  // A task was opened: it and what it depends on go first.
  async open(scopeKey: string, directory: string, taskKey: string): Promise<void> {
    const snapshot = await this.snapshot(directory, scopeKey);
    if (snapshot.state !== 'ok') return;
    const task = snapshot.tasks.find((t) => t.key === taskKey);
    if (task === undefined) return;
    const target = targetOf(snapshot);
    await this.readOthers(scopeKey, target.home, task, true);
    if (snapshot.tracker?.consent !== 'allowed') return;
    for (const key of task.trackerDepends) void this.call(target, key, { owner: scopeKey, first: true });
    if (this.needs(task) && task.tracker !== null) void this.call(target, task.tracker.key, { owner: scopeKey, first: true });
  }

  private readLinked(snapshot: SehSnapshotDto, taskKeys: string[]): void {
    if (snapshot.state !== 'ok' || snapshot.tracker?.consent !== 'allowed' || !snapshot.tracker.always) return;
    for (const taskKey of taskKeys) {
      const task = snapshot.tasks.find((t) => isTaskKey(t, taskKey));
      if (task !== undefined && this.needs(task) && task.tracker !== null) void this.call(targetOf(snapshot), task.tracker.key, {});
    }
  }

  // A turn ended in a session linked to these tasks.
  async turnEnded(directory: string, links: { root: string; taskKey: string }[]): Promise<void> {
    if (links.length === 0) return;
    const { sehDir } = await locatePlace(directory);
    if (sehDir === null) {
      const snapshot = await this.ok('', directory);
      if (snapshot !== null) this.readLinked(snapshot, links.filter((l) => l.root === snapshot.root).map((l) => l.taskKey));
      return;
    }
    // Each task in its own project, whatever project is shown. A project's links can be under more than one directory.
    const real = await realpath(sehDir).catch(() => sehDir);
    for (const entry of (await readRegistry(sehDir)).entries) {
      const roots = [entry.taskDir, entry.dir, path.join(real, 'projects', entry.name)];
      const keys = links.filter((l) => roots.includes(l.root)).map((l) => l.taskKey);
      if (keys.length === 0) continue;
      this.readLinked(await readSehViewSnapshot(directory, sehDir, { project: () => entry.name, tracker: this.hooks }), keys);
    }
  }

  async show(scopeKey: string, directory: string, taskKey: string, label: string): Promise<void> {
    const snapshot = await this.ok(scopeKey, directory);
    const task = snapshot?.tasks.find((t) => t.key === taskKey);
    if (snapshot === null || !task?.tracker || label === '') return;
    void this.call(targetOf(snapshot), task.tracker.key, { userRequest: label, owner: scopeKey, first: true });
  }

  async openKey(scopeKey: string, directory: string, key: string, label: string): Promise<SehOpenKeyResult> {
    const refused = (kind: 'consent' | 'other'): SehOpenKeyResult => ({ ok: false, failure: { kind, line: null, program: null } });
    const snapshot = await this.ok(scopeKey, directory);
    if (snapshot === null || snapshot.tracker === null || label === '' || !new RegExp(snapshot.tracker.keyPattern).test(key)) return refused('other');
    const local = snapshot.tasks.find((t) => isTaskKey(t, key));
    if (local !== undefined) return { ok: true, taskKey: local.key };
    if (snapshot.tracker.consent !== 'allowed') return refused('consent');
    const target = targetOf(snapshot);
    const result = await this.call(target, key, { userRequest: label, owner: scopeKey, first: true });
    if (result === null) return refused('other');
    if (!result.ok) return { ok: false, failure: result.failure };
    this.deps.settings.addKey(target.root, key);
    this.changed(target);
    return { ok: true, taskKey: key };
  }

  async removeKey(directory: string, key: string, scopeKey = ''): Promise<void> {
    const target = await this.target(scopeKey, directory);
    if (target === null) return;
    this.deps.settings.removeKey(target.root, key);
    this.changed(target);
  }

  // "Undo" of a removal: what was read is still held.
  async restoreKey(directory: string, key: string, scopeKey = ''): Promise<void> {
    const target = await this.target(scopeKey, directory);
    const tracker = target === null ? null : await this.config(target);
    if (target === null || tracker === null || !tracker.key.test(key)) return;
    this.deps.settings.addKey(target.root, key);
    this.changed(target);
  }

  // What was read, or is being read, under a consent is gone.
  private forget(consent: string): void {
    this.deps.runner.cancel(consent);
    for (const of of this.held.values()) {
      for (const [key, entry] of of) if (entry.consent === consent) of.delete(key);
    }
  }

  async allow(directory: string, scopeKey = ''): Promise<void> {
    const target = await this.target(scopeKey, directory);
    const tracker = target === null ? null : await this.config(target);
    if (target === null || tracker === null) return;
    const consent = consentOf(target, tracker);
    this.forget(consent);
    this.deps.settings.allow(consent, await scriptsSignature(target.home, tracker.address));
    // The panel that asked reads next, with `refresh`.
    this.changed(target);
    if (target.project === null) return;
    // Other views of covered projects fill without a refresh.
    for (const [key, panel] of this.panels) {
      if (key !== scopeKey && panel.home === target.home) void this.refresh(key, panel.directory).catch(() => undefined);
    }
  }

  async withdraw(directory: string, scopeKey = ''): Promise<void> {
    const target = await this.target(scopeKey, directory);
    const tracker = target === null || target.project === null ? null : await this.config(target);
    if (target === null || (target.project !== null && tracker === null)) return;
    const consent = tracker === null ? target.root : consentOf(target, tracker);
    this.deps.settings.withdraw(consent);
    this.forget(consent);
    this.changed(target);
  }
}
