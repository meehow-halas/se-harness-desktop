import {
  BUILT_IN_DEFAULTS,
  builtInId,
  type BuiltInKind,
  type HarnessProfile,
  type ProfileInput,
  ProfileStore,
} from './profiles';
import { compareVersions, harnessStatus, type HarnessKind, MINIMUM_VERSIONS, type VersionStatus } from './versions';

// What the service needs from the outside: path lookup on the imported PATH, and `<file> --version`.
export interface HarnessProbe {
  resolve(command: string): string | null;
  version(file: string, kind: HarnessKind): Promise<string | null>;
}

export interface ProfileWithStatus {
  profile: HarnessProfile;
  status: VersionStatus;
}

export type TmuxGuard = { allowed: true; version: string } | { allowed: false; reason: string; command: string };

const TMUX_UPDATE_COMMAND = 'brew install tmux (macOS) or sudo apt install tmux (Ubuntu/Debian)';

export class HarnessService {
  constructor(
    private readonly store: ProfileStore,
    private readonly probe: HarnessProbe,
    private readonly testedCursorVersions: readonly string[],
  ) {}

  get(id: string): HarnessProfile | null {
    return this.store.get(id);
  }

  remove(id: string, replacementId?: string): void {
    this.store.remove(id, replacementId);
  }

  // The profile a new project starts with (exactly one).
  setDefault(id: string): void {
    this.store.setDefault(id);
  }

  statusOf(profile: HarnessProfile): VersionStatus {
    if (profile.resolvedPath === null) {
      return { level: 'unavailable', reason: 'Command not found on PATH' };
    }
    const kind: HarnessKind | null = profile.builtIn;
    if (kind === null) return { level: 'ready' };
    return harnessStatus(kind, profile.detectedVersion, this.testedCursorVersions);
  }

  list(): ProfileWithStatus[] {
    return this.store.list().map((profile) => ({ profile, status: this.statusOf(profile) }));
  }

  // Resolves the path and probes --version, then stores both. Used on create, edit, restore and app start.
  async resolveAndStore(input: ProfileInput): Promise<ProfileWithStatus> {
    const resolvedPath = this.probe.resolve(input.command);
    const kind: HarnessKind | null = input.builtIn ?? null;
    const detectedVersion =
      resolvedPath !== null && kind !== null ? await this.probe.version(resolvedPath, kind) : null;
    const profile = this.store.write(input, { resolvedPath, detectedVersion });
    return { profile, status: this.statusOf(profile) };
  }

  // Creates the three built-ins on first start, with resolved paths. Existing built-ins are left alone.
  async seedBuiltIns(): Promise<void> {
    for (const kind of Object.keys(BUILT_IN_DEFAULTS) as BuiltInKind[]) {
      if (this.store.get(builtInId(kind)) === null) {
        await this.resolveAndStore({ id: builtInId(kind), ...BUILT_IN_DEFAULTS[kind] });
      }
    }
    this.store.ensureDefault();
  }

  // Recreates the built-ins with their default values and resolves their paths again.
  async restoreBuiltIns(): Promise<ProfileWithStatus[]> {
    const out: ProfileWithStatus[] = [];
    for (const kind of Object.keys(BUILT_IN_DEFAULTS) as BuiltInKind[]) {
      out.push(await this.resolveAndStore({ id: builtInId(kind), ...BUILT_IN_DEFAULTS[kind] }));
    }
    return out;
  }

  // Re-resolves and re-probes every profile (app start).
  async refreshAll(): Promise<void> {
    for (const profile of this.store.list()) {
      const { resolvedPath: _path, detectedVersion: _version, ...input } = profile;
      await this.resolveAndStore(input);
    }
  }

  // tmux gate for session start (used by 005): missing or below 3.4 blocks, with the update command.
  async tmuxGuard(): Promise<TmuxGuard> {
    const file = this.probe.resolve('tmux');
    if (file === null) {
      return { allowed: false, reason: 'tmux is not installed.', command: TMUX_UPDATE_COMMAND };
    }
    const version = await this.probe.version(file, 'tmux');
    if (version === null) {
      return { allowed: false, reason: 'tmux version could not be read.', command: TMUX_UPDATE_COMMAND };
    }
    if (compareVersions(version, MINIMUM_VERSIONS.tmux ?? '0') < 0) {
      return {
        allowed: false,
        reason: `tmux ${version} is older than the required ${MINIMUM_VERSIONS.tmux}.`,
        command: TMUX_UPDATE_COMMAND,
      };
    }
    return { allowed: true, version };
  }
}
