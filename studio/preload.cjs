const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld(
  'studio',
  Object.fromEntries(
    ['read', 'write', 'save', 'convert', 'lock', 'dirty'].map((k) => [
      k,
      (...args) => ipcRenderer.invoke(k, ...args),
    ]),
  ),
)
