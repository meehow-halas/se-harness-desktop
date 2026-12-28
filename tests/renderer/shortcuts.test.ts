import { describe, expect, it } from 'vitest';
import { chordsFor, electronAccelerator, isMenuStateDto, matchShortcut, menuItemEnabled, parseMenuCommand, SHORTCUT_BINDINGS, shortcutGroups, type ShortcutKeyLike, type ShortcutPlatform } from '../../src/shared/shortcuts';
import { archiveNeighbourTarget, cycleSessionTarget, filterPalette, frameOrder, nextNeedsInput, type PaletteItem } from '../../src/renderer/projects/shortcutTargets';

const press = (code: string, mods: Partial<Omit<ShortcutKeyLike, 'code'>> = {}): ShortcutKeyLike => ({
  code,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
});

describe('matchShortcut (018 table)', () => {
  it.each([
    ['mac Cmd+N', press('KeyN', { metaKey: true }), 'mac', { action: 'newSession' }],
    ['linux Ctrl+Shift+N', press('KeyN', { ctrlKey: true, shiftKey: true }), 'linux', { action: 'newSession' }],
    ['mac Cmd+W', press('KeyW', { metaKey: true }), 'mac', { action: 'backToCanvas' }],
    ['mac Cmd+Shift+W is archive session (048)', press('KeyW', { metaKey: true, shiftKey: true }), 'mac', { action: 'archiveSession' }],
    ['linux Ctrl+Shift+W is archive session (048)', press('KeyW', { ctrlKey: true, shiftKey: true }), 'linux', { action: 'archiveSession' }],
    ['linux Ctrl+W is back to canvas (048)', press('KeyW', { ctrlKey: true }), 'linux', { action: 'backToCanvas' }],
    ['mac Ctrl+Tab', press('Tab', { ctrlKey: true }), 'mac', { action: 'nextSession' }],
    ['linux Ctrl+Shift+Tab', press('Tab', { ctrlKey: true, shiftKey: true }), 'linux', { action: 'previousSession' }],
    ['mac Cmd+Shift+]', press('BracketRight', { metaKey: true, shiftKey: true }), 'mac', { action: 'nextSession' }],
    ['mac Cmd+Shift+[', press('BracketLeft', { metaKey: true, shiftKey: true }), 'mac', { action: 'previousSession' }],
    ['mac Cmd+K', press('KeyK', { metaKey: true }), 'mac', { action: 'palette' }],
    ['linux Ctrl+Shift+K', press('KeyK', { ctrlKey: true, shiftKey: true }), 'linux', { action: 'palette' }],
    ['mac Cmd+Shift+J', press('KeyJ', { metaKey: true, shiftKey: true }), 'mac', { action: 'nextNeedsInput' }],
    ['linux Ctrl+,', press('Comma', { ctrlKey: true }), 'linux', { action: 'settings' }],
    ['mac Cmd+F', press('KeyF', { metaKey: true }), 'mac', { action: 'search' }],
    ['linux Ctrl+Shift+B', press('KeyB', { ctrlKey: true, shiftKey: true }), 'linux', { action: 'focusBar' }],
    ['mac Cmd+=', press('Equal', { metaKey: true }), 'mac', { action: 'zoomIn' }],
    ['linux Ctrl+0', press('Digit0', { ctrlKey: true }), 'linux', { action: 'zoomReset' }],
    ['mac Cmd+3 is no app chord (jump to session was removed)', press('Digit3', { metaKey: true }), 'mac', null],
    ['mac Cmd+J toggles the Terminal pane', press('KeyJ', { metaKey: true }), 'mac', { action: 'toggleShell' }],
    ['mac Cmd+Shift+T still toggles the Terminal pane', press('KeyT', { metaKey: true, shiftKey: true }), 'mac', { action: 'toggleShell' }],
    ['mac Cmd+T toggles the Terminal pane', press('KeyT', { metaKey: true }), 'mac', { action: 'toggleShell' }],
    ['linux Ctrl+T is no app chord (harness and shell keep it)', press('KeyT', { ctrlKey: true }), 'linux', null],
    ['linux Meta+T is no app chord', press('KeyT', { metaKey: true }), 'linux', null],
    ['linux Ctrl+Shift+T still toggles the Terminal pane', press('KeyT', { ctrlKey: true, shiftKey: true }), 'linux', { action: 'toggleShell' }],
    ['mac Ctrl+J is no app chord (the terminal line feed)', press('KeyJ', { ctrlKey: true }), 'mac', null],
    ['linux Ctrl+J is no app chord (the terminal line feed)', press('KeyJ', { ctrlKey: true }), 'linux', null],
    ['linux Meta+J is no app chord (Cmd+J is macOS only)', press('KeyJ', { metaKey: true }), 'linux', null],
    ['mac Cmd+` switches focus between session and side pane', press('Backquote', { metaKey: true }), 'mac', { action: 'switchFocus' }],
    ['linux Ctrl+` switches focus between session and side pane', press('Backquote', { ctrlKey: true }), 'linux', { action: 'switchFocus' }],
    ['mac Cmd+Shift+` is no app chord', press('Backquote', { metaKey: true, shiftKey: true }), 'mac', null],
    ['linux Ctrl+Shift+` is no app chord', press('Backquote', { ctrlKey: true, shiftKey: true }), 'linux', null],
    ['mac Ctrl+` is no app chord on macOS', press('Backquote', { ctrlKey: true }), 'mac', null],
    ['mac Cmd+Alt+` is no app chord', press('Backquote', { metaKey: true, altKey: true }), 'mac', null],
  ])('%s', (_label, event, platform, expected) => {
    expect(matchShortcut(event, platform as 'mac' | 'linux')).toEqual(expected);
  });

  it('matches Shift chords by physical key on a non-US layout (event.key differs, event.code does not)', () => {
    // German layout: Shift+7 types "/" and Shift+8 types "(", but the physical keys are Digit7 / Slash.
    const shiftSlash = { ...press('Slash', { ctrlKey: true, shiftKey: true }) };
    expect(matchShortcut(shiftSlash, 'linux')).toEqual({ action: 'shortcutList' });
  });

  it.each([
    ['linux plain Ctrl+K reaches the harness', press('KeyK', { ctrlKey: true }), 'linux'],
    ['linux plain Ctrl+N reaches the harness', press('KeyN', { ctrlKey: true }), 'linux'],
    ['linux Ctrl+C reaches the harness', press('KeyC', { ctrlKey: true }), 'linux'],
    ['linux Esc reaches the harness', press('Escape'), 'linux'],
    ['mac Cmd+Q is not an app chord', press('KeyQ', { metaKey: true }), 'mac'],
    ['mac Cmd+Alt+K is not an app chord', press('KeyK', { metaKey: true, altKey: true }), 'mac'],
    ['mac Cmd+Ctrl+K is not an app chord', press('KeyK', { metaKey: true, ctrlKey: true }), 'mac'],
    ['mac Cmd+Shift+N is not New session', press('KeyN', { metaKey: true, shiftKey: true }), 'mac'],
  ])('%s', (_label, event, platform) => {
    expect(matchShortcut(event, platform as 'mac' | 'linux')).toBeNull();
  });

  it.each([
    ['mac Cmd+Shift+F is Files', press('KeyF', { metaKey: true, shiftKey: true }), 'mac', { action: 'files' }],
    ['linux Ctrl+Shift+E is Files', press('KeyE', { ctrlKey: true, shiftKey: true }), 'linux', { action: 'files' }],
    ['linux Ctrl+Shift+F is search, not Files', press('KeyF', { ctrlKey: true, shiftKey: true }), 'linux', { action: 'search' }],
    ['mac Cmd+Shift+E is not Files', press('KeyE', { metaKey: true, shiftKey: true }), 'mac', null],
    ['linux Ctrl+E is not Files', press('KeyE', { ctrlKey: true }), 'linux', null],
  ])('%s (031 Files chord)', (_label, event, platform, expected) => {
    expect(matchShortcut(event, platform as 'mac' | 'linux')).toEqual(expected);
  });

  it('lists the Files chord per platform', () => {
    expect(chordsFor('files', 'mac')).toEqual(['⇧⌘F']);
    expect(chordsFor('files', 'linux')).toEqual(['Ctrl+Shift+E']);
    expect(chordsFor('search', 'mac')).toEqual(['⌘F']);
    expect(electronAccelerator('files', 'mac')).toBe('Shift+Cmd+F');
    expect(electronAccelerator('search', 'mac')).toBe('Cmd+F');
  });
});

