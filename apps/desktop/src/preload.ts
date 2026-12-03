import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('iw', {
  platform: process.platform,
  versions: {
    electron: process.versions.electron ?? '',
    chrome: process.versions.chrome ?? '',
    node: process.versions.node ?? '',
  },
  openExternal: (url: string) => ipcRenderer.invoke('iw:open-external', url),
  checkUpdates: () => ipcRenderer.invoke('iw:check-updates'),
  installUpdate: () => ipcRenderer.invoke('iw:install-update'),
})
