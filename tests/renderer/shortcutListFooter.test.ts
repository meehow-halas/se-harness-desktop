// @vitest-environment jsdom
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ShortcutListDialog } from '../../src/renderer/projects/ShortcutListDialog';

// The footer names the interrupt chord of the platform: Control+C (⌃C) on macOS, Ctrl+C elsewhere.
const footer = (platform: 'mac' | 'linux'): string => {
  const html = renderToStaticMarkup(createElement(ShortcutListDialog, { platform, hasWorkspace: true, onClose: () => undefined }));
  return html.match(/<p class="shortcut-list__footer">([^<]*)<\/p>/)?.[1] ?? '';
};

describe('shortcut list footer (per platform)', () => {
  it('uses the macOS Control chord on macOS', () => {
    expect(footer('mac')).toBe('In a terminal, Esc and ⌃C always go to the harness.');
  });
  it('uses Ctrl+C on Linux', () => {
    expect(footer('linux')).toBe('In a terminal, Esc and Ctrl+C always go to the harness.');
  });
});
