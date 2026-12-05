// @vitest-environment jsdom
import { createElement, useEffect, useState, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { liveCollapsedIds, useClearFocusRequestOnOpen } from '../../src/renderer/projects/viewState';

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

type Request = { id: string; nonce: number } | null;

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
});
