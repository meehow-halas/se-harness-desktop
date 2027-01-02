// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TerminalView, type TerminalHandle } from '../../src/renderer/terminal/TerminalView';

// Pasting copied files into the harness view (041, 105). xterm and the IPC boundary are stubbed; the paste key goes
// through the view's own key handler.
interface FakeTerminal {
  pasted: string[];
  key: ((e: KeyboardEvent) => boolean) | null;
  typed: (() => void) | null;
  data: ((data: string) => void) | null;
}
const terminals = vi.hoisted(() => [] as FakeTerminal[]);

vi.mock('@xterm/xterm', () => ({
  Terminal: class implements FakeTerminal {
    pasted: string[] = [];
    key: ((e: KeyboardEvent) => boolean) | null = null;
    typed: (() => void) | null = null;
    data: ((data: string) => void) | null = null;
    options: Record<string, unknown> = {};
    cols = 80;
    rows = 24;
    parser = { registerOscHandler: () => ({ dispose: () => undefined }) };
    constructor() {
      terminals.push(this);
    }
    loadAddon(): void {}
    open(): void {}
    focus(): void {}
    write(): void {}
    dispose(): void {}
    onKey(listener: () => void): { dispose(): void } {
      this.typed = listener;
      return { dispose: () => undefined };
    }
    onData(listener: (data: string) => void): { dispose(): void } {
      this.data = listener;
      return { dispose: () => undefined };
    }
    attachCustomKeyEventHandler(handler: (e: KeyboardEvent) => boolean): void {
      this.key = handler;
    }
    paste(text: string): void {
      this.pasted.push(text);
    }
  },
}));
vi.mock('@xterm/addon-fit', () => ({ FitAddon: class { fit(): void {} } }));
vi.mock('@xterm/addon-webgl', () => ({ WebglAddon: class { onContextLoss(): void {} } }));
vi.mock('@xterm/addon-web-links', () => ({ WebLinksAddon: class {} }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let files: string[];
let pathText: (id: string, paths: string[]) => Promise<string>;

beforeEach(() => {
  terminals.length = 0;
  files = ['/repo/a b.txt', '/repo/src'];
  pathText = async (id, paths) => `<${id}|${paths.join('|')}> `;
  vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} });
  vi.stubGlobal('seh', {
    uiState: { get: async () => true, set: async () => undefined },
    clipboard: { readFilePaths: async () => files, readText: async () => 'copied text', writeText: async () => undefined },
    sessions: {
      insertedPathText: (id: string, paths: string[]) => pathText(id, paths),
      open: async () => undefined,
      close: async () => undefined,
      input: () => undefined,
      resize: () => undefined,
      onEvent: () => () => undefined,
    },
  });
  root = createRoot(document.body.appendChild(document.createElement('div')));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function show(sessionId: string, pastesFiles = true): Promise<void> {
  const nothing = (): void => undefined;
  await act(async () =>
    root.render(createElement(TerminalView, { sessionId, name: sessionId, screenReaderMode: false, readOnly: false, onBack: nothing, onFocusBar: nothing, onSearch: nothing, pastesFiles })),
  );
}
async function paste(): Promise<void> {
  const event = new KeyboardEvent('keydown', { key: 'V', ctrlKey: true, shiftKey: true, cancelable: true });
  await act(async () => {
    expect(terminals.at(-1)?.key?.(event)).toBe(false);
  });
}

describe('pasting copied files (105)', () => {
  it('pastes the text the main process builds for this session', async () => {
    await show('s1');
    await paste();
    expect(terminals[0].pasted).toEqual(['<s1|/repo/a b.txt|/repo/src> ']);
  });

  it('pastes the absolute paths when that fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    pathText = async () => {
      throw new Error('gone');
    };
    await show('s1');
    await paste();
    expect(terminals[0].pasted).toEqual(["'/repo/a b.txt' /repo/src "]);
  });

  it('pastes text as before when no file is copied, and always in a Terminal pane', async () => {
    files = [];
    await show('s1');
    await paste();
    expect(terminals[0].pasted).toEqual(['copied text']);
    files = ['/repo/src'];
    act(() => root.render(null));
    await show('shell', false);
    await paste();
    expect(terminals.at(-1)?.pasted).toEqual(['copied text']);
  });

  it('pastes nothing when another session is shown before the text is ready', async () => {
    let ready: (text: string) => void = () => undefined;
    pathText = () => new Promise((resolve) => (ready = resolve));
    await show('s1');
    await paste();
    await show('s2');
    await act(async () => ready('@late '));
    expect(terminals.map((t) => t.pasted)).toEqual([[], []]);
  });
});

describe('user input (135)', () => {
  async function mount(readOnly: boolean) {
    const onUserInput = vi.fn();
    const handle: { current: TerminalHandle | null } = { current: null };
    const nothing = (): void => undefined;
    await act(async () =>
      root.render(createElement(TerminalView, { ref: handle, sessionId: 's1', name: 's1', screenReaderMode: false, readOnly, onBack: nothing, onFocusBar: nothing, onSearch: nothing, pastesFiles: true, onUserInput })),
    );
    const xterm = () => document.querySelector('.terminal-view__xterm')!;
    return { onUserInput, handle, xterm };
  }

  it('reports keys, pasted and inserted text, but not what the terminal sends by itself', async () => {
    const { onUserInput, handle, xterm } = await mount(false);
    act(() => terminals[0].data?.('\x1b[I'));
    expect(onUserInput).not.toHaveBeenCalled();
    const steps: Array<() => void> = [
      () => terminals[0].typed?.(),
      () => xterm().dispatchEvent(new Event('paste')),
      () => xterm().dispatchEvent(new Event('input')),
      () => xterm().dispatchEvent(new Event('compositionend')),
      () => handle.current?.paste('ref'),
    ];
    for (const step of steps) {
      onUserInput.mockClear();
      act(step);
      expect(onUserInput).toHaveBeenCalled();
    }
    onUserInput.mockClear();
    await paste();
    expect(onUserInput).toHaveBeenCalled();
  });

  it('reports nothing from a read-only view', async () => {
    const { onUserInput, handle, xterm } = await mount(true);
    act(() => {
      terminals[0].typed?.();
      xterm().dispatchEvent(new Event('paste'));
      handle.current?.paste('ref');
    });
    expect(onUserInput).not.toHaveBeenCalled();
  });
});
