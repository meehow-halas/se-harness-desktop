// Sets data-theme on the root element from the OS colour scheme and keeps it in sync when the OS changes.
// The colour tokens in styles/tokens.css select on data-theme.

export interface ColorSchemeQuery {
  readonly matches: boolean;
  addEventListener(type: 'change', listener: (event: { matches: boolean }) => void): void;
}

export interface ThemeTarget {
  setAttribute(name: string, value: string): void;
}

export function applySystemTheme(query: ColorSchemeQuery, target: ThemeTarget): void {
  const apply = (dark: boolean): void => target.setAttribute('data-theme', dark ? 'dark' : 'light');
  apply(query.matches);
  query.addEventListener('change', (event) => apply(event.matches));
}
