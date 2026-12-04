import { describe, expect, it } from 'vitest';
import { applySystemTheme, type ColorSchemeQuery } from '../../src/renderer/theme';

// Stub of matchMedia('(prefers-color-scheme: dark)') with a way to fire an OS change.
function stubQuery(initialDark: boolean) {
  const listeners: Array<(e: { matches: boolean }) => void> = [];
  const query: ColorSchemeQuery & { osChange(dark: boolean): void } = {
    matches: initialDark,
    addEventListener: (_type, listener) => {
      listeners.push(listener);
    },
    osChange(dark) {
      (this as { matches: boolean }).matches = dark;
      listeners.forEach((l) => l({ matches: dark }));
    },
  };
  return query;
}

function stubRoot() {
  const attrs: Record<string, string> = {};
  return {
    attrs,
    target: { setAttribute: (name: string, value: string) => void (attrs[name] = value) },
  };
}

describe('applySystemTheme', () => {
  it('sets the theme from the OS scheme at start', () => {
    const dark = stubRoot();
    applySystemTheme(stubQuery(true), dark.target);
    expect(dark.attrs['data-theme']).toBe('dark');

    const light = stubRoot();
    applySystemTheme(stubQuery(false), light.target);
    expect(light.attrs['data-theme']).toBe('light');
  });

  it('switches live when the OS scheme changes, both ways, without a new start', () => {
    const query = stubQuery(false);
    const root = stubRoot();
    applySystemTheme(query, root.target);
    query.osChange(true);
    expect(root.attrs['data-theme']).toBe('dark');
    query.osChange(false);
    expect(root.attrs['data-theme']).toBe('light');
  });
});
