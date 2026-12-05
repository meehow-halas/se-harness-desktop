// @vitest-environment jsdom
import { createElement, useEffect, useState, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { liveCollapsedIds, useClearFocusRequestOnOpen } from '../../src/renderer/projects/viewState';
import { paletteTarget, type TreeData } from '../../src/renderer/projects/appTree';
import type { ProjectDto, SessionDto, WorkspaceDto } from '../../src/shared/api';

// Tests (020 task 2 and ProjectsView wiring): the stored collapsed ids follow the live workspaces, and a focus request
// left from before a session opened is cleared, while a request made when the session closes stays.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('liveCollapsedIds', () => {
  it('drops ids of workspaces that no longer exist and keeps the stored order', () => {
    const list = [{ id: 'b' }, { id: 'a' }, { id: 'c' }];
    expect(liveCollapsedIds(['a', 'gone', 'c'], list)).toEqual(['a', 'c']);
  });

  it('returns nothing when no stored id is live', () => {
    expect(liveCollapsedIds(['x', 'y'], [{ id: 'a' }])).toEqual([]);
    expect(liveCollapsedIds([], [{ id: 'a' }])).toEqual([]);
  });
});

let root: Root | null = null;
let container: HTMLDivElement;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
});

type Request = { id: string; nonce: number; keepOnOpen?: string } | null;

// Holds the focus request as ProjectsView does, and shows it in the DOM so the test can read it.
// A new request (a new nonce) is set in the same render as the session state, as the handlers in ProjectsView do.
function Host({ openSessionId, request }: { openSessionId: string | null; request: Request }) {
  const [focus, setFocus] = useState<Request>(request);
  useEffect(() => {
    if (request) setFocus(request);
  }, [request?.nonce]);
  useClearFocusRequestOnOpen(openSessionId, setFocus);
  return createElement('span', { id: 'focus', 'data-value': focus ? `${focus.id}:${focus.nonce}` : 'none' });
}

function element(openSessionId: string | null, request: Request): ReactElement {
  return createElement(Host, { openSessionId, request });
}

async function render(el: ReactElement): Promise<void> {
  root = root ?? createRoot(container);
  await act(async () => {
    root?.render(el);
  });
}

const shown = (): string | undefined => container.querySelector<HTMLElement>('#focus')?.dataset.value;

describe('focus request on session open', () => {
  it('keeps a request while no session is open', async () => {
    await render(element(null, { id: 'ws-1', nonce: 1 }));
    expect(shown()).toBe('ws-1:1');
  });

  it('clears a request left from before the session opened', async () => {
    await render(element(null, { id: 'ws-1', nonce: 1 }));
    await render(element('sess-1', { id: 'ws-1', nonce: 1 }));
    expect(shown()).toBe('none');
  });

  it('keeps a request made when the session closes (delete of the last tile)', async () => {
    await render(element('sess-1', null));
    await render(element(null, { id: 'ws-1', nonce: 2 }));
    expect(shown()).toBe('ws-1:2');
  });

  // 022: a palette session result centres its frame behind the session view; opening that session keeps the request.
  it('keeps a request made for the session being opened', async () => {
    await render(element(null, null));
    await render(element('sess-7', { id: 'ws-3', nonce: 4, keepOnOpen: 'sess-7' }));
    expect(shown()).toBe('ws-3:4');
  });

  it('clears a request kept for another session', async () => {
    await render(element(null, { id: 'ws-3', nonce: 5, keepOnOpen: 'sess-other' }));
    await render(element('sess-7', { id: 'ws-3', nonce: 5, keepOnOpen: 'sess-other' }));
    expect(shown()).toBe('none');
  });

  // 022 wiring: the request a palette session result makes (paletteTarget's `centre`) survives that session opening.
  it('keeps the centre request of a palette session result when that session opens', async () => {
    const tree: TreeData = {
      projects: [{ id: 'p2', name: 'Lab' } as ProjectDto],
      workspaces: [{ id: 'w2', projectId: 'p2', name: 'Main' } as WorkspaceDto],
      sessions: [
        {
          session: { id: 's2', workspaceId: 'w2', name: 's2', status: 'running' } as SessionDto,
          workspace: { id: 'w2', projectId: 'p2', name: 'Main' } as WorkspaceDto,
          project: { id: 'p2', name: 'Lab' } as ProjectDto,
          needsInput: false,
        },
      ],
    };
    const target = paletteTarget('session:s2', tree, []);
    if (target?.kind !== 'session') throw new Error('expected a session target');
    await render(element(null, null));
    await render(element(target.session.id, { ...target.centre, nonce: 9 }));
    expect(shown()).toBe('w2:9');
  });
});
