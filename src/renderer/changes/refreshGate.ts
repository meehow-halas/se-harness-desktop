// Refresh scheduling for the Changes pane (050). Requests are debounced: several within `delayMs` start one run. A request
// made while a run is in flight starts exactly one more run after it. Two runs never overlap.

export interface RefreshGate {
  request(): void;
  // A run without the debounce, for a user's choice (104); after the run in flight, when there is one.
  now(): void;
  cancel(): void;
}

export function createRefreshGate(run: () => Promise<void>, delayMs: number): RefreshGate {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let running = false;
  let again: 'no' | 'later' | 'now' = 'no';
  let cancelled = false;

  function schedule(): void {
    if (timer !== null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      void start();
    }, delayMs);
  }

  async function start(): Promise<void> {
    if (cancelled) return;
    running = true;
    try {
      await run();
    } catch {
      // The run reports its own errors; a thrown one must not stop later runs.
    } finally {
      running = false;
    }
    if (again === 'no' || cancelled) return;
    const next = again;
    again = 'no';
    if (next === 'now') void start();
    else schedule();
  }

  return {
    request(): void {
      if (cancelled) return;
      if (running) {
        if (again === 'no') again = 'later';
        return;
      }
      schedule();
    },
    now(): void {
      if (cancelled) return;
      if (running) {
        again = 'now';
        return;
      }
      if (timer !== null) clearTimeout(timer);
      timer = null;
      void start();
    },
    cancel(): void {
      cancelled = true;
      if (timer !== null) clearTimeout(timer);
      timer = null;
    },
  };
}
