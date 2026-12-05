// Handing a notification to the system (012) and remembering whether the system accepted it.

import type { NotificationStateDto, TestNotificationResultDto } from '../../shared/notifications';
import type { NotificationText } from './content';

export const TEST_CONFIRM_MS = 5000;
export const TEST_TEXT: NotificationText = { title: 'Test notification', body: 'Notifications work.' };

export interface SystemNotification {
  on(event: 'show' | 'click' | 'close', listener: () => void): unknown;
  on(event: 'failed', listener: (event: unknown, error: string) => void): unknown;
  show(): void;
}

export interface DeliveryPorts {
  supported(): boolean;
  create(text: NotificationText): SystemNotification;
  changed(): void;
  log(line: string): void;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(handle: unknown): void;
}

export class NotificationDelivery {
  private failed = false;
  // A notification that is garbage collected loses its click listener.
  private readonly live = new Set<SystemNotification>();
  private readonly timers = new Set<unknown>();

  constructor(private readonly ports: DeliveryPorts) {}

  state(): NotificationStateDto {
    return { failed: this.failed || !this.ports.supported() };
  }

  send(text: NotificationText, onClick: () => void, onResult: (error: string | null) => void = () => undefined): void {
    if (!this.ports.supported()) {
      onResult('Desktop notifications are not available.');
      return;
    }
    try {
      const notification = this.ports.create(text);
      this.live.add(notification);
      notification.on('show', () => {
        this.setFailed(false);
        onResult(null);
      });
      notification.on('failed', (_event, error) => {
        this.live.delete(notification);
        this.ports.log(`Notification failed: ${error}`);
        this.setFailed(true);
        onResult(error);
      });
      notification.on('click', () => {
        this.live.delete(notification);
        onClick();
      });
      notification.on('close', () => this.live.delete(notification));
      notification.show();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.ports.log(`Notification failed: ${message}`);
      this.setFailed(true);
      onResult(message);
    }
  }

  // "Send test notification": the answer of the system, or that it gave none.
  test(onClick: () => void): Promise<TestNotificationResultDto> {
    return new Promise((resolve) => {
      let done = false;
      const finish = (result: TestNotificationResultDto): void => {
        if (done) return;
        done = true;
        this.timers.delete(timer);
        this.ports.clearTimer(timer);
        resolve(result);
      };
      const timer = this.ports.setTimer(
        () => finish({ ok: false, message: 'The system did not confirm the test notification.' }),
        TEST_CONFIRM_MS,
      );
      this.timers.add(timer);
      this.send(TEST_TEXT, onClick, (error) =>
        finish(error === null ? { ok: true } : { ok: false, message: `Could not send the test notification. ${error}` }),
      );
    });
  }

  dispose(): void {
    for (const timer of this.timers) this.ports.clearTimer(timer);
    this.timers.clear();
    this.live.clear();
  }

  private setFailed(next: boolean): void {
    if (this.failed === next) return;
    this.failed = next;
    this.ports.changed();
  }
}
