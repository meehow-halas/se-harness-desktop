import { createRefreshGate, type RefreshGate } from './refreshGate';

// The refresh pace of the Changes pane (050), shared with the change marks of the Files tree (106): once at the start,
// then every 2 s, every 6 s when the window is not focused, on window focus, and not while the window is hidden.

const POLL_FOCUSED_MS = 2000;
const POLL_UNFOCUSED_MS = 6000;
const DEBOUNCE_MS = 500;

export interface RefreshPolling {
  gate: RefreshGate;
  // Ends the timers, the listener and the gate.
  stop(): void;
}

export function startRefreshPolling(run: () => Promise<void>): RefreshPolling {
  const gate = createRefreshGate(run, DEBOUNCE_MS);
  let lastRequest = Date.now();
  const request = (): void => {
    lastRequest = Date.now();
    gate.request();
  };
  // The first read starts when the view is shown, without the debounce (137).
  gate.now();
  const timer = setInterval(() => {
    if (document.hidden) return;
    const interval = document.hasFocus() ? POLL_FOCUSED_MS : POLL_UNFOCUSED_MS;
    if (Date.now() - lastRequest < interval) return;
    request();
  }, POLL_FOCUSED_MS);
  window.addEventListener('focus', request);
  return {
    gate,
    stop(): void {
      clearInterval(timer);
      window.removeEventListener('focus', request);
      gate.cancel();
    },
  };
}
