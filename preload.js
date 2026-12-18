const { contextBridge, ipcRenderer } = require('electron');

// Espone al renderer solo le API strettamente necessarie tramite contextBridge
contextBridge.exposeInMainWorld('pomodoroAPI', {
  loadData: () => ipcRenderer.invoke('store:load'),
  saveData: (data) => ipcRenderer.invoke('store:save', data),
  setWindowTitle: (title) => ipcRenderer.send('window:set-title', title),
  setCompactMode: (enabled) => ipcRenderer.send('window:set-compact', enabled),
  sendNotification: (payload) => ipcRenderer.send('notify:send', payload),
  updateTrayState: (state) => ipcRenderer.send('tray:update-state', state),
  onTrayAction: (callback) => {
    ipcRenderer.on('tray:action', (_event, action) => callback(action));
  },
  onTraySwitchMode: (callback) => {
    ipcRenderer.on('tray:switch-mode', (_event, mode) => callback(mode));
  }
});