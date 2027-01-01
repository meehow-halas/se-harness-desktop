// @vitest-environment jsdom
import { createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { TreeSessionRow } from '../../src/renderer/projects/TreeSessionRow';
import { sessionStatusView } from '../../src/renderer/status/sessionStatus';
import type { SessionDto } from '../../src/shared/api';

// DOM test (035, 132): a session row has the terminal mark before its name, a reserved menu button after
// its status and aria-level 3. The unread mark is in the row description.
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

function render(unread: boolean, selected = false, shown: SessionDto = session): HTMLElement {
  root = createRoot(container);
  act(() =>
    root?.render(
      createElement(TreeSessionRow, {
        sessionId: session.id,
        name: session.name,
        view: sessionStatusView(shown, null),
        unread,
        selected,
        describedBy: 'tree-session-desc-s1',
        menuItems: [],
        onFocus: () => undefined,
        onActivate: () => undefined,
      }),
    ),
  );
  const row = container.querySelector<HTMLElement>('.session-node');
  if (!row) throw new Error('no session row rendered');
  return row;
}

describe('session row layout (035 layout)', () => {
  it.each(['running', 'exited', 'lost'] as const)('starts a %s session row with the hidden terminal mark, not a control', (status) => {
    const row = render(false, false, { ...session, status });
    const first = row.firstElementChild;
    expect(first?.classList.contains('tree-chevron-slot')).toBe(true);
    expect(first?.getAttribute('aria-hidden')).toBe('true');
    expect(first?.querySelector('[data-icon="terminal"]')).not.toBeNull();
    expect(first?.textContent).toBe('');
    expect(first?.matches('button, [tabindex]') || first?.querySelector('button, [tabindex]')).toBeFalsy();
    // The name button follows the mark, and its accessible name is the session name alone.
    const item = first?.nextElementSibling;
    expect(item?.getAttribute('role')).toBe('treeitem');
    expect(item?.textContent).toBe(session.name);
    expect(item?.hasAttribute('aria-label')).toBe(false);
  });

  it('has no count chip, so the name can take that track', () => {
    expect(render(false).querySelector('.tree-count-chip')).toBeNull();
  });

  it('puts the "..." menu button in the reserved column after the status, named "Session actions"', () => {
    const row = render(false);
    const menuButton = row.querySelector<HTMLButtonElement>('button.node-menu');
    expect(menuButton?.getAttribute('aria-label')).toBe('Session actions');
    expect(menuButton?.getAttribute('aria-haspopup')).toBe('menu');
    expect(menuButton?.getAttribute('aria-expanded')).toBe('false');
    // It sits after the status, just before the hidden description (the row's last child).
    expect(menuButton?.nextElementSibling?.id).toBe('tree-session-desc-s1');
    expect(menuButton?.previousElementSibling?.classList.contains('tree-status__visual')).toBe(true);
    expect(row.querySelector('.tree-menu-slot')).toBeNull();
  });

  it('keeps the session at aria-level 3 and names the state and unread mark in its description', () => {
    const unreadRow = render(true);
    const item = unreadRow.querySelector('[role="treeitem"]');
    expect(item?.getAttribute('aria-level')).toBe('3');
    const description = container.querySelector('#tree-session-desc-s1');
    expect(description?.textContent).toContain('Unread');
    expect(description?.textContent).toContain(sessionStatusView(session, null).label);
  });

  it('marks the open session row with aria-selected="true", and not otherwise', () => {
    const open = render(false, true);
    expect(open.querySelector('[role="treeitem"]')?.getAttribute('aria-selected')).toBe('true');
    root?.unmount();
    root = null;
    const closed = render(false, false);
    expect(closed.querySelector('[role="treeitem"]')?.getAttribute('aria-selected')).toBe('false');
  });

  it('omits the unread text when the session is read', () => {
    render(false);
    const description = container.querySelector('#tree-session-desc-s1');
    expect(description?.textContent).not.toContain('Unread');
  });
});
