const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('desktop', {
  platform: process.platform,
  portable: !!process.env.PORTABLE_EXECUTABLE_FILE,
  openExternal: (url) => ipcRenderer.send('open-external', url),
  toggleFullscreen: () => ipcRenderer.send('toggle-fullscreen'),
  quit: () => ipcRenderer.send('quit'),
});
