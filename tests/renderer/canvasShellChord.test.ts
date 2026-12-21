import { describe, expect, it, vi } from 'vitest';
import { projectMenuItems, workspaceMenuItems } from '../../src/renderer/projects/objectMenus';
import { canvasShellTarget } from '../../src/renderer/projects/shortcutTargets';
import { chordsFor, isMenuStateDto, menuItemEnabled, type MenuStateDto } from '../../src/shared/shortcuts';

describe('canvas Terminal / Files chord target (079 R10b)', () => {
  it('is the selected workspace, with its project', () => {
    expect(canvasShellTarget({ kind: 'workspace', id: 'w9', projectId: 'p2' }, 'p1')).toEqual({ kind: 'workspace', id: 'w9', projectId: 'p2' });
  });

  it('is the selected project when no workspace is selected, even if the project has a single workspace', () => {
    expect(canvasShellTarget({ kind: 'project', id: 'p3' }, 'p3')).toEqual({ kind: 'project', id: 'p3' });
    expect(canvasShellTarget({ kind: 'project', id: 'p3' }, 'p4')).toEqual({ kind: 'project', id: 'p4' });
  });

  it('uses the shown project when nothing is selected, and nothing without a project', () => {
    expect(canvasShellTarget(null, 'p1')).toEqual({ kind: 'project', id: 'p1' });
    expect(canvasShellTarget(null, null)).toBeNull();
    expect(canvasShellTarget({ kind: 'project', id: 'p3' }, null)).toBeNull();
  });
});

describe('macOS menu on the canvas (079 R10f)', () => {
  const canvas: MenuStateDto = { sessionOpen: false, canvas: true, hasWorkspace: false };

  it('enables Terminal and Files on the canvas only with a target', () => {
    expect(menuItemEnabled('toggleShell', canvas)).toBe(false);
    expect(menuItemEnabled('files', canvas)).toBe(false);
    expect(menuItemEnabled('toggleShell', { ...canvas, canvasShell: true })).toBe(true);
    expect(menuItemEnabled('files', { ...canvas, canvasShell: true })).toBe(true);
  });

  it('enables Artifacts on the canvas only with a target (083)', () => {
    expect(menuItemEnabled('artifacts', canvas)).toBe(false);
    expect(menuItemEnabled('artifacts', { ...canvas, canvasShell: true })).toBe(true);
  });

  it('keeps Back to canvas, Changes and Worktrees disabled on the canvas', () => {
    const withTarget = { ...canvas, canvasShell: true };
    expect(menuItemEnabled('backToCanvas', withTarget)).toBe(false);
    expect(menuItemEnabled('changes', withTarget)).toBe(false);
    expect(menuItemEnabled('worktrees', withTarget)).toBe(false);
  });

  it('accepts the optional field and rejects a non-boolean', () => {
    expect(isMenuStateDto({ ...canvas, canvasShell: true })).toBe(true);
    expect(isMenuStateDto(canvas)).toBe(true);
    expect(isMenuStateDto({ ...canvas, canvasShell: 'yes' })).toBe(false);
  });
});

describe('chords in the project and workspace menus (079 R10e)', () => {
  it.each(['mac', 'linux'] as const)('shows the %s Terminal and Files chords on Open shell and Browse files', (platform) => {
    for (const items of [projectMenuItems(() => undefined, false, platform), workspaceMenuItems(() => undefined, false, platform)]) {
      expect(items.find((i) => i.key === 'shell')?.shortcut).toBe(chordsFor('toggleShell', platform)[0]);
      expect(items.find((i) => i.key === 'files')?.shortcut).toBe(chordsFor('files', platform)[0]);
    }
  });

  it('shows no chord when the platform is not given', () => {
    expect(workspaceMenuItems(() => undefined).find((i) => i.key === 'shell')?.shortcut).toBeUndefined();
  });
});

describe('Browse artifacts in the project and workspace menus (083)', () => {
  it.each(['mac', 'linux'] as const)('shows the %s Artifacts chord and stays enabled without a directory', (platform) => {
    for (const make of [projectMenuItems, workspaceMenuItems]) {
      const run = vi.fn();
      const item = make(run, true, platform).find((i) => i.key === 'artifacts');
      expect(item?.label).toBe('Browse artifacts');
      expect(item?.shortcut).toBe(chordsFor('artifacts', platform)[0]);
      expect(item?.disabled).toBeFalsy();
      expect(item?.hint).toBeUndefined();
      item?.onSelect();
      expect(run).toHaveBeenCalledWith('artifacts');
    }
  });
});
