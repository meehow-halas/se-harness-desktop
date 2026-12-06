// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { ShortcutListDialog } from '../../src/renderer/projects/ShortcutListDialog';

// The footer names the interrupt chord of the platform: Control+C (⌃C) on macOS, Ctrl+C elsewhere.
// The dialog renders in a portal (026 D5), so the footer is read from the document body.
async function footer(platform: 'mac' | 'linux'): Promise<string> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => {
    root.render(createElement(ShortcutListDialog, { platform, hasWorkspace: true, onClose: () => undefined }));
  });
  const text = document.body.querySelector('.shortcut-list__footer')?.textContent ?? '';
  await act(async () => root.unmount());
  container.remove();
  return text;
}

describe('shortcut list footer (per platform)', () => {
  it('uses the macOS Control chord on macOS', async () => {
    expect(await footer('mac')).toBe('In a terminal, Esc and ⌃C always go to the harness.');
  });
  it('uses Ctrl+C on Linux', async () => {
    expect(await footer('linux')).toBe('In a terminal, Esc and Ctrl+C always go to the harness.');
  });
});
