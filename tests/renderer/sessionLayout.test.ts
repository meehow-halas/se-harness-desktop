import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LAYOUT,
  backAction,
  effectiveRegion,
  paneChord,
  regionAfterEvent,
  displayedMode,
  focusSwitch,
  displayedWidthPct,
  enteredLayout,
  keyWidthPct,
  layoutKey,
  layoutJson,
  snapRightPct,
  parseLayout,
  pointerWidthPct,
  SIDE_PANE_MODE_KEY,
  sidePaneModeFrom,
  togglePane,
  toggledMode,
  withDefaultMode,
  type SessionLayout,
  shellWidthClamped,
  widthBounds,
} from '../../src/renderer/shells/sessionLayout';

// Per-session shell layout (029 D1, D4, D13, D14).
describe('session shell layout', () => {
  it('keys the stored value by session id', () => {
    expect(layoutKey('abc')).toBe('session.shellLayout.abc');
    expect(layoutKey('xyz')).not.toBe(layoutKey('abc'));
  });

  it('reads a stored object and falls back to the defaults for anything unknown', () => {
    expect(parseLayout({ mode: 'split', shellWidthPct: 60, shellShown: true })).toEqual({
      mode: 'split',
      modeOwn: true,
      kind: 'shell',
      shellWidthPct: 60,
      shellShown: true,
    });
    // 031: a stored kind is read; an unknown one reads as shell.
    expect(parseLayout({ mode: 'replace', kind: 'files', shellWidthPct: 50, shellShown: true }).kind).toBe('files');
    expect(parseLayout({ mode: 'replace', kind: 'preview', shellWidthPct: 50, shellShown: true }).kind).toBe('shell');
    expect(layoutJson({ ...DEFAULT_LAYOUT, kind: 'files' })).toEqual({ mode: 'split', modeOwn: false, kind: 'files', shellWidthPct: 50, shellShown: false });
    expect(parseLayout(undefined)).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout('split')).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout({ mode: 'stack', shellWidthPct: 'wide', shellShown: 'yes' })).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout({ mode: 'split', shellWidthPct: 5, shellShown: false }).shellWidthPct).toBe(25);
  });

  it('keeps both panes at least 320 px wide', () => {
    expect(widthBounds(1000)).toEqual({ min: 32, max: 68 });
    expect(widthBounds(640)).toEqual({ min: 50, max: 50 });
    expect(widthBounds(600)).toBeNull();
  });

  it('displays Replace when the body is too narrow for two panes, without changing the stored mode', () => {
    const split = { mode: 'split' as const, shellWidthPct: 50, shellShown: true };
    expect(displayedMode(split, 1000)).toBe('split');
    expect(displayedMode(split, 600)).toBe('replace');
    expect(split.mode).toBe('split');
  });

  it('moves a stored width into the allowed range for the current body', () => {
    expect(displayedWidthPct({ mode: 'split', shellWidthPct: 75, shellShown: true }, 640)).toBe(50);
    expect(displayedWidthPct({ mode: 'split', shellWidthPct: 30, shellShown: true }, 1000)).toBe(32);
  });

  it('shows the session terminal on entry in Replace, whatever visibility is stored; Split keeps it', () => {
    expect(enteredLayout({ mode: 'replace', shellWidthPct: 50, shellShown: true }).shellShown).toBe(false);
    expect(enteredLayout({ mode: 'split', shellWidthPct: 50, shellShown: true }).shellShown).toBe(true);
  });
});

describe('splitter width (029 D10, D14)', () => {
  it('clamps a drag or key value to 25–75 % and the 320 px minimum', () => {
    // 1200 px body: 320 px is 26.67 %, so the 320 px minimum is the binding limit at both ends.
    expect(shellWidthClamped(10, 1200)).toBeCloseTo(26.67, 2);
    expect(shellWidthClamped(90, 1200)).toBeCloseTo(73.33, 2);
    expect(shellWidthClamped(40, 1200)).toBe(40);
    // 800 px body: the 320 px minimum for each pane gives 40–60 %.
    expect(shellWidthClamped(70, 800)).toBe(60);
    expect(shellWidthClamped(10, 800)).toBe(40);
  });

  it('falls back to the plain 25–75 % clamp when the body cannot hold two panes', () => {
    expect(shellWidthClamped(90, 500)).toBe(75);
    expect(shellWidthClamped(-3, 500)).toBe(25);
  });

  it('reads the shell share from the pointer: the shell sits on the right', () => {
    expect(pointerWidthPct(800, { right: 1000, width: 1000 })).toBe(20);
    expect(pointerWidthPct(250, { right: 1000, width: 1000 })).toBe(75);
  });

  it('steps 5 % per arrow key, Left widening the shell, and ignores other keys', () => {
    expect(keyWidthPct(50, 'ArrowLeft')).toBe(55);
    expect(keyWidthPct(50, 'ArrowRight')).toBe(45);
    expect(keyWidthPct(50, 'Enter')).toBeNull();
  });
});

