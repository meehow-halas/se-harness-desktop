// The badge and the tray (012, 065): the same model on macOS and Linux, shown the way each host allows.

import { APP_DISPLAY_NAME } from '../../shared/notifications';
import { glyphBitmap } from './trayIcons';
import { trayMenu, type TrayActions, type TrayMenuItem, type TrayModel, type TrayVariant } from './trayModel';

export interface TitledWindow {
  setTitle(title: string): void;
  isDestroyed(): boolean;
  on(event: 'page-title-updated', listener: (event: { preventDefault(): void }) => void): unknown;
}

export function badgeTitle(count: number): string {
  return count > 0 ? `(${count}) ${APP_DISPLAY_NAME}` : APP_DISPLAY_NAME;
}

// The window title in place of a launcher badge. While it is in use the page's <title> does not replace it.
export class TitleFallback {
  private title: string | null = null;
  private window: TitledWindow | null = null;

  // Called for every new window, before its page loads.
  attach(window: TitledWindow): void {
    this.window = window;
    window.on('page-title-updated', (event) => {
      if (this.title !== null) event.preventDefault();
    });
    if (this.title !== null) window.setTitle(this.title);
  }

  // `shown` is what setBadgeCount returned: false means the launcher shows no badge.
  badge(count: number, shown: boolean): void {
    if (shown && this.title === null) return;
    this.title = shown ? null : badgeTitle(count);
    if (this.window !== null && !this.window.isDestroyed()) this.window.setTitle(this.title ?? APP_DISPLAY_NAME);
  }
}

export interface AttentionTray<Image, Menu> {
  setImage(image: Image): void;
  setTitle(title: string): void;
  setToolTip(text: string): void;
  setContextMenu(menu: Menu): void;
  destroy(): void;
}

export interface AttentionHost<Image, Menu> {
  platform: NodeJS.Platform;
  createImage(bitmap: { buffer: Buffer; size: number }): Image;
  createTray(image: Image): AttentionTray<Image, Menu>;
  buildMenu(items: TrayMenuItem[]): Menu;
  setDockBadge(text: string): void;
  setBadgeCount(count: number): boolean;
  titleFallback: TitleFallback;
}

export function createAttentionUi<Image extends { setTemplateImage(option: boolean): void }, Menu>(
  host: AttentionHost<Image, Menu>,
  actions: TrayActions,
): { apply: (model: TrayModel) => void; destroy: () => void } {
  const mac = host.platform === 'darwin';
  const icon = (variant: TrayVariant): Image => {
    const image = host.createImage(glyphBitmap(variant, host.platform));
    if (mac) image.setTemplateImage(true);
    return image;
  };
  const tray = host.createTray(icon('default'));
  return {
    apply(model) {
      tray.setImage(icon(model.variant));
      tray.setToolTip(model.tooltip);
      tray.setContextMenu(host.buildMenu(trayMenu(model, actions)));
      if (mac) {
        const badge = model.count > 0 ? String(model.count) : '';
        host.setDockBadge(badge);
        tray.setTitle(badge);
      } else {
        // No text beside the icon on Linux (Tray.setTitle is macOS only): the count is in the tooltip and the header.
        host.titleFallback.badge(model.count, host.setBadgeCount(model.count));
      }
    },
    destroy: () => tray.destroy(),
  };
}