describe('shortcut list and menu (one map)', () => {
  it('shows Linux chords with Ctrl+Shift where the table says so and mac symbols otherwise', () => {
    expect(chordsFor('newSession', 'linux')).toEqual(['Ctrl+Shift+N']);
    expect(chordsFor('newSession', 'mac')).toEqual(['⌘N']);
    expect(chordsFor('nextSession', 'mac')).toEqual(['⌃Tab', '⇧⌘]']);
    expect(chordsFor('previousSession', 'linux')).toEqual(['Ctrl+Shift+Tab', 'Ctrl+Shift+[']);
    expect(chordsFor('backToCanvas', 'mac')).toEqual(['⌘W']);
    expect(chordsFor('backToCanvas', 'linux')).toEqual(['Ctrl+W']);
    expect(chordsFor('archiveSession', 'mac')).toEqual(['⇧⌘W']);
    expect(chordsFor('archiveSession', 'linux')).toEqual(['Ctrl+Shift+W']);
    expect(electronAccelerator('archiveSession', 'mac')).toBe('Shift+Cmd+W');
    expect(electronAccelerator('backToCanvas', 'mac')).toBe('Cmd+W');
  });

  it('lists Archive session and the new Back to canvas chord in the Sessions group', () => {
    const sessions = shortcutGroups('mac').find((g) => g.title === 'Sessions');
    expect(sessions?.rows).toContainEqual({ label: 'Back to canvas', chords: ['⌘W'] });
    expect(sessions?.rows).toContainEqual({ label: 'Archive session', chords: ['⇧⌘W'] });
  });

  it('lists only the current platform keys in five groups, with the review notes keys (060)', () => {
    const linux = JSON.stringify(shortcutGroups('linux'));
    expect(shortcutGroups('linux').map((g) => g.title)).toEqual(['General', 'Sessions', 'Review notes', 'Terminal', 'Canvas']);
    const notes = shortcutGroups('linux').find((g) => g.title === 'Review notes');
    expect(notes?.rows.find((r) => r.label === 'Add review note (Changes, Files or Artifacts)')?.chords).toEqual(['Ctrl+Shift+L']);
    expect(notes?.rows.find((r) => r.label === 'Save the note being edited')?.chords).toEqual(['Enter', 'Ctrl+Enter']);
    expect(linux).not.toContain('⌘');
    expect(JSON.stringify(shortcutGroups('mac'))).not.toContain('Ctrl+');
  });

  it('lists ⌘J first for the Terminal switch on mac, Linux keeps Ctrl+Shift+T only', () => {
    expect(chordsFor('toggleShell', 'mac')).toEqual(['⌘J', '⌘T', '⇧⌘T']);
    expect(chordsFor('toggleShell', 'linux')).toEqual(['Ctrl+Shift+T']);
    expect(chordsFor('files', 'linux')).toEqual(['Ctrl+Shift+E']);
  });

  it('uses Cmd+J as the menu accelerator of the Terminal switch on mac', () => {
    expect(electronAccelerator('toggleShell', 'mac')).toBe('Cmd+J');
    expect(electronAccelerator('toggleShell', 'linux')).toBeUndefined();
  });

  it('builds Electron accelerators from the same table', () => {
    expect(electronAccelerator('palette', 'mac')).toBe('Cmd+K');
    expect(electronAccelerator('nextNeedsInput', 'mac')).toBe('Shift+Cmd+J');
    expect(electronAccelerator('nextSession', 'mac')).toBe('Ctrl+Tab');
    expect(electronAccelerator('palette', 'linux')).toBeUndefined();
  });

  it('the focus switch (033) is a menu command enabled only with a session view open', () => {
    expect(parseMenuCommand('switchFocus')).toEqual({ action: 'switchFocus' });
    const onSession = { sessionOpen: true, canvas: false, hasWorkspace: true };
    const onCanvas = { sessionOpen: false, canvas: true, hasWorkspace: true };
    expect(menuItemEnabled('switchFocus', onSession)).toBe(true);
    expect(menuItemEnabled('switchFocus', onCanvas)).toBe(false);
  });

  it('shows the focus switch chord as ⌘` on mac and Ctrl+` on Linux, with Cmd+` as the menu accelerator', () => {
    expect(chordsFor('switchFocus', 'mac')).toEqual(['⌘`']);
    expect(chordsFor('switchFocus', 'linux')).toEqual(['Ctrl+`']);
    expect(electronAccelerator('switchFocus', 'mac')).toBe('Cmd+`');
  });

  // 038 R7, D7: the side-pane mode chord.
  it('matches Cmd+D on mac and Ctrl+Shift+S on Linux for the side-pane mode, and nothing else on D', () => {
    expect(matchShortcut(press('KeyD', { metaKey: true }), 'mac')).toEqual({ action: 'toggleSidePaneMode' });
    expect(matchShortcut(press('KeyS', { ctrlKey: true, shiftKey: true }), 'linux')).toEqual({ action: 'toggleSidePaneMode' });
    // 057: Ctrl+Shift+D is Changes on Linux, no longer the mode toggle.
    expect(matchShortcut(press('KeyD', { ctrlKey: true, shiftKey: true }), 'linux')).toEqual({ action: 'changes' });
    // Ctrl+D stays EOF for the harness on both platforms.
    expect(matchShortcut(press('KeyD', { ctrlKey: true }), 'linux')).toBeNull();
    expect(matchShortcut(press('KeyD', { ctrlKey: true }), 'mac')).toBeNull();
    // 057: Cmd+Shift+D is Changes on mac, so only Alt+Cmd+D stays unmatched.
    expect(matchShortcut(press('KeyD', { metaKey: true, shiftKey: true }), 'mac')).toEqual({ action: 'changes' });
    expect(matchShortcut(press('KeyD', { metaKey: true, altKey: true }), 'mac')).toBeNull();
  });

  it('lists the side-pane mode chord in the Terminal group and the menu, enabled only with a session open', () => {
    const rowOf = (platform: 'mac' | 'linux') =>
      shortcutGroups(platform).find((g) => g.title === 'Terminal')?.rows.find((r) => r.label === 'Toggle side-pane mode');
    expect(rowOf('mac')?.chords).toEqual(['⌘D']);
    expect(rowOf('linux')?.chords).toEqual(['Ctrl+Shift+S']);
    expect(electronAccelerator('toggleSidePaneMode', 'mac')).toBe('Cmd+D');
    expect(parseMenuCommand('toggleSidePaneMode')).toEqual({ action: 'toggleSidePaneMode' });
    expect(menuItemEnabled('toggleSidePaneMode', { sessionOpen: true, canvas: false, hasWorkspace: true })).toBe(true);
    expect(menuItemEnabled('toggleSidePaneMode', { sessionOpen: false, canvas: true, hasWorkspace: true })).toBe(false);
  });

  // 057: the table is the single source of truth, so a chord moved between actions must never clash on a platform.
  it('table test: no two different actions share a chord on the same platform', () => {
    const platforms: ShortcutPlatform[] = ['mac', 'linux'];
    const clashes: string[] = [];
    for (const platform of platforms) {
      const owners = new Map<string, string>();
      for (const b of SHORTCUT_BINDINGS) {
        if (b.platforms !== undefined && !b.platforms.includes(platform)) continue;
        const chord = `${platform} ${b.mod[platform]} shift=${b.shift[platform]} ${b.code}`;
        const owner = owners.get(chord);
        if (owner !== undefined && owner !== b.action) clashes.push(`${chord}: ${owner} and ${b.action}`);
        owners.set(chord, b.action);
      }
    }
    expect(clashes).toEqual([]);
  });

  // 057: Changes is Cmd/Ctrl+Shift+D, Worktrees is Cmd/Ctrl+Shift+G, on both platforms.
  it('matches Changes to D and Worktrees to G with Shift on each platform, and drops the old G chord for Changes', () => {
    expect(matchShortcut(press('KeyD', { metaKey: true, shiftKey: true }), 'mac')).toEqual({ action: 'changes' });
    expect(matchShortcut(press('KeyG', { metaKey: true, shiftKey: true }), 'mac')).toEqual({ action: 'worktrees' });
    expect(matchShortcut(press('KeyD', { ctrlKey: true, shiftKey: true }), 'linux')).toEqual({ action: 'changes' });
    expect(matchShortcut(press('KeyG', { ctrlKey: true, shiftKey: true }), 'linux')).toEqual({ action: 'worktrees' });
    // Cmd+D without Shift is still the mode toggle, not Changes.
    expect(matchShortcut(press('KeyD', { metaKey: true }), 'mac')).toEqual({ action: 'toggleSidePaneMode' });
    // Old Linux chords: Ctrl+Shift+G no longer opens Changes; Ctrl+Shift+D no longer toggles the mode.
    expect(matchShortcut(press('KeyG', { ctrlKey: true, shiftKey: true }), 'linux')).not.toEqual({ action: 'changes' });
    expect(matchShortcut(press('KeyD', { ctrlKey: true, shiftKey: true }), 'linux')).not.toEqual({ action: 'toggleSidePaneMode' });
  });

  it('shows Changes and Worktrees chords per platform and enables Worktrees in the menu only with a session', () => {
    expect(chordsFor('changes', 'mac')).toEqual(['⇧⌘D']);
    expect(chordsFor('worktrees', 'mac')).toEqual(['⇧⌘G']);
    expect(chordsFor('changes', 'linux')).toEqual(['Ctrl+Shift+D']);
    expect(chordsFor('worktrees', 'linux')).toEqual(['Ctrl+Shift+G']);
    expect(parseMenuCommand('worktrees')).toEqual({ action: 'worktrees' });
    expect(menuItemEnabled('worktrees', { sessionOpen: true, canvas: false, hasWorkspace: true })).toBe(true);
    expect(menuItemEnabled('worktrees', { sessionOpen: false, canvas: true, hasWorkspace: true })).toBe(false);
  });

  // A workspace or project pane that fills the body: back, Terminal and Files act on it; session-only items do not.
  it('enables back, Terminal and Files in the menu for a full-body workspace or project pane', () => {
    const pane = { sessionOpen: false, canvas: false, hasWorkspace: true, paneOpen: true };
    for (const action of ['backToCanvas', 'toggleShell', 'files', 'search'] as const) {
      expect(menuItemEnabled(action, pane)).toBe(true);
      expect(menuItemEnabled(action, { ...pane, paneOpen: false })).toBe(false);
    }
    // Find searches the pane's list or document (120).
    for (const action of ['focusBar', 'switchFocus', 'toggleSidePaneMode', 'zoomIn'] as const) {
      expect(menuItemEnabled(action, pane)).toBe(false);
    }
    expect(isMenuStateDto(pane)).toBe(true);
    expect(isMenuStateDto({ sessionOpen: false, canvas: true, hasWorkspace: false })).toBe(true);
    expect(isMenuStateDto({ ...pane, paneOpen: 'yes' })).toBe(false);
  });

  it('parses menu commands and rejects unknown or out-of-range ones', () => {
    expect(parseMenuCommand('backToCanvas')).toEqual({ action: 'backToCanvas' });
    expect(parseMenuCommand('jumpSession:7')).toBeNull();
    expect(parseMenuCommand('quit')).toBeNull();
  });
});

