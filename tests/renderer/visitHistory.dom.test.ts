// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useVisitHistory } from '../../src/renderer/projects/useVisitHistory';
import { VISITS_KEY } from '../../src/renderer/projects/visitHistory';

// 135: when a session counts as visited, and how the history is read and saved.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ref = (sessionId: string) => ({ sessionId, workspaceId: 'w1' });
let root: Root;
let api: ReturnType<typeof useVisitHistory>;
let stored: () => Promise<unknown>;
const set = vi.fn(async (_key: string, _value: unknown) => undefined);
const none = {};

function Probe({ open }: { open: string | null }) {
  api = useVisitHistory({
    open: open === null ? null : { id: open, workspaceId: 'w1' },
    projects: [],
    shownProjectId: null,
    shownWorkspaces: [],
    sessionsByWorkspace: none,
    revision: 0,
  });
  return null;
}

const show = async (open: string | null) => act(async () => root.render(createElement(Probe, { open })));
const wait = async (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
const ids = () => api.history.map((v) => v.sessionId);

beforeEach(() => {
  vi.useFakeTimers();
  stored = async () => [ref('x'), ref('y')];
  set.mockClear();
  vi.stubGlobal('seh', {
    uiState: { get: () => stored(), set },
    projects: { listWorkspaces: async () => [] },
    sessions: { list: async () => [] },
  });
  root = createRoot(document.createElement('div'));
});

afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('visits', () => {
  it('counts a session open for 3 s, not shorter openings added together', async () => {
    await show('a');
    await wait(2900);
    await show('b');
    await wait(2900);
    await show('a');
    await wait(2900);
    expect(ids()).toEqual(['x', 'y']);
    expect(set).not.toHaveBeenCalled();
    await wait(100);
    expect(ids()).toEqual(['a', 'x', 'y']);
    expect(set).toHaveBeenLastCalledWith(VISITS_KEY, [ref('a'), ref('x'), ref('y')]);
  });

  it('counts input at once and moves a repeated visit to the front', async () => {
    await show('y');
    await act(async () => api.recordOpen());
    expect(ids()).toEqual(['y', 'x']);
  });

  it('puts visits made before the read on top of the stored history', async () => {
    let read: (value: unknown) => void = () => undefined;
    stored = () => new Promise((resolve) => (read = resolve));
    for (const id of ['a', 'y', 'a']) {
      await show(id);
      await act(async () => api.recordOpen());
    }
    expect(set).not.toHaveBeenCalled();
    await act(async () => read([ref('x'), ref('y')]));
    expect(ids()).toEqual(['a', 'y', 'x']);
    expect(set).toHaveBeenCalledTimes(1);
  });

  it('starts empty after a failed read, keeps later visits when the save fails too', async () => {
    stored = async () => {
      throw new Error('no');
    };
    set.mockRejectedValueOnce(new Error('disk'));
    await show('a');
    await wait(3000);
    expect(ids()).toEqual(['a']);
  });
});
