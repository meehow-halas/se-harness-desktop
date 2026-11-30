const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('poc', {
  write: (d) => ipcRenderer.send('pty-write', d),
  resize: (c, r) => ipcRenderer.send('pty-resize', c, r),
  onData: (cb) => ipcRenderer.on('pty-data', (_e, d) => cb(d)),
  report: (k, v) => ipcRenderer.send('report', k, v),
  done: () => ipcRenderer.send('done'),
});