describe('session targets', () => {
  const frames = [
    { id: 'b', x: 400, y: 0 },
    { id: 'a', x: 0, y: 0 },
    { id: 'c', x: 0, y: 300 },
  ];

  it('orders frames row by row, left to right', () => {
    expect(frameOrder(frames).map((f) => f.id)).toEqual(['a', 'b', 'c']);
  });

  // Workspace B comes first in tile order, so a hardcoded first workspace fails.
  const scoped = [
    { id: 'b1', workspaceId: 'wB' },
    { id: 'a1', workspaceId: 'wA' },
    { id: 'a2', workspaceId: 'wA' },
    { id: 'a3', workspaceId: 'wA' },
    { id: 'c1', workspaceId: 'wC' },
  ];
  const step = (openSessionId: string, direction: 1 | -1, openWorkspaceId: string | null = null) =>
    cycleSessionTarget({ order: scoped, openSessionId, openWorkspaceId, currentWorkspaceId: 'wB', direction })?.id ?? null;

  it('with a session open, cycles only within its workspace, in tile order, and wraps', () => {
    expect(step('a1', 1, 'wA')).toBe('a2');
    expect(step('a2', 1, 'wA')).toBe('a3');
    expect(step('a3', 1, 'wA')).toBe('a1');
    expect(step('a1', -1, 'wA')).toBe('a3');
  });

  it('uses the open session workspace, not the canvas selection', () => {
    expect(cycleSessionTarget({ order: scoped, openSessionId: 'a1', openWorkspaceId: 'wA', currentWorkspaceId: 'wC', direction: 1 })?.id).toBe('a2');
  });

  it('a one-session workspace keeps its only session open', () => {
    expect(step('c1', 1, 'wC')).toBe('c1');
    expect(step('c1', -1, 'wC')).toBe('c1');
  });

  it('an open session missing from the loaded list goes to the first or last loaded session of its workspace', () => {
    expect(step('gone', 1, 'wA')).toBe('a1');
    expect(step('gone', -1, 'wA')).toBe('a3');
  });

  it('an open session missing from the list with no loaded session in its workspace does nothing', () => {
    expect(step('gone', 1, 'wZ')).toBeNull();
    expect(step('gone', -1, null)).toBeNull();
  });

  it('from the canvas: next takes the first and previous the last session of the current workspace', () => {
    const order3 = [
      { id: 's1', workspaceId: 'w1' },
      { id: 's2', workspaceId: 'w1' },
      { id: 's3', workspaceId: 'w2' },
    ];
    expect(cycleSessionTarget({ order: order3, openSessionId: null, openWorkspaceId: null, currentWorkspaceId: 'w1', direction: 1 })?.id).toBe('s1');
    expect(cycleSessionTarget({ order: order3, openSessionId: null, openWorkspaceId: null, currentWorkspaceId: 'w1', direction: -1 })?.id).toBe('s2');
    expect(cycleSessionTarget({ order: order3, openSessionId: null, openWorkspaceId: null, currentWorkspaceId: 'w9', direction: 1 })?.id).toBe('s1');
    expect(cycleSessionTarget({ order: [], openSessionId: null, openWorkspaceId: null, currentWorkspaceId: 'w1', direction: 1 })).toBeNull();
  });

  it('next needing input crosses projects in tree order, wraps and skips the open session', () => {
    const entries = [
      { id: 'a', needsInput: true },
      { id: 'b', needsInput: false },
      { id: 'c', needsInput: true },
    ];
    expect(nextNeedsInput({ entries, openSessionId: 'a' })).toEqual({ kind: 'open', sessionId: 'c' });
    expect(nextNeedsInput({ entries, openSessionId: 'c' })).toEqual({ kind: 'open', sessionId: 'a' });
    expect(nextNeedsInput({ entries, openSessionId: 'b' })).toEqual({ kind: 'open', sessionId: 'c' });
  });

  it('says why there is no target', () => {
    expect(nextNeedsInput({ entries: [{ id: 'a', needsInput: false }], openSessionId: null })).toEqual({ kind: 'message', text: 'No session needs input' });
    expect(nextNeedsInput({ entries: [{ id: 'a', needsInput: true }], openSessionId: 'a' })).toEqual({
      kind: 'message',
      text: 'No other session needs input',
    });
  });
});

