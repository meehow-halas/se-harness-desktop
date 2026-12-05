import { describe, expect, it } from 'vitest';
import { chordsFor, electronAccelerator, isMenuStateDto, jumpChordFor, matchShortcut, menuItemEnabled, parseMenuCommand, shortcutGroups, type ShortcutKeyLike } from '../../src/shared/shortcuts';
import { cycleSessionTarget, filterPalette, frameOrder, jumpTarget, nextNeedsInput, type PaletteItem } from '../../src/renderer/projects/shortcutTargets';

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
    ['mac Cmd+Shift+W', press('KeyW', { metaKey: true, shiftKey: true }), 'mac', { action: 'backToCanvas' }],
    ['linux Ctrl+Shift+W', press('KeyW', { ctrlKey: true, shiftKey: true }), 'linux', { action: 'backToCanvas' }],
    ['mac Ctrl+Tab', press('Tab', { ctrlKey: true }), 'mac', { action: 'nextSession' }],
    ['linux Ctrl+Shift+Tab', press('Tab', { ctrlKey: true, shiftKey: true }), 'linux', { action: 'previousSession' }],
    ['mac Cmd+Shift+]', press('BracketRight', { metaKey: true, shiftKey: true }), 'mac', { action: 'nextSession' }],
    ['mac Cmd+Shift+[', press('BracketLeft', { metaKey: true, shiftKey: true }), 'mac', { action: 'previousSession' }],
    ['mac Cmd+3', press('Digit3', { metaKey: true }), 'mac', { action: 'jumpSession', index: 3 }],
    ['linux Ctrl+Shift+9', press('Digit9', { ctrlKey: true, shiftKey: true }), 'linux', { action: 'jumpSession', index: 9 }],
    ['mac Cmd+K', press('KeyK', { metaKey: true }), 'mac', { action: 'palette' }],
    ['linux Ctrl+Shift+K', press('KeyK', { ctrlKey: true, shiftKey: true }), 'linux', { action: 'palette' }],
    ['mac Cmd+Shift+J', press('KeyJ', { metaKey: true, shiftKey: true }), 'mac', { action: 'nextNeedsInput' }],
    ['linux Ctrl+,', press('Comma', { ctrlKey: true }), 'linux', { action: 'settings' }],
    ['mac Cmd+F', press('KeyF', { metaKey: true }), 'mac', { action: 'search' }],
    ['linux Ctrl+Shift+B', press('KeyB', { ctrlKey: true, shiftKey: true }), 'linux', { action: 'focusBar' }],
    ['mac Cmd+=', press('Equal', { metaKey: true }), 'mac', { action: 'zoomIn' }],
    ['linux Ctrl+0', press('Digit0', { ctrlKey: true }), 'linux', { action: 'zoomReset' }],
  ])('%s', (_label, event, platform, expected) => {
    expect(matchShortcut(event, platform as 'mac' | 'linux')).toEqual(expected);
  });

  it('matches Shift chords by physical key on a non-US layout (event.key differs, event.code does not)', () => {
    // German layout: Shift+7 types "/" and Shift+8 types "(", but the physical keys are Digit7 / Slash.
    const shiftSlash = { ...press('Slash', { ctrlKey: true, shiftKey: true }) };
    expect(matchShortcut(shiftSlash, 'linux')).toEqual({ action: 'shortcutList' });
    expect(matchShortcut(press('Digit7', { ctrlKey: true, shiftKey: true }), 'linux')).toEqual({ action: 'jumpSession', index: 7 });
  });

  it.each([
    ['linux plain Ctrl+K reaches the harness', press('KeyK', { ctrlKey: true }), 'linux'],
    ['linux plain Ctrl+N reaches the harness', press('KeyN', { ctrlKey: true }), 'linux'],
    ['linux Ctrl+W (no Shift) reaches the harness', press('KeyW', { ctrlKey: true }), 'linux'],
    ['linux Ctrl+C reaches the harness', press('KeyC', { ctrlKey: true }), 'linux'],
    ['linux Esc reaches the harness', press('Escape'), 'linux'],
    ['mac Cmd+Q is not an app chord', press('KeyQ', { metaKey: true }), 'mac'],
    ['mac Cmd+Alt+K is not an app chord', press('KeyK', { metaKey: true, altKey: true }), 'mac'],
    ['mac Cmd+Ctrl+K is not an app chord', press('KeyK', { metaKey: true, ctrlKey: true }), 'mac'],
    ['mac Cmd+Shift+N is not New session', press('KeyN', { metaKey: true, shiftKey: true }), 'mac'],
    ['mac Cmd+Shift+F is search', press('KeyF', { metaKey: true, shiftKey: true }), 'mac'],
  ])('%s', (_label, event, platform) => {
    const match = matchShortcut(event, platform as 'mac' | 'linux');
    if (_label.includes('Shift+F is search')) expect(match).toEqual({ action: 'search' });
    else expect(match).toBeNull();
  });
});

