// @vitest-environment jsdom
import { createElement, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FilesPanel } from '../../src/renderer/files/FilesPanel';
import type { FileEntryDto } from '../../src/shared/api';
import { itemKeys, itemText } from './menuItemText';

// DOM test (046): the item menu of a Files row in both modes, with the files bridge replaced by a fake.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const entries: FileEntryDto[] = [
  { name: 'src', path: 'src', absolutePath: '/work/app/src', kind: 'directory', ignored: false },
  { name: 'README.md', path: 'README.md', absolutePath: '/work/app/README.md', kind: 'file', ignored: false },
];

let root: Root | null = null;
let container: HTMLDivElement;

beforeEach(() => {
  // jsdom has no ResizeObserver; the preview split only observes its width.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  container = document.createElement('div');
  document.body.appendChild(container);
  (window as { seh?: unknown }).seh = {
    worktrees: { list: async () => ({ state: 'ok', message: null, entries: [] }) },  // 061: the view's select reads the list
    settings: {
      get: async (_key: string, fallback: unknown) => fallback,
      set: async () => undefined,
    },
    files: {
      list: async () => entries,
      readPreview: async () => ({ kind: 'none', reason: 'binary', size: 0, mtimeMs: 0, limit: 0 }),
      watch: async () => undefined,
      unwatch: async () => undefined,
      onChanged: () => () => undefined,
    },
  };
});

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  delete (window as { seh?: unknown }).seh;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function render(element: ReactElement): Promise<void> {
  root = createRoot(container);
  await act(async () => {
    root?.render(element);
  });
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

function rowFor(path: string): HTMLElement {
  const row = container.querySelector<HTMLElement>(`[data-path="${path}"]`);
  if (row === null) throw new Error(`no row for ${path}`);
  return row;
}

async function rightClick(path: string): Promise<string[]> {
  await act(async () => {
    rowFor(path).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 }));
  });
  return Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')).map(itemText);
}

describe('Files row item menu (046)', () => {
  it('offers only "Open in terminal" in workspace and project Files', async () => {
    await render(createElement(FilesPanel, { scope: { kind: 'project', id: 'proj-1' }, name: 'app', mode: 'scope', onOpenInTerminal: () => undefined }));
    expect(await rightClick('README.md')).toEqual(['Open in terminal']);
  });

  it('puts "Open in terminal" first and "Insert path into session" second in session Files', async () => {
    await render(
      createElement(FilesPanel, {
        scope: { kind: 'session', id: 'sess-1' },
        name: 'app',
        mode: 'session',
        onInsert: () => undefined,
        onOpenInTerminal: () => undefined,
      }),
    );
    expect(await rightClick('src')).toEqual(['Open in terminal', 'Insert path into session']);
    expect(itemKeys()).toEqual([['Open in terminal', 'T'], ['Insert path into session', 'I']]);
  });

  it('opens the same menu from Shift+F10 on the focused row in workspace Files', async () => {
    await render(createElement(FilesPanel, { scope: { kind: 'project', id: 'proj-1' }, name: 'app', mode: 'scope', onOpenInTerminal: () => undefined }));
    await act(async () => {
      rowFor('README.md').focus();
    });
    await act(async () => {
      rowFor('README.md').dispatchEvent(new KeyboardEvent('keydown', { key: 'F10', shiftKey: true, bubbles: true, cancelable: true }));
    });
    expect(Array.from(document.body.querySelectorAll<HTMLElement>('[role="menuitem"]')).map(itemText)).toEqual(['Open in terminal']);
    expect(itemKeys()).toEqual([['Open in terminal', 'T']]);
  });

  it('calls back with the directory itself for a directory row and the parent for a file row', async () => {
    const onOpenInTerminal = vi.fn();
    await render(createElement(FilesPanel, { scope: { kind: 'project', id: 'proj-1' }, name: 'app', mode: 'scope', onOpenInTerminal }));
    await rightClick('src');
    await act(async () => {
      document.body.querySelector<HTMLElement>('[role="menuitem"]')?.click();
    });
    expect(onOpenInTerminal).toHaveBeenLastCalledWith('/work/app/src');
    await rightClick('README.md');
    await act(async () => {
      document.body.querySelector<HTMLElement>('[role="menuitem"]')?.click();
    });
    expect(onOpenInTerminal).toHaveBeenLastCalledWith('/work/app');
  });
});
