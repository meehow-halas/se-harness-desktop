// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ArtifactPreview } from '../../src/renderer/artifacts/ArtifactPreview';
import { ArtifactsPanel } from '../../src/renderer/artifacts/ArtifactsPanel';
import { ToastProvider } from '../../src/renderer/ui/Toasts';
import { isMacPlatform } from '../../src/renderer/terminal/chords';
import type { ComposerState, ReviewNotesApi } from '../../src/renderer/notes/useReviewNotes';
import { EMPTY_NOTES_STATE, type NotesState } from '../../src/shared/reviewNotes';
import { artifactBlockRef } from '../../src/shared/artifactNotes';
import type { ArtifactTreeDto } from '../../src/shared/artifacts';
import { textPoint } from '../fixtures/domText';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const REF = 'artifact:/plan.md';
const TEXT = ['# Plan', '', 'first paragraph', 'continues here', '', '- item one', '- item two'].join('\n');

function chord(): KeyboardEvent {
  return new KeyboardEvent('keydown', { code: 'KeyL', ...(isMacPlatform() ? { metaKey: true } : { ctrlKey: true, shiftKey: true }), bubbles: true, cancelable: true });
}

function notesApi(state: NotesState = EMPTY_NOTES_STATE) {
  const setComposer = vi.fn();
  const add = vi.fn();
  const replaceRefs = vi.fn();
  const markInserted = vi.fn();
  const api = {
    state,
    add,
    edit: vi.fn(),
    remove: vi.fn(),
    clear: vi.fn(),
    markInserted,
    restore: vi.fn(),
    replaceRefs,
    draft: '',
    setDraft: vi.fn(),
    composer: null as ComposerState | null,
    setComposer,
  } satisfies ReviewNotesApi;
  return { api, setComposer, add, replaceRefs, markInserted };
}