describe('shortcut list and menu (one map)', () => {
  it('shows Linux chords with Ctrl+Shift where the table says so and mac symbols otherwise', () => {
    expect(chordsFor('newSession', 'linux')).toEqual(['Ctrl+Shift+N']);
    expect(chordsFor('newSession', 'mac')).toEqual(['⌘N']);
    expect(chordsFor('nextSession', 'mac')).toEqual(['⌃Tab', '⇧⌘]']);
    expect(chordsFor('previousSession', 'linux')).toEqual(['Ctrl+Shift+Tab', 'Ctrl+Shift+[']);
    expect(chordsFor('backToCanvas', 'mac')).toEqual(['⌘W']);
  });

  it('lists only the current platform keys in four groups', () => {
    const linux = JSON.stringify(shortcutGroups('linux'));
    expect(shortcutGroups('linux').map((g) => g.title)).toEqual(['General', 'Sessions', 'Terminal', 'Canvas']);
    expect(linux).not.toContain('⌘');
    expect(JSON.stringify(shortcutGroups('mac'))).not.toContain('Ctrl+');
  });

  it('builds Electron accelerators from the same table', () => {
    expect(electronAccelerator('palette', 'mac')).toBe('Cmd+K');
    expect(electronAccelerator('nextNeedsInput', 'mac')).toBe('Shift+Cmd+J');
    expect(electronAccelerator('jumpSession', 'mac', 4)).toBe('Cmd+4');
    expect(electronAccelerator('nextSession', 'mac')).toBe('Ctrl+Tab');
    expect(electronAccelerator('palette', 'linux')).toBeUndefined();
  });

  it('parses menu commands and rejects unknown or out-of-range ones', () => {
    expect(parseMenuCommand('jumpSession:7')).toEqual({ action: 'jumpSession', index: 7 });
    expect(parseMenuCommand('backToCanvas')).toEqual({ action: 'backToCanvas' });
    expect(parseMenuCommand('jumpSession:10')).toBeNull();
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

  const order = [
    { id: 's1', workspaceId: 'w1' },
    { id: 's2', workspaceId: 'w1' },
    { id: 's3', workspaceId: 'w2' },
  ];

  it('cycles across the whole project and wraps', () => {
    const next = (openSessionId: string | null) =>
      cycleSessionTarget({ order, openSessionId, currentWorkspaceId: 'w1', direction: 1 })?.id;
    expect(next('s1')).toBe('s2');
    expect(next('s2')).toBe('s3');
    expect(next('s3')).toBe('s1');
    expect(cycleSessionTarget({ order, openSessionId: 's1', currentWorkspaceId: 'w1', direction: -1 })?.id).toBe('s3');
  });

  it('from the canvas: next takes the first and previous the last session of the current workspace', () => {
    expect(cycleSessionTarget({ order, openSessionId: null, currentWorkspaceId: 'w1', direction: 1 })?.id).toBe('s1');
    expect(cycleSessionTarget({ order, openSessionId: null, currentWorkspaceId: 'w1', direction: -1 })?.id).toBe('s2');
    expect(cycleSessionTarget({ order, openSessionId: null, currentWorkspaceId: 'w9', direction: 1 })?.id).toBe('s1');
    expect(cycleSessionTarget({ order: [], openSessionId: null, currentWorkspaceId: 'w1', direction: 1 })).toBeNull();
  });

  it('jump 1-9 takes the n-th session of the workspace and nothing when there is none', () => {
    expect(jumpTarget(['x', 'y'], 2)).toBe('y');
    expect(jumpTarget(['x', 'y'], 3)).toBeNull();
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
    expect(menuItemEnabled('zoomIn', open)).toBe(false);
    expect(menuItemEnabled('zoomIn', canvas)).toBe(true);
    expect(menuItemEnabled('newSession', noWorkspace)).toBe(false);
    expect(menuItemEnabled('jumpSession', noWorkspace)).toBe(false);
    expect(menuItemEnabled('nextSession', canvas)).toBe(true);
    expect(menuItemEnabled('nextNeedsInput', noWorkspace)).toBe(true);
  });

  it('accepts only a complete state from the window', () => {
    expect(isMenuStateDto(canvas)).toBe(true);
    expect(isMenuStateDto({ sessionOpen: true, canvas: false })).toBe(false);
    expect(isMenuStateDto(null)).toBe(false);
  });
});

describe('numbered tiles and the open view tooltip (018)', () => {
  it('shows the jump chord of a tile number per platform', () => {
    expect(jumpChordFor(3, 'mac')).toBe('⌘3');
    expect(jumpChordFor(9, 'linux')).toBe('Ctrl+Shift+9');
  });
});
