import { describe, expect, it, vi } from 'vitest';
import { createAttentionUi, TitleFallback, type AttentionHost, type TitledWindow } from '../../src/main/notify/attentionUi';
import { glyphBitmap, GLYPHS } from '../../src/main/notify/trayIcons';
import type { TrayMenuItem, TrayModel, TrayVariant } from '../../src/main/notify/trayModel';

type Image = { buffer: Buffer; template: boolean; setTemplateImage(option: boolean): void };

function fakeWindow() {
  let listener: (event: { preventDefault(): void }) => void = () => undefined;
  const window = {
    title: 'SE Harness',
    destroyed: false,
    setTitle: vi.fn((title: string) => {
      window.title = title;
    }),
    isDestroyed: () => window.destroyed,
    on: (_event: 'page-title-updated', l: (event: { preventDefault(): void }) => void) => (listener = l),
    // The page loads and announces its own <title>.
    pageTitle(title: string): void {
      let prevented = false;
      listener({ preventDefault: () => (prevented = true) });
      if (!prevented) window.title = title;
    },
  };
  return window satisfies TitledWindow;
}

function fakeHost(platform: NodeJS.Platform, badgeShown = false) {
  const tray = {
    setImage: vi.fn<(image: Image) => void>(),
    setTitle: vi.fn<(title: string) => void>(),
    setToolTip: vi.fn<(text: string) => void>(),
    setContextMenu: vi.fn<(menu: TrayMenuItem[]) => void>(),
    destroy: vi.fn(),
  };
  const titleFallback = new TitleFallback();
  const window = fakeWindow();
  titleFallback.attach(window);
  const host = {
    platform,
    createImage: ({ buffer }: { buffer: Buffer }): Image => {
      const image: Image = { buffer, template: false, setTemplateImage: (option) => (image.template = option) };
      return image;
    },
    createTray: vi.fn((_image: Image) => tray),
    buildMenu: (items: TrayMenuItem[]) => items,
    setDockBadge: vi.fn<(text: string) => void>(),
    setBadgeCount: vi.fn((_count: number) => badgeShown),
    titleFallback,
  } satisfies AttentionHost<Image, TrayMenuItem[]>;
  return { host, tray, window };
}

const actions = { openSession: vi.fn(), showWindow: vi.fn(), quit: vi.fn() };
const model = (count: number): TrayModel => ({
  count,
  variant: count > 0 ? 'needsInput' : 'default',
  tooltip: `SE Harness: ${count}`,
  header: `${count} header`,
  items: [],
});

const opaque = (buffer: Buffer): number[][] => {
  const pixels: number[][] = [];
  for (let at = 0; at < buffer.length; at += 4) if (buffer[at + 3] !== 0) pixels.push([...buffer.subarray(at, at + 4)]);
  return pixels;
};

describe('tray and badge per platform (012, 065)', () => {
  it.each(Object.keys(GLYPHS) as TrayVariant[])('draws %s white on linux, black on darwin, with the same shape', (variant) => {
    const linux = glyphBitmap(variant, 'linux').buffer;
    const mac = glyphBitmap(variant, 'darwin').buffer;
    expect(opaque(linux).length).toBeGreaterThan(0);
    expect(opaque(linux).every((p) => p.join() === '255,255,255,255')).toBe(true);
    expect(opaque(mac).every((p) => p.join() === '0,0,0,255')).toBe(true);
    expect(opaque(linux)).toHaveLength(opaque(mac).length);
  });

  it.each([
    ['linux', false],
    ['darwin', true],
  ] as const)('creates a tray on %s, template image %s, with tooltip and menu', (platform, template) => {
    const { host, tray } = fakeHost(platform);
    const ui = createAttentionUi(host, actions);
    expect(host.createTray).toHaveBeenCalledTimes(1);
    expect(host.createTray.mock.calls[0][0].template).toBe(template);
    ui.apply(model(3));
    expect(tray.setImage.mock.calls[0][0].template).toBe(template);
    expect(tray.setToolTip).toHaveBeenLastCalledWith('SE Harness: 3');
    expect(tray.setContextMenu.mock.calls[0][0].map((i) => ('label' in i ? i.label : '-'))).toEqual(['3 header', '-', 'Show window', 'Quit']);
    ui.destroy();
    expect(tray.destroy).toHaveBeenCalled();
  });

  it('sets the Dock badge and the tray title on darwin and leaves the window title alone', () => {
    const { host, tray, window } = fakeHost('darwin');
    const ui = createAttentionUi(host, actions);
    ui.apply(model(3));
    ui.apply(model(0));
    expect(host.setDockBadge.mock.calls).toEqual([['3'], ['']]);
    expect(tray.setTitle.mock.calls).toEqual([['3'], ['']]);
    expect(host.setBadgeCount).not.toHaveBeenCalled();
    expect(window.setTitle).not.toHaveBeenCalled();
  });

  it('puts the count in the window title on linux when the launcher shows no badge', () => {
    const { host, tray, window } = fakeHost('linux');
    const ui = createAttentionUi(host, actions);
    ui.apply(model(3));
    expect(host.setBadgeCount).toHaveBeenLastCalledWith(3);
    expect(window.title).toBe('(3) SE Harness');
    window.pageTitle('SE Harness');
    expect(window.title).toBe('(3) SE Harness');
    ui.apply(model(0));
    expect(host.setBadgeCount).toHaveBeenLastCalledWith(0);
    expect(window.title).toBe('SE Harness');
    expect(tray.setTitle).not.toHaveBeenCalled();
    expect(host.setDockBadge).not.toHaveBeenCalled();
  });

  it('leaves the title alone on linux when the badge is shown', () => {
    const { host, window } = fakeHost('linux', true);
    createAttentionUi(host, actions).apply(model(3));
    expect(host.setBadgeCount).toHaveBeenCalledWith(3);
    expect(window.setTitle).not.toHaveBeenCalled();
    window.pageTitle('Other');
    expect(window.title).toBe('Other');
  });

  it('restores the title and turns the fallback off once the badge works again', () => {
    const { host, window } = fakeHost('linux');
    const ui = createAttentionUi(host, actions);
    ui.apply(model(2));
    host.setBadgeCount.mockReturnValue(true);
    ui.apply(model(1));
    expect(window.title).toBe('SE Harness');
    window.pageTitle('Other');
    expect(window.title).toBe('Other');
  });

  it('gives a window opened later the current title and skips a destroyed one', () => {
    const { host, window } = fakeHost('linux');
    const ui = createAttentionUi(host, actions);
    window.destroyed = true;
    ui.apply(model(4));
    expect(window.setTitle).not.toHaveBeenCalled();
    const next = fakeWindow();
    host.titleFallback.attach(next);
    expect(next.title).toBe('(4) SE Harness');
  });
});
