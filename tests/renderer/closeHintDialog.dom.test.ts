// @vitest-environment jsdom
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CloseHintDialog } from '../../src/renderer/app/CloseHintDialog';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLDivElement;

afterEach(() => {
  if (root) act(() => root?.unmount());
  root = null;
  container.remove();
  delete (window as { seh?: unknown }).seh;
});

// Renders the dialog and delivers the main process's "close held back" message.
async function open(isMac: boolean): Promise<HTMLElement> {
  let ask: () => void = () => undefined;
  (window as { seh?: unknown }).seh = {
    app: {
      onCloseHint: (listener: () => void) => {
        ask = listener;
        return () => undefined;
      },
      closeWindow: vi.fn(async () => undefined),
    },
  };
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => root?.render(createElement(CloseHintDialog, { isMac })));
  await act(async () => ask());
  return document.body.querySelector('[role="dialog"]') as HTMLElement;
}

const buttons = (dialog: HTMLElement) => [...dialog.querySelectorAll('button')].map((b) => b.textContent).filter(Boolean);

describe('first window close dialog (007)', () => {
  it.each([
    [false, 'Closing the window does not stop your sessions. The app stays in the tray. To stop the app, use Quit in the tray menu.'],
    [true, 'Closing the window does not stop your sessions. The app stays in the dock. To stop the app, use Quit in the app menu.'],
  ])('words the text for isMac=%s', async (isMac, text) => {
    const dialog = await open(isMac);
    expect(dialog.querySelector('p')?.textContent).toBe(text);
    expect(buttons(dialog)).toEqual(['Cancel', 'Close window']);
    expect(document.activeElement?.textContent).toBe('Close window');
  });
});
