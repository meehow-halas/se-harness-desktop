// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useReviewNotes, type ReviewNotesApi } from '../../src/renderer/notes/useReviewNotes';
import type { JsonValue } from '../../src/shared/api';
import type { NoteRef, ReviewNote } from '../../src/shared/reviewNotes';

// DOM tests (058): the notes list is stored per session in ui_state, loads back, follows a session switch, and a
// refused save keeps the notes in memory and calls the error hook.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ref: NoteRef = {
  path: 'app/src/a.ts',
  absolutePath: '/repo/app/src/a.ts',
  startLine: 2,
  endLine: 2,
  side: 'new',
  quote: [{ type: 'add', text: 'x();' }],
  codeChanged: false,
};

function stored(id: string, text: string): ReviewNote {
  return { id, text, refs: [ref] };
}

let store: Map<string, JsonValue>;
let setFails: boolean;
let root: Root | null = null;
let container: HTMLDivElement;
let api: { current: ReviewNotesApi | null };
let onSaveError: ReturnType<typeof vi.fn>;

beforeEach(() => {
  store = new Map();
  setFails = false;
  container = document.createElement('div');
  document.body.appendChild(container);
  api = { current: null };
  onSaveError = vi.fn();
  (window as { seh?: unknown }).seh = {
    uiState: {
      get: async (key: string) => store.get(key) ?? null,
      set: async (key: string, value: JsonValue) => {
        if (setFails) throw new Error('disk full');
        store.set(key, value);
      },
    },
  };
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  delete (window as { seh?: unknown }).seh;
});

function Probe(props: { sessionId: string }) {
  api.current = useReviewNotes(props.sessionId, onSaveError);
  return null;
}

async function mount(sessionId: string): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(createElement(Probe, { sessionId }));
  });
  await settle();
}

async function switchTo(sessionId: string): Promise<void> {
  await act(async () => {
    root?.render(createElement(Probe, { sessionId }));
  });
  await settle();
}

async function settle(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe('review notes persistence (058)', () => {
  it('loads the notes stored for its session and keeps them under that session\'s key', async () => {
    store.set('review-notes:s1', [stored('n1', 'Why?')]);
    await mount('s1');
    expect(api.current?.state.notes).toEqual([stored('n1', 'Why?')]);
  });

  it('saves the list after an add, under the session key, as plain data', async () => {
    await mount('s1');
    await act(async () => {
      api.current?.add(stored('n2', 'New one'));
    });
    await settle();
    expect(store.get('review-notes:s1')).toEqual([stored('n2', 'New one')]);
  });

  it('shows the notes of the session it switches to, and does not carry the old ones over', async () => {
    store.set('review-notes:s1', [stored('n1', 'From s1')]);
    await mount('s1');
    await switchTo('s2');
    expect(api.current?.state.notes).toEqual([]);
    await act(async () => {
      api.current?.add(stored('n3', 'In s2'));
    });
    await settle();
    expect(store.get('review-notes:s1')).toEqual([stored('n1', 'From s1')]);
    expect(store.get('review-notes:s2')).toEqual([stored('n3', 'In s2')]);
  });

  it('keeps the notes in memory and reports the error when a save is refused', async () => {
    await mount('s1');
    setFails = true;
    await act(async () => {
      api.current?.add(stored('n4', 'Kept'));
    });
    await settle();
    expect(api.current?.state.notes).toEqual([stored('n4', 'Kept')]);
    expect(onSaveError).toHaveBeenCalledOnce();
  });

  it('a failed load blocks saves, so the stored notes are not overwritten by an empty list', async () => {
    store.set('review-notes:s1', [stored('n1', 'Stored')]);
    const original = window.seh.uiState.get;
    window.seh.uiState.get = async () => {
      throw new Error('read failed');
    };
    await mount('s1');
    window.seh.uiState.get = original;
    await act(async () => {
      api.current?.add(stored('n5', 'New after the failed read'));
    });
    await settle();
    expect(store.get('review-notes:s1')).toEqual([stored('n1', 'Stored')]);
    expect(onSaveError).toHaveBeenCalled();
  });

  it('keeps an add made before the load answers, and saves it with the stored notes', async () => {
    store.set('review-notes:s1', [stored('n1', 'Stored')]);
    let answer: (value: JsonValue | null) => void = () => undefined;
    const original = window.seh.uiState.get;
    window.seh.uiState.get = () => new Promise((resolve) => {
      answer = resolve;
    });
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement(Probe, { sessionId: 's1' }));
    });
    await act(async () => {
      api.current?.add(stored('n6', 'Before the load'));
    });
    await act(async () => {
      answer(store.get('review-notes:s1') ?? null);
    });
    window.seh.uiState.get = original;
    await settle();
    expect(api.current?.state.notes.map((n) => n.id)).toEqual(['n1', 'n6']);
    expect(store.get('review-notes:s1')).toEqual([stored('n1', 'Stored'), stored('n6', 'Before the load')]);
  });

  it('keeps the unfinished note text of a session when the session is left and come back to', async () => {
    await mount('s1');
    await act(async () => {
      api.current?.setDraft('half-written thought');
    });
    await switchTo('s2');
    expect(api.current?.draft).toBe('');
    await switchTo('s1');
    expect(api.current?.draft).toBe('half-written thought');
    expect(store.has('review-notes:s1')).toBe(false);
  });

  // 058 requirement: the state lives above the side pane, so a consumer that unmounts on a kind change (here "changes"
  // to "files") does not take the notes, the draft or the open composer with it. Stateful consumers would fail this.
  it('keeps the notes, the draft and the open composer when the Changes consumer unmounts and comes back', async () => {
    const seen: { api: ReviewNotesApi | null } = { api: null };
    function Consumer(props: { api: ReviewNotesApi }) {
      seen.api = props.api;
      return null;
    }
    function Owner(props: { kind: 'changes' | 'files' }) {
      const owned = useReviewNotes('s1', () => undefined);
      return props.kind === 'changes' ? createElement(Consumer, { api: owned }) : null;
    }
    store.set('review-notes:s1', [stored('n1', 'Stored')]);
    root = createRoot(container);
    await act(async () => {
      root?.render(createElement(Owner, { kind: 'changes' }));
    });
    await settle();
    await act(async () => {
      seen.api?.setDraft('unfinished');
      seen.api?.setComposer({ refs: [ref], position: { left: 1, top: 2 }, returnFocus: null, headerIndex: 0 });
    });
    await act(async () => {
      root?.render(createElement(Owner, { kind: 'files' }));
    });
    expect(seen.api).not.toBeNull();
    await act(async () => {
      root?.render(createElement(Owner, { kind: 'changes' }));
    });
    expect(seen.api?.state.notes).toEqual([stored('n1', 'Stored')]);
    expect(seen.api?.draft).toBe('unfinished');
    expect(seen.api?.composer).toEqual({ refs: [ref], position: { left: 1, top: 2 }, returnFocus: null, headerIndex: 0 });
  });
});
