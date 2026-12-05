// What must stop before the app exits. The process can still run timers and socket events after `will-quit`, so
// everything that reads the database stops before it is closed.

export class Shutdown {
  private steps: (() => void)[] = [];

  // Steps run last-added first: add the database first, so it closes after everything that uses it.
  add(step: () => void): void {
    this.steps.push(step);
  }

  run(): void {
    for (const step of this.steps.splice(0).reverse()) {
      try {
        step();
      } catch (err) {
        console.warn('Shutdown step failed:', err);
      }
    }
  }
}