describe('togglePane (031 chords)', () => {
  const hidden = { ...DEFAULT_LAYOUT, kind: 'shell' as const, shellShown: false };
  it('shows the pane with the chord kind when hidden', () => {
    expect(togglePane(hidden, 'files')).toMatchObject({ kind: 'files', shellShown: true });
    expect(togglePane(hidden, 'shell')).toMatchObject({ kind: 'shell', shellShown: true });
  });
  it('hides the pane when it already shows that kind', () => {
    expect(togglePane({ ...hidden, kind: 'files', shellShown: true }, 'files')).toMatchObject({ kind: 'files', shellShown: false });
  });
  it('switches kind and keeps it shown when it shows the other kind, keeping mode and width', () => {
    const shownShell = { ...hidden, mode: 'split' as const, shellWidthPct: 40, shellShown: true };
    expect(togglePane(shownShell, 'files')).toEqual({ ...shownShell, kind: 'files', shellShown: true });
  });
});

describe('focus switch (033)', () => {
  const split = { ...DEFAULT_LAYOUT, mode: 'split' as const, kind: 'shell' as const, shellShown: true };
  it.each([
    ['split, pane shown, focus in harness → to the pane', split, true, false, 'to-pane'],
    ['split, pane shown, focus in pane → to the harness', split, true, true, 'to-harness'],
    ['replace, pane shown → harness and pane hidden', { ...split, mode: 'replace' as const }, false, true, 'hide-pane'],
    ['replace, pane shown, focus in harness → harness and pane hidden', { ...split, mode: 'replace' as const }, false, false, 'hide-pane'],
    ['pane hidden in split → show the pane', { ...split, shellShown: false }, true, false, 'show-pane'],
    ['pane hidden in replace → show the pane', { ...split, mode: 'replace' as const, shellShown: false }, false, false, 'show-pane'],
  ])('%s', (_label, layout, isSplit, inPane, expected) => {
    expect(focusSwitch(layout, isSplit, inPane)).toBe(expected);
  });
});

// 038 R5, Q4, Q9: the app-wide default mode applies to sessions that have not changed their own mode.
describe('default side-pane mode (038 R5)', () => {
  it('reads the stored setting, split view when unset or unknown', () => {
    expect(SIDE_PANE_MODE_KEY).toBe('sidePane.defaultMode');
    expect(sidePaneModeFrom(undefined)).toBe('split');
    expect(sidePaneModeFrom('stack')).toBe('split');
    expect(sidePaneModeFrom('replace')).toBe('replace');
    expect(sidePaneModeFrom('split')).toBe('split');
  });

  it('gives a session with no stored layout the default mode', () => {
    const fresh: SessionLayout = parseLayout(undefined);
    expect(fresh.modeOwn).toBe(false);
    expect(withDefaultMode(fresh, 'replace').mode).toBe('replace');
    expect(withDefaultMode(fresh, 'split').mode).toBe('split');
  });

  it('follows a later change of the setting while the session has no mode of its own', () => {
    const stored: SessionLayout = parseLayout(layoutJson(withDefaultMode(parseLayout(undefined), 'split')));
    expect(stored.modeOwn).toBe(false);
    expect(withDefaultMode(stored, 'replace').mode).toBe('replace');
  });

  it('keeps the session mode once the user changed it, whatever the setting says later', () => {
    const fresh: SessionLayout = withDefaultMode(parseLayout(undefined), 'split');
    const changed: SessionLayout = toggledMode(fresh, 'split');
    expect(changed).toMatchObject({ mode: 'replace', modeOwn: true });
    const reread: SessionLayout = parseLayout(layoutJson(changed));
    expect(withDefaultMode(reread, 'split').mode).toBe('replace');
    expect(withDefaultMode(toggledMode(reread, 'replace'), 'replace').mode).toBe('split');
  });

  it('keeps the stored mode of a layout saved before 038 (no modeOwn field)', () => {
    const old: SessionLayout = parseLayout({ mode: 'replace', kind: 'shell', shellWidthPct: 50, shellShown: false });
    expect(old.modeOwn).toBe(true);
    expect(withDefaultMode(old, 'split').mode).toBe('replace');
  });

  it('changes only the mode: visibility, kind and width stay', () => {
    const hiddenFiles: SessionLayout = { mode: 'split', modeOwn: false, kind: 'files', shellWidthPct: 40, shellShown: false };
    expect(toggledMode(hiddenFiles, 'split')).toEqual({ ...hiddenFiles, mode: 'replace', modeOwn: true });
  });

  it('toggles from the displayed mode: a split shown as full view switches to split', () => {
    const narrowSplit: SessionLayout = { mode: 'split', modeOwn: true, kind: 'shell', shellWidthPct: 50, shellShown: true };
    expect(toggledMode(narrowSplit, 'replace').mode).toBe('split');
  });
});

