const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('studio', {
  ...Object.fromEntries(
    [
      'read',
      'write',
      'save',
      'convert',
      'lock',
      'dirty',
      'settings',
      'configure',
      'checkUpdate',
      'installUpdate',
      'cancelUpdate',
    ].map((k) => [k, (...args) => ipcRenderer.invoke(k, ...args)]),
  ),
  onUpdate(fn) {
    const listener = (_, state) => fn(state)
    ipcRenderer.on('update-status', listener)
    return () => ipcRenderer.removeListener('update-status', listener)
  },
})