describe('archive navigation target (049)', () => {
  // Workspace wA lists a1, a2, a3; workspace wB lists b1 (another workspace of the same project, interleaved in order).
  const order = [
    { id: 'a1', workspaceId: 'wA' },
    { id: 'b1', workspaceId: 'wB' },
    { id: 'a2', workspaceId: 'wA' },
    { id: 'a3', workspaceId: 'wA' },
  ];
  it('picks the session directly before the archived one in its workspace', () => {
    expect(archiveNeighbourTarget({ order, archivedId: 'a3' })?.id).toBe('a2');
    expect(archiveNeighbourTarget({ order, archivedId: 'a2' })?.id).toBe('a1');
  });
  it('falls back to the next session of the same workspace when the archived one was first', () => {
    expect(archiveNeighbourTarget({ order, archivedId: 'a1' })?.id).toBe('a2');
  });
  it('never picks a session of another workspace (previous of a2 is a1, not b1)', () => {
    expect(archiveNeighbourTarget({ order, archivedId: 'a2' })?.id).toBe('a1');
  });
  it('returns null when the workspace has no other session, even if other workspaces do', () => {
    expect(archiveNeighbourTarget({ order, archivedId: 'b1' })).toBeNull();
  });
  it('returns null when the archived session is not in the list', () => {
    expect(archiveNeighbourTarget({ order, archivedId: 'zz' })).toBeNull();
  });
});

