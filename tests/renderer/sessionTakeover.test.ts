import { describe, expect, it } from 'vitest';
import type { FileEntryDto } from '../../src/shared/api';
import type { PaneKind, SessionLayout } from '../../src/renderer/shells/sessionLayout';
import { sameDirectory, takenOverLayout } from '../../src/renderer/shells/takeover';
import * as view from '../../src/renderer/worktrees/viewState';

const WIDE = 1200;
const NARROW = 500;
const layout = (patch: Partial<SessionLayout>): SessionLayout => ({ mode: 'split', modeOwn: false, kind: 'files', shellWidthPct: 37, shellShown: true, ...patch });

describe('takenOverLayout (091)', () => {
  it.each<PaneKind>(['shell', 'files', 'changes', 'worktrees', 'artifacts'])('keeps a Split pane with the %s tab', (kind) => {
    for (const modeOwn of [false, true]) {
      expect(takenOverLayout(layout({ kind, modeOwn }), WIDE)).toEqual(layout({ kind, modeOwn }));
    }
  });

  it('keeps a hidden pane hidden with its tab, mode and width, also when narrow', () => {
    for (const mode of ['split', 'replace'] as const) {
      const source = layout({ shellShown: false, mode, kind: 'changes' });
      expect(takenOverLayout(source, WIDE)).toEqual(source);
      expect(takenOverLayout(source, NARROW)).toEqual(source);
    }
  });

  it('turns a full-view pane into Split as its own mode when the window is wide', () => {
    expect(takenOverLayout(layout({ mode: 'replace' }), WIDE)).toEqual(layout({ mode: 'split', modeOwn: true }));
  });

  it('hides the pane, keeping tab, mode and width, when the window cannot hold Split', () => {
    for (const mode of ['split', 'replace'] as const) {
      expect(takenOverLayout(layout({ mode }), NARROW)).toEqual(layout({ mode, shellShown: false }));
    }
  });

  it('returns a copy, not the source object', () => {
    const source = layout({});
    expect(takenOverLayout(source, WIDE)).not.toBe(source);
  });
});

describe('sameDirectory (091)', () => {
  it('is true only for two known equal directories', () => {
    expect(sameDirectory('/a/b', '/a/b')).toBe(true);
    expect(sameDirectory('/a/b', '/a/c')).toBe(false);
    expect(sameDirectory('', '')).toBe(false);
    expect(sameDirectory(null, null)).toBe(false);
    expect(sameDirectory(undefined, undefined)).toBe(false);
    expect(sameDirectory('/a/b', undefined)).toBe(false);
  });
});

const previewed: FileEntryDto = { name: 'f', path: 'src/f', absolutePath: '/repo/src/f', kind: 'file', ignored: false };

describe('copyExpansion (091)', () => {
  it('copies expanded folders and files without previews, and keeps the two independent', () => {
    view.setFilesFolders('session:a', ['src', 'src/x']);
    view.setFilesPreview('session:a', previewed);
    view.setArtifactsFolders('session:a', ['docs']);
    view.setArtifactsPreview('session:a', 'docs/spec');
    view.setChangesExpanded('session:a', ['src/f']);

    view.copyExpansion('session:a', 'session:b');

    expect(view.filesViewState('session:b')).toEqual({ folders: ['src', 'src/x'], preview: null });
    expect(view.artifactsViewState('session:b')).toEqual({ folders: ['docs'], preview: null });
    expect(view.changesExpanded('session:b')).toEqual(['src/f']);

    view.setFilesFolders('session:b', []);
    view.setChangesExpanded('session:a', []);
    expect(view.filesViewState('session:a').folders).toEqual(['src', 'src/x']);
    expect(view.changesExpanded('session:b')).toEqual(['src/f']);
    expect(view.filesViewState('session:a').preview).not.toBeNull();
  });
});

describe('copyExpansion in a seh directory (113)', () => {
  it('copies each project view to the same project of the new session', () => {
    view.setFilesFolders('session:s\u0000p:app', ['src']);
    view.setChangesExpanded('session:s\u0000p:web', ['src/w']);

    view.copyExpansion('session:s', 'session:t');

    expect(view.filesViewState('session:t\u0000p:app').folders).toEqual(['src']);
    expect(view.changesExpanded('session:t\u0000p:web')).toEqual(['src/w']);
    expect(view.filesViewState('session:t\u0000p:web').folders).toEqual([]);
    expect(view.filesViewState('session:t').folders).toEqual([]);
  });
});
