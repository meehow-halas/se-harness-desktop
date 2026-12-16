import { describe, expect, it } from 'vitest';
import { DEFAULT_LAYOUT, layoutJson, parseLayout, togglePane } from '../../src/renderer/shells/sessionLayout';
import { kindAction, kindLabel } from '../../src/renderer/shells/sidePaneHints';
import { matchShortcut, menuItemEnabled, parseMenuCommand, electronAccelerator, shortcutGroups } from '../../src/shared/shortcuts';

// The Changes kind (050): stored kind, the Terminal | Files | Changes switch logic and its chord.
describe('Changes side-pane kind', () => {
  it('a stored changes kind is kept; an unknown one falls back to the shell', () => {
    expect(parseLayout({ kind: 'changes' }).kind).toBe('changes');
    expect(parseLayout({ kind: 'files' }).kind).toBe('files');
    expect(parseLayout({ kind: 'diff' }).kind).toBe('shell');
    expect(parseLayout({ kind: 7 }).kind).toBe('shell');
    expect(parseLayout(undefined)).toEqual(DEFAULT_LAYOUT);
    expect(layoutJson({ ...DEFAULT_LAYOUT, kind: 'changes' })).toMatchObject({ kind: 'changes' });
  });

  it('the chord shows Changes when hidden, hides it when shown, and switches from Files', () => {
    const hidden = { ...DEFAULT_LAYOUT, kind: 'shell' as const, shellShown: false };
    expect(togglePane(hidden, 'changes')).toMatchObject({ kind: 'changes', shellShown: true });
    expect(togglePane({ ...hidden, kind: 'changes', shellShown: true }, 'changes')).toMatchObject({ kind: 'changes', shellShown: false });
    expect(togglePane({ ...hidden, kind: 'files', shellShown: true }, 'changes')).toMatchObject({ kind: 'changes', shellShown: true });
    expect(togglePane({ ...hidden, kind: 'changes', shellShown: true }, 'files')).toMatchObject({ kind: 'files', shellShown: true });
  });

  it('its tooltip uses the Changes chord, and the chord is Cmd+Shift+D on macOS, Ctrl+Shift+D on Linux (057)', () => {
    expect(kindAction('changes')).toBe('changes');
    expect(kindLabel('changes')).toBe('Changes');
    const mac = matchShortcut({ code: 'KeyD', metaKey: true, ctrlKey: false, shiftKey: true, altKey: false }, 'mac');
    const linux = matchShortcut({ code: 'KeyD', metaKey: false, ctrlKey: true, shiftKey: true, altKey: false }, 'linux');
    expect(mac).toEqual({ action: 'changes' });
    expect(linux).toEqual({ action: 'changes' });
    expect(matchShortcut({ code: 'KeyD', metaKey: true, ctrlKey: false, shiftKey: false, altKey: false }, 'mac')).toEqual({ action: 'toggleSidePaneMode' });
    expect(matchShortcut({ code: 'KeyG', metaKey: true, ctrlKey: false, shiftKey: true, altKey: false }, 'mac')).toEqual({ action: 'worktrees' });
    expect(parseMenuCommand('changes')).toEqual({ action: 'changes' });
    expect(electronAccelerator('changes', 'mac')).toBe('Shift+Cmd+D');
  });

  it('is listed in the shortcut list next to Files, and enabled only in an open session', () => {
    const rows = shortcutGroups('mac').flatMap((g) => g.rows.map((r) => r.label));
    expect(rows).toContain('Switch between session and changes');
    expect(menuItemEnabled('changes', { sessionOpen: true, canvas: false, hasWorkspace: true })).toBe(true);
    expect(menuItemEnabled('changes', { sessionOpen: false, canvas: true, hasWorkspace: true, paneOpen: true })).toBe(false);
  });
});
