// The one-time "Sessions keep running" dialog on the first window close (007).

export const CLOSE_HINT_SHOWN_KEY = 'lifecycle.closeHintShown';

export interface CloseSituation {
  // The app stays running without a window (staysRunningWithoutWindow); elsewhere the hint would not be true.
  staysRunning: boolean;
  // The window closes because the app quits.
  quitting: boolean;
  // The dialog was shown before.
  shown: boolean;
  // The page can show a dialog (loaded and not crashed).
  canAsk: boolean;
}

// True when this close is held back and the dialog is shown instead.
export function holdsClose(s: CloseSituation): boolean {
  return s.staysRunning && !s.quitting && !s.shown && s.canAsk;
}
