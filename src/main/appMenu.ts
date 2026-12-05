import { BrowserWindow, Menu, type MenuItemConstructorOptions } from 'electron';
import { IPC } from '../shared/api';
import { electronAccelerator, menuCommandFor, type ShortcutAction } from '../shared/shortcuts';

// The app menu (018). macOS: the menu lists the shortcuts; a click sends the same command the shortcut sends. No Reload
// and no page zoom (zoom is the canvas's). Linux: no menu bar at all, so its Ctrl chords reach the terminal.
export function appMenuTemplate(send: (command: string) => void): MenuItemConstructorOptions[] {
  const item = (label: string, action: ShortcutAction, index?: number): MenuItemConstructorOptions => ({
    label,
    accelerator: electronAccelerator(action, 'mac', index),
    click: () => send(menuCommandFor(action, index)),
  });
  const jump = Array.from({ length: 9 }, (_, i) => item(`Session ${i + 1}`, 'jumpSession', i + 1));
  return [
    {
      label: 'SE Harness',
      submenu: [
        { role: 'about' },
        { type: 'separator' },
        item('Settings...', 'settings'),
        { type: 'separator' },
        { role: 'hide' },
        { role: 'hideOthers' },
        { role: 'unhide' },
        { type: 'separator' },
        { role: 'quit' },
      ],
    },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        item('Command Palette', 'palette'),
        { type: 'separator' },
        item('Zoom In', 'zoomIn'),
        item('Zoom Out', 'zoomOut'),
        item('Actual Size', 'zoomReset'),
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    {
      label: 'Session',
      submenu: [
        item('New Session', 'newSession'),
        item('Back to Canvas', 'backToCanvas'),
        { type: 'separator' },
        item('Next Session', 'nextSession'),
        item('Previous Session', 'previousSession'),
        item('Next Needing Input', 'nextNeedsInput'),
        { type: 'separator' },
        item('Search History', 'search'),
        item('Focus Session Bar', 'focusBar'),
        { label: 'Jump to Session', submenu: jump },
      ],
    },
    {
      label: 'Window',
      submenu: [
        { role: 'minimize' },
        { role: 'zoom' },
        { type: 'separator' },
        // No shortcut: Cmd+W is Back to canvas.
        { label: 'Close Window', click: (_item, win) => (win ?? BrowserWindow.getFocusedWindow())?.close() },
      ],
    },
    { label: 'Help', submenu: [item('Keyboard Shortcuts', 'shortcutList')] },
  ];
}

export function installAppMenu(isMac: boolean): void {
  if (!isMac) {
    Menu.setApplicationMenu(null);
    return;
  }
  const send = (command: string): void => {
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
    win?.webContents.send(IPC.appMenuCommand, command);
  };
  Menu.setApplicationMenu(Menu.buildFromTemplate(appMenuTemplate(send)));
}
