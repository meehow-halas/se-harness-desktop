// @vitest-environment jsdom
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FilesSplit } from '../../src/renderer/files/FilesSplit';
import { dragTipPosition } from '../../src/renderer/ui/DragSplitter';

// 133: the drag tooltip on the tab split (Files, Artifacts, Tasks). The body is 1000 px wide from x=0.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let container: HTMLDivElement;
let saved: unknown[];

beforeEach(async () => {
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
  saved = [];
  vi.stubGlobal('ResizeObserver', class {
    observe(): void {}
    disconnect(): void {}
  });
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 1000 } as DOMRect);
  Object.assign(HTMLElement.prototype, { setPointerCapture: () => undefined, releasePointerCapture: () => undefined });
  (window as { seh?: unknown }).seh = { settings: { get: async (_k: string, fallback: unknown) => fallback, set: async (_k: string, v: unknown) => void saved.push(v) } };
  await act(async () => root.render(createElement(FilesSplit, { preview: null, tree: null })));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  delete (window as { seh?: unknown }).seh;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const tip = (): Element | null => document.querySelector('.drag-tooltip');
const splitter = (): Element => container.querySelector('[role="separator"]') as Element;
const pointer = async (type: string, x = 0): Promise<void> => {
  await act(async () => void splitter().dispatchEvent(new MouseEvent(type, { clientX: x, clientY: 100, bubbles: true })));
};

describe('tab split drag tooltip (133)', () => {
  it('shows the right column percent during the drag only, and stores exactly 50 near the middle', async () => {
    await pointer('pointerover', 500);
    await pointer('pointermove', 300);
    expect(tip()).toBeNull();
    await pointer('pointerdown', 500);
    expect(tip()).toBeNull();
    await pointer('pointermove', 400);
    expect(tip()?.textContent).toBe('60%');
    await pointer('pointermove', 100); // past the 320 px minimum
    expect(tip()?.textContent).toBe('68%');
    expect(tip()?.getAttribute('aria-hidden')).toBe('true');
    expect(tip()?.parentElement).toBe(document.body);
    await pointer('pointermove', 507); // right column 49.3 %
    expect(tip()?.textContent).toBe('50%');
    await pointer('pointerup', 507);
    expect(tip()).toBeNull();
    expect(saved).toEqual([50]);
  });

  it.each(['pointercancel', 'lostpointercapture'])('removes the tooltip and ends the drag on %s', async (type) => {
    await pointer('pointerdown', 500);
    await pointer('pointermove', 400);
    await pointer(type);
    expect(tip()).toBeNull();
    expect(saved).toEqual([40]);
    await pointer('pointermove', 450);
    expect(tip()).toBeNull();
  });

  it('shows no tooltip for an arrow key', async () => {
    await act(async () => void splitter().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })));
    expect(saved).toEqual([45]);
    expect(tip()).toBeNull();
  });

  it('leaves no tooltip when the splitter is removed mid-drag', async () => {
    await pointer('pointerdown', 500);
    await pointer('pointermove', 300);
    await act(async () => root.render(null));
    expect(tip()).toBeNull();
  });
});

describe('dragTipPosition (133)', () => {
  const size = { width: 40, height: 20 };
  const view = { width: 800, height: 600 };
  const at = (x: number, y: number) => dragTipPosition({ x, y }, size, view);

  it('is 16 px below and right of the pointer, and flips at the right and bottom edges', () => {
    expect(at(100, 200)).toEqual({ left: 116, top: 216 });
    expect(at(790, 590)).toEqual({ left: 734, top: 554 });
  });

  it('stays inside the window when the pointer leaves it on any side', () => {
    expect(at(-100, -100)).toEqual({ left: 0, top: 0 });
    expect(at(2000, 2000)).toEqual({ left: 760, top: 580 });
  });
});