describe('command palette filter', () => {
  const items: PaletteItem[] = [
    { id: 'session:1', group: 'Sessions', name: 'Refactor parser', context: 'Core / Backend' },
    { id: 'session:2', group: 'Sessions', name: 'Fix login', context: 'Web / Auth' },
    { id: 'project:1', group: 'Projects', name: 'Core', context: '' },
    { id: 'action:zoomIn', group: 'Actions', name: 'Zoom in', context: '' },
    { id: 'action:delete', group: 'Actions', name: 'Delete session...', context: '', destructive: true },
  ];

  it('shows no destructive actions for an empty query', () => {
    const names = filterPalette(items, '').flatMap((s) => s.items.map((i) => i.name));
    expect(names).not.toContain('Delete session...');
  });

  it('matches every word against the name or its context', () => {
    const found = filterPalette(items, 'backend parser').flatMap((s) => s.items.map((i) => i.id));
    expect(found).toEqual(['session:1']);
    expect(filterPalette(items, 'web login')[0]?.items[0]?.id).toBe('session:2');
  });

  it('finds a workspace, project or action by part of its name and keeps destructive ones for a query', () => {
    expect(filterPalette(items, 'core').map((s) => s.group)[0]).toBe('Projects');
    expect(filterPalette(items, 'delete').flatMap((s) => s.items.map((i) => i.id))).toEqual(['action:delete']);
  });

  it('returns no sections when nothing matches', () => {
    expect(filterPalette(items, 'zzz')).toEqual([]);
  });
});