describe('focus region (079)', () => {
  const shown = (kind: SessionLayout['kind'], shellShown = true): SessionLayout => ({ ...DEFAULT_LAYOUT, kind, shellShown });

  it('tracks the region from events inside the areas and ignores events outside both', () => {
    expect(regionAfterEvent('harness', 'pane')).toBe('pane');
    expect(regionAfterEvent('pane', 'harness')).toBe('harness');
    expect(regionAfterEvent('pane', 'other')).toBe('pane');
    expect(regionAfterEvent('harness', 'other')).toBe('harness');
  });

  it('is the harness when the pane is hidden and the pane in Replace, whatever was tracked', () => {
    expect(effectiveRegion(shown('shell', false), true, 'pane')).toBe('harness');
    expect(effectiveRegion(shown('shell'), false, 'harness')).toBe('pane');
    expect(effectiveRegion(shown('shell'), true, 'harness')).toBe('harness');
    expect(effectiveRegion(shown('shell'), true, 'pane')).toBe('pane');
  });

  it.each(['shell', 'files', 'changes', 'worktrees'] as const)('decides the %s chord from layout, mode and region (R6–R9)', (kind) => {
    const other = kind === 'shell' ? 'files' : 'shell';
    expect(paneChord(shown(kind, false), kind, true, 'pane')).toBe('show');
    expect(paneChord(shown(kind), kind, true, 'harness')).toBe('focus-pane');
    expect(paneChord(shown(kind), kind, true, 'pane')).toBe('hide');
    expect(paneChord(shown(kind), kind, false, 'harness')).toBe('hide');
    expect(paneChord(shown(other), kind, true, 'harness')).toBe('switch');
    expect(paneChord(shown(other), kind, true, 'pane')).toBe('switch');
    expect(paneChord(shown(other), kind, false, 'harness')).toBe('switch');
  });

  it('Cmd+W hides the pane only when it is shown and the region is the pane (R11, R12)', () => {
    expect(backAction(shown('files'), true, 'pane')).toBe('hide-pane');
    expect(backAction(shown('files'), true, 'harness')).toBe('leave');
    expect(backAction(shown('files', false), true, 'pane')).toBe('leave');
    expect(backAction(shown('files'), false, 'harness')).toBe('hide-pane');
  });

  it('focus switch uses the region: pane region goes to the harness, harness region to the pane (R14)', () => {
    const l = shown('files');
    expect(focusSwitch(l, true, effectiveRegion(l, true, 'pane') === 'pane')).toBe('to-harness');
    expect(focusSwitch(l, true, effectiveRegion(l, true, 'harness') === 'pane')).toBe('to-pane');
  });
});

describe('snapRightPct (133)', () => {
  it('gives exactly 50 when the whole percent is 48 to 52', () => {
    for (const pct of [47.5, 47.6, 49.3, 50, 52.4]) expect(snapRightPct(pct)).toBe(50);
  });

  it('leaves the width unrounded outside that range', () => {
    for (const pct of [25, 47.4, 52.5, 52.6, 63.27]) expect(snapRightPct(pct)).toBe(pct);
  });
});
