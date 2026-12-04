// Logout and shutdown (007): the system announces them before it asks the app to quit.

export interface PowerEvents {
  on(event: 'shutdown', listener: () => void): unknown;
}

// A logout the user (or another app) cancels never reaches this app's quit, so the mark expires.
export const SYSTEM_QUIT_WINDOW_MS = 60_000;

// Returns whether a quit asked for now comes from the system.
export function watchSystemQuit(power: PowerEvents, quit: () => void, now: () => number = Date.now): () => boolean {
  let announcedAt: number | null = null;
  power.on('shutdown', () => {
    announcedAt = now();
    quit();
  });
  return () => announcedAt !== null && now() - announcedAt < SYSTEM_QUIT_WINDOW_MS;
}