describe('macOS menu state (018: disabled items when they do nothing)', () => {
  const canvas = { sessionOpen: false, canvas: true, hasWorkspace: true };
  const open = { sessionOpen: true, canvas: false, hasWorkspace: true };
  const noWorkspace = { sessionOpen: false, canvas: true, hasWorkspace: false };

  it('enables the actions that apply to the state', () => {
    expect(menuItemEnabled('backToCanvas', canvas)).toBe(false);
    expect(menuItemEnabled('backToCanvas', open)).toBe(true);
    // 048: archive needs an open session; a workspace or project pane alone is not enough.
    expect(menuItemEnabled('archiveSession', { ...canvas, paneOpen: true })).toBe(false);
    expect(menuItemEnabled('archiveSession', open)).toBe(true);
    expect(menuItemEnabled('zoomIn', open)).toBe(false);
    expect(menuItemEnabled('zoomIn', canvas)).toBe(true);
    expect(menuItemEnabled('newSession', noWorkspace)).toBe(false);
    expect(menuItemEnabled('nextSession', canvas)).toBe(true);
    expect(menuItemEnabled('nextNeedsInput', noWorkspace)).toBe(true);
  });

  it('accepts only a complete state from the window', () => {
    expect(isMenuStateDto(canvas)).toBe(true);
    expect(isMenuStateDto({ sessionOpen: true, canvas: false })).toBe(false);
    expect(isMenuStateDto(null)).toBe(false);
  });
});


describe('Artifacts chord (075)', () => {
  it('is Cmd+Shift+A on macOS and Ctrl+Shift+A on Linux, with a menu command', () => {
    expect(matchShortcut(press('KeyA', { metaKey: true, shiftKey: true }), 'mac')).toEqual({ action: 'artifacts' });
    expect(matchShortcut(press('KeyA', { ctrlKey: true, shiftKey: true }), 'linux')).toEqual({ action: 'artifacts' });
    expect(chordsFor('artifacts', 'mac')).toEqual(['⇧⌘A']);
    expect(chordsFor('artifacts', 'linux')).toEqual(['Ctrl+Shift+A']);
    expect(parseMenuCommand('artifacts')).toEqual({ action: 'artifacts' });
    expect(menuItemEnabled('artifacts', { sessionOpen: false, canvas: true, hasWorkspace: true })).toBe(false);
    expect(menuItemEnabled('artifacts', { sessionOpen: true, canvas: false, hasWorkspace: true })).toBe(true);
    expect(menuItemEnabled('artifacts', { sessionOpen: false, canvas: false, hasWorkspace: true, paneOpen: true })).toBe(true);
  });
});
