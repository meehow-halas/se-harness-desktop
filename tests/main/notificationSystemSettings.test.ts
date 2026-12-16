import { describe, expect, it, vi } from 'vitest';
import { openNotificationSettings } from '../../src/main/notify/systemSettings';

describe('Open System Settings (012, 065)', () => {
  it('opens the notification pane on darwin', async () => {
    const open = vi.fn(async () => undefined);
    await openNotificationSettings('darwin', open);
    expect(open).toHaveBeenCalledWith('x-apple.systempreferences:com.apple.Notifications-Settings.extension');
  });

  it('opens nothing on linux', async () => {
    const open = vi.fn(async () => undefined);
    await openNotificationSettings('linux', open);
    expect(open).not.toHaveBeenCalled();
  });
});
