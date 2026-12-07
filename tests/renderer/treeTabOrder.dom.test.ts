// @vitest-environment jsdom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TreeRow } from '../../src/renderer/projects/TreeRow';
import { TreeSessionRow } from '../../src/renderer/projects/TreeSessionRow';
import { sessionStatusView } from '../../src/renderer/status/sessionStatus';
import type { SessionDto } from '../../src/shared/api';

// DOM test (035 req. 15): every visible tree row is a Tab stop; the chevron and the "..." button are not. Menus open from
// the keyboard (Shift+F10 / ContextMenu on the row), so the "..." button has no Tab stop of its own.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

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

const session: SessionDto = {
  id: 's1',
  workspaceId: 'w1',
  harnessProfileId: 'h1',
  name: 'OMP 1',
  status: 'exited',
  exitCode: 0,
  createdAt: '2026-12-07T10:00:00Z',
  endedAt: '2026-12-07T10:05:00Z',
};

function renderTree(): void {
  root = createRoot(container);
  act(() =>
    root?.render(
      createElement(
        'div',
        null,
        createElement(TreeRow, {
          nodeKey: 'w:w1',
          name: 'Chores',
          title: 'Chores',
          selected: false,
          level: 2,
          chevron: { expanded: true, disabled: false, label: 'Collapse Chores', onToggle: () => undefined },
          describedBy: 'tree-desc-w1',
          menuItems: [],
          children: null,
          onFocus: () => undefined,
          onActivate: () => undefined,
        }),
        createElement(TreeSessionRow, {
          sessionId: session.id,
          name: session.name,
          view: sessionStatusView(session, null),
          unread: false,
          selected: false,
          describedBy: 'tree-session-desc-s1',
          onFocus: () => undefined,
          onActivate: () => undefined,
        }),
      ),
    ),
  );
}

describe('tree Tab order (035 req. 15)', () => {
  it('makes the workspace row and its session row Tab stops', () => {
    renderTree();
    const workspaceItem = container.querySelector<HTMLElement>('button[data-tree-id="w:w1"]');
    const sessionItem = container.querySelector<HTMLElement>('button[data-tree-id="s:s1"]');
    expect(workspaceItem?.tabIndex).toBe(0);
    expect(sessionItem?.tabIndex).toBe(0);
  });

  it('keeps the workspace chevron out of the Tab order', () => {
    renderTree();
    const chevron = container.querySelector<HTMLElement>('button.tree-chevron');
    expect(chevron?.tabIndex).toBe(-1);
  });

  it('keeps the "..." button out of the Tab order, so the menu opens from the keyboard on the row', () => {
    renderTree();
    const menuButton = container.querySelector<HTMLElement>('button.node-menu');
    expect(menuButton?.tabIndex).toBe(-1);
  });
});
