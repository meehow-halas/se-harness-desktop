// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { DEFAULT_PANE_ORDER, PANE_ORDER_KEY, movePaneKind, paneOrderFrom, viewKinds } from '../../src/renderer/shells/paneOrder';
import { movePaneTab, resetPaneOrder, usePaneOrder, type PaneOrderState } from '../../src/renderer/shells/paneOrderStore';
import type { PaneKind } from '../../src/renderer/shells/sessionLayout';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SESSION: readonly PaneKind[] = ['shell', 'changes', 'files', 'worktrees', 'artifacts'];
const SCOPE: readonly PaneKind[] = ['shell', 'files', 'artifacts'];

function moved(visible: readonly PaneKind[], kind: PaneKind, gap: number): PaneKind[] {
  const next = movePaneKind(DEFAULT_PANE_ORDER, viewKinds(DEFAULT_PANE_ORDER, visible), kind, gap);
  if (next === null) throw new Error('no move');
  return next;
}

describe('tab order (118)', () => {
  it('gives the default order for a missing value and for one that is not a list', () => {
    expect(paneOrderFrom(undefined)).toEqual(DEFAULT_PANE_ORDER);
    expect(paneOrderFrom(null)).toEqual(DEFAULT_PANE_ORDER);
    expect(paneOrderFrom('files')).toEqual(DEFAULT_PANE_ORDER);
    expect(paneOrderFrom({ 0: 'files' })).toEqual(DEFAULT_PANE_ORDER);
  });

  it('ignores unknown and repeated names and adds the missing kinds', () => {
    expect(paneOrderFrom(['files', 'unknown', 'files', 'shell'])).toEqual(['files', 'shell', 'changes', 'worktrees', 'artifacts', 'tasks']);
  });

  it('places a tab moved in a short view before its visible neighbour (criterion 4)', () => {
    const order = moved(SCOPE, 'artifacts', 1);
    expect(viewKinds(order, SCOPE)).toEqual(['shell', 'artifacts', 'files']);
    expect(viewKinds(order, SESSION)).toEqual(['shell', 'changes', 'artifacts', 'files', 'worktrees']);
  });

  it('places a tab dropped at the end after the last visible one (criterion 5)', () => {
    const order = moved(SCOPE, 'shell', 3);
    expect(viewKinds(order, SCOPE)).toEqual(['files', 'artifacts', 'shell']);
    expect(viewKinds(order, [...SESSION, 'tasks'])).toEqual(['changes', 'files', 'worktrees', 'artifacts', 'shell', 'tasks']);
  });

  it('moves Tasks like any other tab', () => {
    expect(moved([...SESSION, 'tasks'], 'tasks', 0)[0]).toBe('tasks');
  });

  it('moves nothing at the own place or out of range', () => {
    for (const gap of [1, 2, -1, 9]) expect(movePaneKind(DEFAULT_PANE_ORDER, SESSION, 'changes', gap)).toBeNull();
    expect(movePaneKind(DEFAULT_PANE_ORDER, SCOPE, 'changes', 0)).toBeNull();
  });
});

describe('tab order store (118)', () => {
  let seen: PaneOrderState;
  function Probe() {
    seen = usePaneOrder();
    return null;
  }

  async function mount(get: () => Promise<unknown>, set: (key: string, value: unknown) => Promise<void> = async () => undefined) {
    const getSpy = vi.fn(get);
    const setSpy = vi.fn(set);
    Object.assign(window, { seh: { settings: { get: getSpy, set: setSpy } } });
    const roots = [document.createElement('div'), document.createElement('div')].map((el) => createRoot(el));
    await act(async () => roots.forEach((root) => root.render(createElement(Probe))));
    return { get: getSpy, set: setSpy, unmount: () => act(() => roots.forEach((root) => root.unmount())) };
  }

  afterEach(() => resetPaneOrder());

  it('reads the order once for all panes and saves a move', async () => {
    const api = await mount(async () => ['files']);
    expect(api.get).toHaveBeenCalledTimes(1);
    expect(seen.order[0]).toBe('files');
    await act(() => movePaneTab(['files', 'shell'], 'shell', 0));
    expect(api.set).toHaveBeenCalledWith(PANE_ORDER_KEY, seen.order);
    expect(seen.order.slice(0, 2)).toEqual(['shell', 'files']);
    api.unmount();
  });

  it('shows the default order when the read fails', async () => {
    const api = await mount(async () => Promise.reject(new Error('no')));
    expect(seen).toEqual({ ready: true, order: DEFAULT_PANE_ORDER });
    api.unmount();
  });

  it('does not save a drop at the own place', async () => {
    const api = await mount(async () => null);
    await act(() => movePaneTab(SESSION, 'shell', 1));
    expect(api.set).not.toHaveBeenCalled();
    api.unmount();
  });

  it('goes back to the last saved order when a save fails', async () => {
    let fail = false;
    const api = await mount(
      async () => null,
      async () => {
        if (fail) throw new Error('disk full');
      },
    );
    await act(() => movePaneTab(SESSION, 'files', 0));
    const good = seen.order;
    fail = true;
    await act(async () => {
      await expect(movePaneTab(SESSION, 'shell', 5)).rejects.toThrow('disk full');
    });
    expect(seen.order).toEqual(good);
    api.unmount();
  });

  it('keeps the newer order when an older save answers last', async () => {
    const answers: (() => void)[] = [];
    let fail = false;
    const api = await mount(
      async () => null,
      () => (fail ? Promise.reject(new Error('no')) : new Promise<void>((resolve) => answers.push(resolve))),
    );
    let first: Promise<void> = Promise.resolve();
    let second: Promise<void> = Promise.resolve();
    act(() => {
      first = movePaneTab(SESSION, 'files', 0);
      second = movePaneTab(SESSION, 'artifacts', 0);
    });
    const newer = seen.order;
    await act(async () => {
      answers[1]();
      await second;
      answers[0]();
      await first;
    });
    fail = true;
    await act(async () => {
      await expect(movePaneTab(SESSION, 'shell', 5)).rejects.toThrow('no');
    });
    expect(seen.order).toEqual(newer);
    api.unmount();
  });
});
