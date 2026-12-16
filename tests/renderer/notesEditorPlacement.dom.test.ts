// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReviewNotesBar, type ReviewNotesBarProps } from '../../src/renderer/notes/ReviewNotesBar';
import { STRINGS } from '../../src/renderer/projects/strings';
import type { ReviewNote } from '../../src/shared/reviewNotes';

// DOM tests (060 D4): the note editor is placed above the footer, inside the pane, and follows resize. jsdom has no
// layout, so the pane and footer rects are stubbed on their elements.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const notes: ReviewNote[] = [
  { id: 'n1', text: 'first note', refs: [] },
  { id: 'n2', text: 'second note', refs: [] },
];

function props(): ReviewNotesBarProps {
  return {
    notes,
    removed: null,
    warning: null,
    onInsert: vi.fn(),
    onEdit: vi.fn(),
    onDelete: vi.fn(),
    onClear: vi.fn(),
    onRestore: vi.fn(),
  };
}

let host: HTMLDivElement;
const roots: Root[] = [];
const originalWidth = window.innerWidth;
const originalHeight = window.innerHeight;

function setViewport(width: number, height: number): void {
  Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
  Object.defineProperty(window, 'innerHeight', { value: height, configurable: true });
}

function rect(left: number, top: number, width: number, height: number): DOMRect {
  return { x: left, y: top, left, top, width, height, right: left + width, bottom: top + height, toJSON: () => ({}) } as DOMRect;
}

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
});

afterEach(() => {
  for (const r of roots) act(() => r.unmount());
  roots.length = 0;
  host.remove();
  delete (window as { seh?: unknown }).seh;
  setViewport(originalWidth, originalHeight);
  vi.restoreAllMocks();
});

function editorOf(): HTMLElement | null {
  return document.body.querySelector<HTMLElement>('[role="dialog"]');
}

function editButton(index: number): HTMLButtonElement | undefined {
  return Array.from(host.querySelectorAll<HTMLButtonElement>('button')).find((b) => b.getAttribute('aria-label') === STRINGS.review.editOne(index));
}

// Mounts the footer inside `host` (the pane), stubs the rects, expands the footer and opens the editor of note 1.
async function openEditor(paneRect: DOMRect, footerRect: DOMRect): Promise<{ footer: HTMLElement }> {
  // No uiState store: the footer's expanded state falls back to its default, collapsed (footerExpanded.ts).
  delete (window as { seh?: unknown }).seh;
  const root = createRoot(host);
  roots.push(root);
  await act(async () => {
    root.render(createElement(ReviewNotesBar, props()));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const footer = host.querySelector<HTMLElement>('.review-bar');
  if (footer === null) throw new Error('footer not rendered');
  host.getBoundingClientRect = () => paneRect;
  footer.getBoundingClientRect = () => footerRect;
  await act(async () => {
    host.querySelector<HTMLButtonElement>('.review-bar__line button')?.click();
  });
  await act(async () => {
    editButton(1)?.click();
  });
  return { footer };
}

describe('note editor placement (060 D4)', () => {
  it('the editor sits inside the pane, clamped to 8 px from its edges, when the pane is 320 px wide', async () => {
    setViewport(1000, 800);
    await openEditor(rect(0, 0, 320, 800), rect(200, 600, 300, 180));
    const editor = editorOf();
    expect(editor).not.toBeNull();
    expect(editor?.style.left).toBe('8px');
    expect(editor?.style.width).toBe('304px');
  });

  it('the editor is clamped to the pane right edge when the footer starts past it', async () => {
    setViewport(1000, 800);
    await openEditor(rect(0, 0, 1000, 800), rect(900, 600, 100, 180));
    const editor = editorOf();
    expect(editor?.style.left).toBe('512px');
    expect(editor?.style.width).toBe('480px');
  });

  it('the editor bottom is 8 px above the footer top, and its height is limited to the space above the footer', async () => {
    setViewport(1000, 800);
    await openEditor(rect(0, 0, 1000, 800), rect(200, 600, 600, 180));
    const editor = editorOf();
    expect(editor?.style.bottom).toBe('208px');
    expect(editor?.style.maxHeight).toBe('584px');
    expect(editor?.style.left).toBe('200px');
    expect(editor?.style.width).toBe('480px');
  });

  it('a resize moves the editor with the footer', async () => {
    setViewport(1000, 800);
    const { footer } = await openEditor(rect(0, 0, 1000, 800), rect(200, 600, 600, 180));
    expect(editorOf()?.style.bottom).toBe('208px');
    footer.getBoundingClientRect = () => rect(200, 400, 600, 180);
    await act(async () => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(editorOf()?.style.bottom).toBe('408px');
    expect(editorOf()?.style.maxHeight).toBe('384px');
  });

  it('opening the editor does not set a style on the footer', async () => {
    setViewport(1000, 800);
    const { footer } = await openEditor(rect(0, 0, 1000, 800), rect(200, 600, 600, 180));
    expect(editorOf()).not.toBeNull();
    expect(footer.getAttribute('style')).toBeNull();
  });
});
