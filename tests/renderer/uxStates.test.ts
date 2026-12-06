// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Canvas } from '../../src/renderer/projects/Canvas';
import { PendingWorkspaces, sessionsState } from '../../src/renderer/projects/loadStates';
import { StoredOutputViewer } from '../../src/renderer/projects/StoredOutputViewer';
import { initialPanelState, PanelBody } from '../../src/renderer/sessions/HistorySearchPanel';
import { DeleteProjectDialog } from '../../src/renderer/sessions/SessionDialogs';
import { ShippedLine } from '../../src/renderer/settings/PriceDialog';
import { ThemeReadError } from '../../src/renderer/settings/ThemeSetting';
import type { ArchiveListSessionDto, ProjectDto, WorkspaceDto } from '../../src/shared/api';

const html = renderToStaticMarkup;
const noop = (): void => undefined;

// Loading is a skeleton that still says what loads; empty is centred; an error is a banner with its reason and Retry (017).
describe('view states (017)', () => {
  const skeleton = (markup: string, said: string) => {
    expect(markup).toContain('skeleton-row');
    expect(markup).toContain(said);
    expect(markup).not.toContain(`<p aria-busy="true">`);
  };

  it('loading: stored output, history search, shipped price and the project count are skeletons', () => {
    const session: ArchiveListSessionDto = { id: 's', name: 'Old', harnessName: 'omp', status: 'exited', exitCode: 0, archived: false, deletedAt: null, endedAt: null };
    skeleton(html(createElement(StoredOutputViewer, { session, onBack: noop })), 'Loading output…');
    skeleton(html(createElement(PanelBody, { state: { ...initialPanelState, status: 'loading' }, onRetry: noop, onJump: noop })), 'Searching…');
    skeleton(html(createElement(ShippedLine, { state: { state: 'loading' }, onRetry: noop })), 'Loading shipped price…');
  });

  // The dialog renders in a portal (026 D5): its loading text is read from the document body.
  it('loading: the project delete dialog counts its sessions as a skeleton', async () => {
    const project = { id: 'p', name: 'P' } as ProjectDto;
    // The counts never arrive here, so the dialog stays in its loading state.
    (window as unknown as { seh: unknown }).seh = { projects: { deleteCounts: () => new Promise(() => undefined) } };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => {
      root.render(createElement(DeleteProjectDialog, { project, onDeleted: noop, onClose: noop }));
    });
    skeleton(document.body.innerHTML, 'Counting…');
    await act(async () => root.unmount());
    container.remove();
    delete (window as unknown as { seh?: unknown }).seh;
  });

  it('empty: no session selected is a centred sentence', () => {
    expect(html(createElement(StoredOutputViewer, { session: null, onBack: noop }))).toMatch(/class="[^"]*empty-state[^"]*"[^>]*><p>Select a session/);
  });

  it('error: theme read and shipped price show a banner with the reason and Retry', () => {
    for (const markup of [
      html(createElement(ThemeReadError, { reason: 'disk is gone', onRetry: noop })),
      html(createElement(ShippedLine, { state: { state: 'error', reason: 'disk is gone' }, onRetry: noop })),
    ]) {
      expect(markup).toContain('banner--error');
      expect(markup).toContain('role="alert"');
      expect(markup).toContain('disk is gone');
      expect(markup).toContain('>Retry</button>');
    }
  });

  it('workspaces: loading is a frame skeleton, a failed read a banner with the reason, never the empty state', () => {
    const loading = html(createElement(PendingWorkspaces, { error: null, onRetry: noop }));
    expect(loading).toContain('skeleton-frame');
    expect(loading).toContain('Loading workspaces…');
    const failed = html(createElement(PendingWorkspaces, { error: 'database is locked', onRetry: noop }));
    expect(failed).toContain('Could not load workspaces. database is locked');
    expect(failed).toContain('>Retry</button>');
    expect(loading + failed).not.toContain('No workspaces');
  });

  it('sessions: a failed read gives the reason in the frame', () => {
    const workspace = { id: 'w', projectId: 'p', name: 'Main', x: 0, y: 0, width: 272, height: 224 } as WorkspaceDto;
    const markup = html(
      createElement(Canvas, {
        workspaces: [workspace], view: { panX: 0, panY: 0, zoom: 100 }, sessions: {}, sessionsLoad: 'error', sessionsError: 'database is locked',
        onViewChange: noop, onGeometry: noop, onFrameAction: noop, onLayoutError: noop, onAnnounce: noop, profileName: () => 'omp',
        selectedId: null, onSelect: noop, focusRequest: null, onRetrySessions: noop, thumbnails: {}, liveStatus: {}, staleIds: {},
        unreadIds: [], workspaceStatus: {}, costs: null, costError: false, onTileAction: noop, onNewSession: noop, startingIds: [],
        collapsed: [], onCollapsedChange: noop,
      } as unknown as Parameters<typeof Canvas>[0]),
    );
    expect(markup).toContain('Could not load sessions. database is locked');
    expect(markup).toContain('>Retry</button>');
  });

  it('sessions: loading until the read for the shown project arrived, never ready on an earlier or missing one', () => {
    expect(sessionsState(null, null)).toBe('loading');
    expect(sessionsState(null, 'b')).toBe('loading');
    expect(sessionsState({ projectId: 'a', state: 'ready' }, null)).toBe('loading');
    expect(sessionsState({ projectId: 'a', state: 'ready' }, 'b')).toBe('loading');
    expect(sessionsState({ projectId: 'a', state: 'error' }, 'b')).toBe('loading');
    expect(sessionsState({ projectId: 'b', state: 'ready' }, 'b')).toBe('ready');
    expect(sessionsState({ projectId: 'b', state: 'error' }, 'b')).toBe('error');
  });
});
