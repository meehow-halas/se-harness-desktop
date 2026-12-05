// The terminal colour tokens of the current theme, for previews that must check contrast (023).
import { useMemo, useSyncExternalStore } from 'react';
import { followTheme, type ReadToken } from '../terminal/terminalTheme';

export type { ReadToken };

const subscribe = (onChange: () => void): (() => void) => followTheme(document.documentElement, onChange);
// Static markup (tests) has no document: no tokens, so colours stay as they are.
const noTheme = (): string => '';
const themeNow = (): string => document.documentElement.getAttribute('data-theme') ?? '';

// A new reader per theme, so a theme switch renders the previews again with the new values.
export function useTermRead(): ReadToken {
  const theme = useSyncExternalStore(subscribe, themeNow, noTheme);
  // `theme` is not read inside: it is a dependency only to drop the cache.
  return useMemo(() => {
    const seen = new Map<string, string>();
    return (token: string): string => {
      if (typeof document === 'undefined') return '';
      let value = seen.get(token);
      if (value === undefined) {
        value = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
        // An empty value means the style sheet is not applied yet: ask again next time.
        if (value !== '') seen.set(token, value);
      }
      return value;
    };
  }, [theme]);
}
