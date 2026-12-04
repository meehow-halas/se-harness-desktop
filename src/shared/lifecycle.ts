// Settings keys and quit flow values for the app lifecycle (007). Shared by main and renderer.

// Settings key (settings table): keep the system awake while a session is working. Off by default.
export const KEEP_AWAKE_KEY = 'keepAwakeWhileWorking';

// The choice the Quit dialog returns to the main process.
export type QuitChoice = 'leave' | 'endAll';

// Sent to the renderer when the app is asked to quit while sessions are live (007): the Quit dialog shows the count.
export interface QuitRequest {
  live: number;
}

// The answer to a Quit choice. "endAll" that fails for some sessions keeps the app open (007).
export type QuitResult = { ok: true } | { ok: false; failed: number; total: number; reason: string };

// What the keep-awake assertion is doing now: off (setting off), idle (on, nothing working), active (held), failed
// (the system refused the assertion).
export type KeepAwakeState = 'off' | 'idle' | 'active' | 'failed';

// What the window shows about background sessions after an app start (007).
export interface StartupReportDto {
  // null: nothing was running when the app closed, not checked yet, or the banner was dismissed.
  restored: { restored: number; ended: number } | null;
  // Why background sessions could not be checked; null when they could.
  unreachable: string | null;
}
