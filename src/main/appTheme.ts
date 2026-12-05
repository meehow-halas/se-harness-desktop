import { THEME_KEY, colourSchemeReport, parseThemeChoice, tmuxWindowStyle, type ResolvedTheme, type ThemeChoice } from '../shared/theme';

// The parts of Electron's nativeTheme the app theme uses.
export interface NativeThemePort {
  themeSource: ThemeChoice;
  readonly shouldUseDarkColors: boolean;
  on(event: 'updated', listener: () => void): unknown;
}

export interface AppThemeDeps {
  nativeTheme: NativeThemePort;
  settings: { get(key: string, fallback?: string): unknown };
}

export interface ThemeFollowers {
  // Applies window-style to the running tmux server; resolves when tmux has it.
  styleTerminals(style: string): Promise<unknown>;
  // Writes to the attached terminal, if one is open.
  notifyOpenTerminal(data: string): void;
  paintWindow(theme: ResolvedTheme): void;
}

// One theme setting drives nativeTheme.themeSource (017): native parts and the renderer follow nativeTheme, so they
// never disagree. Harnesses get the resolved light / dark value.
export class AppTheme {
  private followers: ThemeFollowers | null = null;
  private applied: ResolvedTheme;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private readonly deps: AppThemeDeps) {
    this.reload();
    this.applied = this.resolved();
    deps.nativeTheme.on('updated', () => this.onUpdated());
  }

  // Reads the stored choice: at start, before the first window, and after each write of the setting.
  reload(): void {
    this.deps.nativeTheme.themeSource = parseThemeChoice(this.deps.settings.get(THEME_KEY, 'system'));
  }

  resolved(): ResolvedTheme {
    return this.deps.nativeTheme.shouldUseDarkColors ? 'dark' : 'light';
  }

  // Followers start with the current theme: a tmux server left running may still hold the other one.
  follow(followers: ThemeFollowers): void {
    this.followers = followers;
    this.applied = this.resolved();
    followers.paintWindow(this.applied);
    this.restyle(this.applied, false);
  }

  // Resolves when every restyle asked for so far is done.
  settled(): Promise<unknown> {
    return this.queue;
  }

  private onUpdated(): void {
    const next = this.resolved();
    // nativeTheme also reports changes that keep light / dark (contrast, accent).
    if (next === this.applied) return;
    this.applied = next;
    this.followers?.paintWindow(next);
    this.restyle(next, true);
  }

  // tmux first, then the notification, so a harness that asks again gets the new colours. One at a time, in order.
  private restyle(theme: ResolvedTheme, notify: boolean): void {
    const followers = this.followers;
    if (!followers) return;
    this.queue = this.queue
      .then(() => followers.styleTerminals(tmuxWindowStyle(theme)))
      .catch((err: unknown) => console.warn('The terminal colours could not be set:', err))
      .then(() => {
        if (notify) followers.notifyOpenTerminal(colourSchemeReport(theme));
      })
      .catch((err: unknown) => console.warn('The terminal could not be told about the theme:', err));
  }
}
