import type { ITerminalOptions, ITheme } from '@xterm/xterm';

// The open terminal's colours and font (017), read from the tokens of the current theme.

export type ReadToken = (token: string) => string;

const ANSI = ['black', 'red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white'] as const;

export function terminalTheme(read: ReadToken): ITheme {
  const colour = (name: string): string => read(`--term-${name}`).trim();
  const theme: ITheme = {
    background: colour('bg'),
    foreground: colour('fg'),
    cursor: colour('cursor'),
    cursorAccent: colour('bg'),
    selectionBackground: colour('selection'),
  };
  for (const name of ANSI) {
    theme[name] = colour(name);
    theme[`bright${name[0].toUpperCase()}${name.slice(1)}` as `bright${Capitalize<typeof name>}`] = colour(`bright-${name}`);
  }
  return theme;
}

export function terminalLook(
  read: ReadToken,
): Pick<ITerminalOptions, 'theme' | 'fontFamily' | 'fontSize' | 'minimumContrastRatio' | 'scrollback'> {
  // The minimum contrast covers colours the harness sends directly (023); xterm.js halves it for dim text.
  // No xterm scrollback: the history lives in tmux (with its own scrollbar), and with scrollback the fit addon keeps
  // an empty strip for xterm's scrollbar at the right edge.
  return { theme: terminalTheme(read), fontFamily: read('--font-mono').trim(), fontSize: 13, minimumContrastRatio: 4.5, scrollback: 0 };
}

type Observer = new (callback: () => void) => {
  observe(target: Node, options: MutationObserverInit): void;
  disconnect(): void;
};

// Calls back after the theme attribute on the root changes (theme.ts sets it). The result stops following.
export function followTheme(root: Node, onChange: () => void, Watch: Observer = MutationObserver): () => void {
  const observer = new Watch(onChange);
  observer.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}
