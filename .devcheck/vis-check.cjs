const electron = require('electron')
const { app, ipcMain } = electron
app.setPath('userData', '/tmp/nxt-vis-check')
process.argv.push('--hidden')
// 검증 중 실제 알림이 뜨지 않도록 notify 핸들러를 무력화
const handle = ipcMain.handle.bind(ipcMain)
ipcMain.handle = (ch, fn) => handle(ch, ch === 'notify' ? async () => ({ ok: true, via: 'none' }) : fn)
const P = electron.Tray.prototype, oT = P.setTitle
P.setTitle = function (t) { console.log('setTitle', JSON.stringify(t)); return oT.call(this, t) }
app.whenReady().then(() => setTimeout(() => { app.emit('before-quit'); app.exit(0) }, 9000))
require('../electron/main.cjs')
