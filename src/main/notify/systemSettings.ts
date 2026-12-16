// The system's notification settings page (012). Only macOS has a link to it; elsewhere nothing is opened.
export async function openNotificationSettings(platform: NodeJS.Platform, openExternal: (url: string) => Promise<void>): Promise<void> {
  if (platform === 'darwin') await openExternal('x-apple.systempreferences:com.apple.Notifications-Settings.extension');
}
