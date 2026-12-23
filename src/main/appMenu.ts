import { BrowserWindow, Menu, type MenuItemConstructorOptions } from 'electron';
import { IPC } from '../shared/api';
import { electronAccelerator, menuCommandFor, menuItemEnabled, type MenuStateDto, type ShortcutAction } from '../shared/shortcuts';

// The app menu (018). macOS: the menu lists the shortcuts; a click sends the same command the shortcut sends. No Reload
// and no page zoom (zoom is the canvas's). Items that do nothing now are disabled (the window reports its state).
// Linux: no menu bar at all, so its Ctrl chords reach the terminal.
const ALL_ENABLED: MenuStateDto = { sessionOpen: false, canvas: true, hasWorkspace: false };
let menuState: MenuStateDto = ALL_ENABLED;
let sendCommand: ((command: string) => void) | null = null;

export function appMenuTemplate(send: (command: string) => void, state: MenuStateDto = ALL_ENABLED): MenuItemConstructorOptions[] {
  const item = (label: string, action: ShortcutAction): MenuItemConstructorOptions => ({
    label,
    accelerator: electronAccelerator(action, 'mac'),
    enabled: menuItemEnabled(action, state),
    click: () => send(menuCommandFor(action)),
  });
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
        item('Archive Session', 'archiveSession'),
        { type: 'separator' },
        item('Next Session', 'nextSession'),
        item('Previous Session', 'previousSession'),
        item('Next Needing Input', 'nextNeedsInput'),
        { type: 'separator' },
        item('Search History', 'search'),
        item('Focus Session Bar', 'focusBar'),
        item('Switch Between Session and Terminal', 'toggleShell'),
        item('Browse Files', 'files'),
        item('Browse Changes', 'changes'),
        item('Browse Worktrees', 'worktrees'),
        item('Browse Artifacts', 'artifacts'),
        item('Browse Tasks', 'tasks'),
        item('Switch Focus Between Session and Side Pane', 'switchFocus'),
        item('Toggle Side Pane Mode', 'toggleSidePaneMode'),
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
  sendCommand = (command: string): void => {
    const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
    win?.webContents.send(IPC.appMenuCommand, command);
  };
  rebuild();
}

// The window reports what is applicable now; the menu is rebuilt with those items enabled.
export function setMenuState(state: MenuStateDto): void {
  menuState = state;
  rebuild();
}

function rebuild(): void {
  if (sendCommand === null) return;
  Menu.setApplicationMenu(Menu.buildFromTemplate(appMenuTemplate(sendCommand, menuState)));
}