async function flush(): Promise<void> {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function selectBetween(a: Node, ao: number, b: Node, bo: number): void {
  const range = document.createRange();
  range.setStart(a, ao);
  range.setEnd(b, bo);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

describe('artifact review notes in the preview (077)', () => {
  let host: HTMLDivElement;
  let root: Root;
  let originalBox: typeof Range.prototype.getBoundingClientRect;

  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class { observe(): void {} unobserve(): void {} disconnect(): void {} });
    originalBox = Range.prototype.getBoundingClientRect;
    Range.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, toJSON: () => ({}) }) as DOMRect;
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    Range.prototype.getBoundingClientRect = originalBox;
    window.getSelection()?.removeAllRanges();
    delete (window as { seh?: unknown }).seh;
    vi.unstubAllGlobals();
  });

  async function mount(content: string, notes: ReviewNotesApi): Promise<void> {
    await act(async () => {
      root.render(createElement(ArtifactPreview, { artifactRef: REF, content, notes, canInsert: true, onNotesCount: () => undefined }));
    });
    await flush();
  }
  const region = (): HTMLElement => host.querySelector<HTMLElement>('.files-preview__content') as HTMLElement;
  async function press(): Promise<void> {
    await act(async () => {
      region().dispatchEvent(chord());
    });
    await flush();
  }

  it('a selection across a paragraph into a list item gives the block range with (block)', async () => {
    const { api, setComposer } = notesApi();
    await mount(TEXT, api);
    const paragraph = host.querySelector('[data-src-start="3"]')?.firstChild as Node;
    const item = host.querySelector('li')?.firstChild as Node;
    region().focus();
    selectBetween(paragraph, 2, item, 3);
    await press();
    const composer = setComposer.mock.calls[0][0] as ComposerState;
    expect(composer.refs[0]).toMatchObject({ path: REF, absolutePath: REF, kind: 'markdown', startLine: 3 });
    expect(composer.refs[0].endLine).toBeGreaterThanOrEqual(6);
    expect(composer.refs[0].quote[0].text).toBe('first paragraph');
  });

  it('Source view: lines of the selection, the quote is the full source lines', async () => {
    const { api, setComposer } = notesApi();
    await mount(TEXT, api);
    await act(async () => {
      (host.querySelector('button[aria-label="Source"]') as HTMLElement).click();
    });
    const pre = host.querySelector('.files-preview__text') as HTMLElement;
    region().focus();
    selectBetween(...textPoint(pre, TEXT.indexOf('first') + 2), ...textPoint(pre, TEXT.indexOf('continues') + 3));
    await press();
    const ref = (setComposer.mock.calls[0][0] as ComposerState).refs[0];
    expect(ref).toMatchObject({ kind: 'lines', startLine: 3, endLine: 4 });
    expect(ref.quote.map((q) => q.text)).toEqual(['first paragraph', 'continues here']);
  });

  it('Source view: coloured, with the text unchanged, and a selection across coloured spans gives its lines (103)', async () => {
    const source = '---\nid: one\ntitle: Two\n---\n\n# Plan\n\n- **bold** `code`\nend\n';
    const { api, setComposer } = notesApi();
    await mount(source, api);
    await act(async () => {
      (host.querySelector('button[aria-label="Source"]') as HTMLElement).click();
    });
    const pre = host.querySelector('.files-preview__text') as HTMLElement;
    expect(pre.textContent).toBe(source);
    expect(pre.querySelector('.hljs-section')?.textContent).toContain('# Plan');
    expect(pre.querySelector('.hljs-attr')?.textContent).toBe('id:');
    region().focus();
    selectBetween(...textPoint(pre, source.indexOf('Two') + 1), ...textPoint(pre, source.indexOf('code') + 2));
    await press();
    const ref = (setComposer.mock.calls[0][0] as ComposerState).refs[0];
    expect(ref).toMatchObject({ kind: 'lines', startLine: 3, endLine: 8 });
    expect(ref.quote.map((q) => q.text)).toEqual(source.split('\n').slice(2, 8));
  });

  it('no selection with focus in the region gives a whole-artifact note', async () => {
    const { api, setComposer } = notesApi();
    await mount(TEXT, api);
    region().focus();
    await press();
    expect((setComposer.mock.calls[0][0] as ComposerState).refs[0]).toMatchObject({ kind: 'file', startLine: null, path: REF });
  });

  it('a selection partly outside the preview region does nothing', async () => {
    const { api, setComposer } = notesApi();
    await mount(TEXT, api);
    const outside = document.createElement('p');
    outside.textContent = 'outside text';
    document.body.appendChild(outside);
    region().focus();
    selectBetween(host.querySelector('[data-src-start="3"]')?.firstChild as Node, 1, outside.firstChild as Node, 4);
    await press();
    expect(setComposer).not.toHaveBeenCalled();
    outside.remove();
  });

  it('a held change shows "Changed, refresh" while a selection exists; pressing it shows the new text', async () => {
    const { api } = notesApi();
    await mount(TEXT, api);
    region().focus();
    selectBetween(host.querySelector('[data-src-start="3"]')?.firstChild as Node, 1, host.querySelector('[data-src-start="3"]')?.firstChild as Node, 5);
    await act(async () => {
      root.render(createElement(ArtifactPreview, { artifactRef: REF, content: TEXT.replace('first', 'FIRST'), notes: api, canInsert: true }));
    });
    expect(host.textContent).toContain('Changed, refresh');
    expect(host.textContent).toContain('first paragraph');
    await act(async () => {
      Array.from(host.querySelectorAll('button')).find((b) => b.textContent === 'Changed, refresh')?.click();
    });
    expect(host.textContent).toContain('FIRST paragraph');
    expect(host.textContent).not.toContain('Changed, refresh');
  });

  it('a marker is named "Note n: first 40 characters" with an ellipsis when cut', async () => {
    const long = 'x'.repeat(50);
    const note = { id: 'n1', text: long, refs: [artifactBlockRef({ ref: REF, content: TEXT, blocks: [[2, 4]] })] };
    const { api } = notesApi({ notes: [note], removed: null });
    await mount(TEXT, api);
    const marker = host.querySelector<HTMLElement>('.files-preview__marker');
    expect(marker?.getAttribute('aria-label')).toBe(`Note 1: ${'x'.repeat(40)}…`);
    expect(host.textContent).toContain('1 review note');
  });

  describe('in the Artifacts pane', () => {
    const tree: ArtifactTreeDto = { supported: true, nodes: [{ ref: REF, kind: 'file', scope: 'session', owner: 'S', context: false, version: 1 }] };
    let current: string;
    function bridge(supported: boolean): void {
      (window as { seh?: unknown }).seh = {
        settings: { get: async (_k: string, f: unknown) => f, set: async () => undefined },
        sessions: { onChanged: () => () => undefined },
        clipboard: { writeText: async () => undefined },
        uiState: { get: async () => null, set: async () => undefined },
        artifacts: {
          tree: async () => ({ ...tree, supported }),
          read: async () => ({ content: current, version: 1 }),
          setContext: async () => tree.nodes[0],
          contextState: async () => 'none',
          onChanged: () => () => undefined,
        },
      };
    }
    async function mountPanel(notes: ReviewNotesApi, onInsertText: (t: string) => void): Promise<void> {
      await act(async () => {
        root.render(
          createElement(ToastProvider, null, createElement(ArtifactsPanel, { scope: { kind: 'session', id: 's1' }, mode: 'session', notes, inputStatus: 'idle', onInsertText })),
        );
      });
      await flush();
      await act(async () => {
        (host.querySelector(`[data-ref="${CSS.escape(REF)}"]`) as HTMLElement).click();
      });
      await flush();
    }
    const note = (text: string) => ({ id: 'n1', text, refs: [artifactBlockRef({ ref: REF, content: TEXT, blocks: [[2, 4]] })] });

    it('Insert checks the store first: a moved note inserts its new range, a changed one is marked, no Enter', async () => {
      current = ['intro', ...TEXT.split('\n')].join('\n');
      bridge(true);
      const { api, replaceRefs, markInserted } = notesApi({ notes: [note('Tighten')], removed: null });
      const paste = vi.fn();
      await mountPanel(api, paste);
      await act(async () => {
        Array.from(host.querySelectorAll('button')).find((b) => b.textContent === 'Insert')?.click();
      });
      await flush();
      expect(paste).toHaveBeenCalledTimes(1);
      const text = paste.mock.calls[0][0] as string;
      expect(text).toBe(`1. ${REF}:4-5 (block)\n> first paragraph\n> continues here\nTighten`);
      expect(text).not.toMatch(/\n$/);
      expect(replaceRefs).toHaveBeenCalled();
      expect(markInserted).toHaveBeenCalledWith(['n1']);
    });

    it('a changed artifact text gets the "Artifact text changed" mark and its suffix in the inserted text', async () => {
      current = TEXT.replace('continues here', 'something else');
      bridge(true);
      const { api, replaceRefs } = notesApi({ notes: [note('x')], removed: null });
      const paste = vi.fn();
      await mountPanel(api, paste);
      await act(async () => {
        Array.from(host.querySelectorAll('button')).find((b) => b.textContent === 'Insert')?.click();
      });
      await flush();
      expect((paste.mock.calls[0][0] as string).split('\n')[0]).toBe(`1. ${REF}:3-4 (block) (code changed since this comment)`);
      expect(replaceRefs.mock.calls.some((c) => (c[1] as { codeChanged: boolean }[])[0].codeChanged)).toBe(true);
    });

    it('without references Insert does nothing and gives its reason', async () => {
      current = TEXT;
      bridge(false);
      const { api } = notesApi({ notes: [note('x')], removed: null });
      const paste = vi.fn();
      await mountPanel(api, paste);
      const insert = Array.from(host.querySelectorAll('button')).find((b) => b.textContent === 'Insert') as HTMLElement;
      expect(insert.getAttribute('aria-disabled')).toBe('true');
      const reason = document.getElementById(insert.getAttribute('aria-describedby') ?? '');
      expect(reason?.textContent).toBe('References need Claude Code or omp.');
      await act(async () => {
        insert.click();
      });
      await flush();
      expect(paste).not.toHaveBeenCalled();
    });
  });
});
