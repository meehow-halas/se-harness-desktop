// The app theme (017): the user's choice, and the colours the main process needs. The renderer takes all its colours
// from styles/tokens.css; the values here mirror --color-canvas, --term-bg and --term-fg (a test keeps them equal).

export type ThemeChoice = 'system' | 'light' | 'dark';
// What is shown, and what a harness is told: never "system".
export type ResolvedTheme = 'light' | 'dark';

// Key in the `settings` table.
export const THEME_KEY = 'appearance.theme';

export const THEME_CHOICES: readonly ThemeChoice[] = ['system', 'light', 'dark'];

// A missing or unknown stored value is System.
export function parseThemeChoice(value: unknown): ThemeChoice {
  return value === 'light' || value === 'dark' ? value : 'system';
}

export const THEME_COLOURS: Readonly<Record<ResolvedTheme, { canvas: string; termBg: string; termFg: string }>> = {
  light: { canvas: '#f7f7f7', termBg: '#ffffff', termFg: '#141414' },
  dark: { canvas: '#1a1a1a', termBg: '#1a1a1a', termFg: '#f2f2f2' },
};

// The tmux `window-style` value: a pane with no client attached still answers colour queries with these.
export function tmuxWindowStyle(theme: ResolvedTheme): string {
  return `bg=${THEME_COLOURS[theme].termBg},fg=${THEME_COLOURS[theme].termFg}`;
}

// The light / dark mode report of terminal mode 2031. xterm.js does not send it, so the app does.
export function colourSchemeReport(theme: ResolvedTheme): string {
  return `\x1b[?997;${theme === 'dark' ? 1 : 2}n`;
}
