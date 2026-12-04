// What happened to background sessions since the app was closed (007): the "Restored <n> session(s)" banner, and the
// banner for a tmux server that could not be checked.
import type { StartupReportDto } from '../../shared/lifecycle';

export type ReconcileResult = { ok: true } | { ok: false; reason: string | null };

export interface StartupReportPorts {
  // The sessions that were running when the app started.
  atStart: readonly string[];
  isRunning(sessionId: string): boolean;
  // Runs once, after the first reconciliation that could read tmux.
  restored(sessionIds: string[]): Promise<void>;
  changed(): void;
}

export class StartupReport {
  private counts: { restored: number; ended: number } | null = null;
  private unreachable: string | null = null;
  private checked = false;

  constructor(private readonly ports: StartupReportPorts) {}

  // Every reconciliation result comes here. A reason of null (tmux is not installed) shows no banner: 003 covers it.
  async apply(result: ReconcileResult): Promise<void> {
    const before = JSON.stringify(this.get());
    let survivors: string[] | null = null;
    if (!result.ok) {
      this.unreachable = result.reason;
    } else {
      this.unreachable = null;
      if (!this.checked) {
        this.checked = true;
        survivors = this.ports.atStart.filter((id) => this.ports.isRunning(id));
        const ended = this.ports.atStart.length - survivors.length;
        if (this.ports.atStart.length > 0) this.counts = { restored: survivors.length, ended };
      }
    }
    if (JSON.stringify(this.get()) !== before) this.ports.changed();
    if (survivors !== null) await this.ports.restored(survivors);
  }

  // The restore banner is shown once per start: dismissing it is not persisted.
  dismiss(): void {
    this.counts = null;
    this.ports.changed();
  }

  get(): StartupReportDto {
    return { restored: this.counts, unreachable: this.unreachable };
  }
}
