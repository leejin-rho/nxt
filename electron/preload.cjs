// 렌더러에 노출하는 최소한의 브리지 (src/lib/desktop.ts 의 NxtBridge 와 짝)
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('nxt', {
  setTray: (title, tooltip, alert, visible) => ipcRenderer.send('tray:set', title, tooltip, alert, visible),
  openMain: (target) => ipcRenderer.send('main:open', target),
  hidePopover: () => ipcRenderer.send('popover:hide'),
  onOpen: (cb) => {
    ipcRenderer.removeAllListeners('open')
    ipcRenderer.on('open', (_e, target) => cb(target))
  },
  notify: (title, body, target) => ipcRenderer.invoke('notify', title, body, target),
  quit: () => ipcRenderer.send('app:quit'),
})
