// "Keep the system awake while agents are working" (007). The assertion is held only while the setting is on and at
// least one session is `working`. The blocker is injected so the rule can be tested without Electron.

export interface SleepBlocker {
  start(type: 'prevent-app-suspension'): number;
  stop(id: number): void;
  isStarted(id: number): boolean;
}

import type { KeepAwakeState } from '../../shared/lifecycle';

export class KeepAwake {
  private blockerId: number | null = null;
  private enabled = false;
  private anyWorking = false;
  private failed = false;

  constructor(private readonly blocker: SleepBlocker) {}

  // Called when the setting changes or a session status changes.
  update(enabled: boolean, anyWorking: boolean): void {
    this.enabled = enabled;
    this.anyWorking = anyWorking;
    const want = enabled && anyWorking;
    const held = this.blockerId !== null && this.blocker.isStarted(this.blockerId);
    if (want && !held) {
      try {
        this.blockerId = this.blocker.start('prevent-app-suspension');
        this.failed = false;
      } catch {
        this.blockerId = null;
        this.failed = true;
      }
    } else if (!want) {
      if (held) this.blocker.stop(this.blockerId as number);
      this.blockerId = null;
      this.failed = false;
    }
  }

  state(): KeepAwakeState {
    if (!this.enabled) return 'off';
    if (this.failed) return 'failed';
    return this.blockerId !== null ? 'active' : 'idle';
  }
}
