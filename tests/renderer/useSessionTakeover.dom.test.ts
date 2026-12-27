// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { layoutKey, type SessionLayout } from '../../src/renderer/shells/sessionLayout';
import { useSessionTakeover, type TakeoverView } from '../../src/renderer/shells/takeover';
import * as viewState from '../../src/renderer/worktrees/viewState';
import type { SessionDto, WorkspaceDto } from '../../src/shared/api';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const workspace = (directory: string): WorkspaceDto => ({ id: 'w1', projectId: 'p1', name: 'Backend', directory }) as WorkspaceDto;
const session = (id: string, directory: string | null = null): SessionDto => ({ id, workspaceId: 'w1', name: id, directory }) as SessionDto;
const layout: SessionLayout = { mode: 'split', modeOwn: true, kind: 'shell', shellWidthPct: 37, shellShown: true };

let stored: [string, unknown][];
let save: () => Promise<void>;
let errors: string[];
let taken: [string, string | null][];
let root: Root;
let takeover: ReturnType<typeof useSessionTakeover>;

function view(patch: Partial<TakeoverView> = {}): TakeoverView {
  return {
    openSession: session('s1'),
    layout,
    bodyPx: 1200,
    covered: false,
    projects: [],
    workspaces: [workspace('/repo/a')],
    readWorkspaces: {},
    rows: () => ({ projects: [], workspaces: [], sessions: [] }),
    reportError: (text) => errors.push(text),
    onTakenOver: (id, quiet) => taken.push([id, quiet]),
    ...patch,
  };
}

function Probe({ current }: { current: TakeoverView }): null {
  takeover = useSessionTakeover(current);
  return null;
}
const render = (current: TakeoverView): void => act(() => root.render(createElement(Probe, { current })));
const expansion = (id: string): unknown[] => [viewState.filesViewState(`session:${id}`).folders, viewState.artifactsViewState(`session:${id}`).folders, viewState.changesExpanded(`session:${id}`)];

beforeEach(() => {
  stored = [];
  errors = [];
  taken = [];
  save = async () => undefined;
  (window as unknown as { seh: unknown }).seh = {
    settings: {
      set: (key: string, value: unknown) => {
        stored.push([key, value]);
        return save();
      },
    },
  };
  viewState.setFilesFolders('session:s1', ['src']);
  viewState.setArtifactsFolders('session:s1', ['docs']);
  viewState.setChangesExpanded('session:s1', ['src/app.ts']);
  viewState.setFilesFolders('session:s2', []);
  viewState.setArtifactsFolders('session:s2', []);
  viewState.setChangesExpanded('session:s2', []);
  root = createRoot(document.createElement('div'));
});

afterEach(() => {
  act(() => root.unmount());
  delete (window as unknown as { seh?: unknown }).seh;
});

describe('the session takeover (091, 108)', () => {
  it.each([
    ['no open session', { openSession: null }],
    ['a layout still loading', { layout: null }],
    ['another view on screen', { covered: true }],
  ])('takes nothing over with %s', (_name, patch) => {
    render(view(patch));
    expect(takeover.source()).toBeNull();
    takeover.apply(takeover.source(), session('s2'), workspace('/repo/a'));
    expect([stored, taken, expansion('s2')]).toEqual([[], [], [[], [], []]]);
  });

  it('applies the layout, the expansion and the focus state in the same directory', () => {
    render(view());
    takeover.apply(takeover.source(), session('s2'), workspace('/repo/a'));
    expect(stored).toEqual([[layoutKey('s2'), layout]]);
    expect(expansion('s2')).toEqual([['src'], ['docs'], ['src/app.ts']]);
    expect(taken).toEqual([['s2', 's2']]);
  });

  it('copies no expansion to another directory, and keeps a Files tab from being quietened', () => {
    render(view({ layout: { ...layout, kind: 'files' } }));
    takeover.apply(takeover.source(), session('s2', '/repo/b'), workspace('/repo/a'));
    expect(stored).toEqual([[layoutKey('s2'), { ...layout, kind: 'files' }]]);
    expect(expansion('s2')).toEqual([[], [], []]);
    expect(taken).toEqual([['s2', null]]);
  });

  it('reports a layout that cannot be saved and still takes the rest over', async () => {
    save = () => Promise.reject(new Error('disk full.'));
    render(view());
    await act(async () => takeover.apply(takeover.source(), session('s2'), workspace('/repo/a')));
    expect(errors).toEqual(['Could not save the shell layout. disk full']);
    expect(taken).toEqual([['s2', 's2']]);
    expect(expansion('s2')[0]).toEqual(['src']);
  });

  it('reads the view that is open now through a callback of an earlier render', () => {
    render(view({ openSession: null }));
    const earlier = takeover.source;
    expect(earlier()).toBeNull();
    render(view({ openSession: session('s3'), bodyPx: 500 }));
    expect(earlier()).toMatchObject({ sessionId: 's3', bodyPx: 500, directory: '/repo/a' });
  });
});
