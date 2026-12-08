import { describe, expect, it } from 'vitest';
import { kindLabel, kindTooltip, modeButtonLabel, shellButtonLabel, shellButtonTooltip } from '../../src/renderer/shells/sidePaneHints';
import { primaryChord, type ShortcutPlatform } from '../../src/shared/shortcuts';

// 038 R6, R8, D5, D9: side-pane control names and tooltips with chords from the shared table.
describe('side-pane control hints (038)', () => {
  it('names the action for the displayed mode, with the mode chord', () => {
    expect(modeButtonLabel(true, 'mac')).toBe('Switch to full view (⌘D)');
    expect(modeButtonLabel(false, 'mac')).toBe('Switch to split view (⌘D)');
    expect(modeButtonLabel(true, 'linux')).toBe('Switch to full view (Ctrl+Shift+D)');
    expect(modeButtonLabel(false, 'linux')).toBe('Switch to split view (Ctrl+Shift+D)');
  });

  it('shows the Terminal and Files chords in the switch tooltips, with plain labels as names', () => {
    expect(kindTooltip('shell', 'mac')).toBe('Terminal (⌘J)');
    expect(kindTooltip('files', 'mac')).toBe('Files (⇧⌘F)');
    expect(kindLabel('shell')).toBe('Terminal');
    expect(kindLabel('files')).toBe('Files');
    const linux: ShortcutPlatform = 'linux';
    expect(kindTooltip('shell', linux)).toBe(`Terminal (${primaryChord('toggleShell', linux)})`);
    expect(kindTooltip('files', linux)).toBe(`Files (${primaryChord('files', linux)})`);
    expect(kindTooltip('files', linux)).toBe('Files (Ctrl+Shift+E)');
  });

  it('follows the shell state in the session-bar shell button', () => {
    expect(shellButtonTooltip(false, 'mac')).toBe('Open shell (⌘J)');
    expect(shellButtonTooltip(true, 'mac')).toBe('Hide shell (⌘J)');
    expect(shellButtonTooltip(false, 'linux')).toBe('Open shell (Ctrl+Shift+T)');
    expect(shellButtonLabel(false)).toBe('Open shell');
    expect(shellButtonLabel(true)).toBe('Hide shell');
  });
});
