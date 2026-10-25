// nxt. 데스크톱 셸
// - 메인 창: 닫아도 숨김 처리 → 백그라운드에서 알림 엔진이 계속 돈다.
// - 메뉴바(macOS) / 시스템 트레이(Windows): 가장 가까운 일정을 제목으로 표시, 클릭 시 팝오버.
// 데이터는 렌더러의 localStorage(userData 폴더)에만 저장되고 서버 통신은 없다.
const { app, BrowserWindow, Notification, Tray, ipcMain, nativeImage, screen, shell } = require('electron')
const path = require('node:path')
const zlib = require('node:zlib')
const { execFile } = require('node:child_process')

const DEV_URL = 'http://localhost:5173'
const isDev = !!process.env.NXT_DEV
const isMac = process.platform === 'darwin'

let mainWindow = null
let popover = null
let tray = null
let quitting = false

if (!app.requestSingleInstanceLock()) app.quit()

function load(win, hash = '') {
  if (isDev) win.loadURL(DEV_URL + '/' + hash)
  else win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), { hash: hash.replace('#', '') })
}

function webPreferences() {
  return {
    preload: path.join(__dirname, 'preload.cjs'),
    contextIsolation: true,
    nodeIntegration: false,
    // 창이 숨겨져 있어도 타이머가 느려지지 않아야 알림이 제때 울린다
    backgroundThrottling: false,
  }
}

function externalLinks(win) {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 960,
    minHeight: 600,
    show: false,
    backgroundColor: '#ffffff',
    title: 'nxt.',
    titleBarStyle: isMac ? 'hiddenInset' : 'default',
    trafficLightPosition: { x: 16, y: 14 },
    autoHideMenuBar: true,
    webPreferences: webPreferences(),
  })
  externalLinks(mainWindow)
  load(mainWindow)
  mainWindow.once('ready-to-show', () => {
    if (!process.argv.includes('--hidden')) mainWindow.show()
  })
  mainWindow.on('close', (e) => {
    if (quitting) return
    e.preventDefault()
    mainWindow.hide()
    if (isMac) app.dock?.hide()
  })
}

function showMain() {
  if (!mainWindow) return
  if (isMac) app.dock?.show()
  mainWindow.show()
  mainWindow.focus()
}

function createPopover() {
  popover = new BrowserWindow({
    width: 360,
    height: 540,
    show: false,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    backgroundColor: '#ffffff',
    roundedCorners: true,
    webPreferences: webPreferences(),
  })
  externalLinks(popover)
  load(popover, '#menubar')
  popover.on('blur', () => popover.hide())
}

function togglePopover() {
  if (!popover) return
  if (popover.isVisible()) return popover.hide()
  const b = tray.getBounds()
  const { width, height } = popover.getBounds()
  const area = screen.getDisplayNearestPoint({ x: b.x, y: b.y }).workArea
  let x = Math.round(b.x + b.width / 2 - width / 2)
  // macOS 메뉴바는 위, Windows 작업 표시줄은 보통 아래에 있다
  let y = b.y < area.y + area.height / 2 ? Math.round(b.y + b.height + 4) : Math.round(b.y - height - 4)
  x = Math.min(Math.max(x, area.x + 4), area.x + area.width - width - 4)
  y = Math.min(Math.max(y, area.y + 4), area.y + area.height - height - 4)
  popover.setPosition(x, y, false)
  popover.show()
  popover.focus()
}

// 외부 이미지 파일 없이 트레이 아이콘(검은 점 + 링)을 그린다. 32px @2x.
function trayIcon() {
  const size = 32
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - 15.5, y - 15.5)
      const a = d <= 5 ? 255 : d > 10 && d <= 13 ? 255 : 0
      const o = y * (size * 4 + 1) + 1 + x * 4
      raw[o] = raw[o + 1] = raw[o + 2] = 0
      raw[o + 3] = a
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    return c >>> 0
  })
  const crc = (buf) => {
    let c = 0xffffffff
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
    return (c ^ 0xffffffff) >>> 0
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const td = Buffer.concat([Buffer.from(type), data])
    const c = Buffer.alloc(4)
    c.writeUInt32BE(crc(td))
    return Buffer.concat([len, td, c])
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const png = Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
  const img = nativeImage.createFromBuffer(png, { scaleFactor: 2 })
  if (isMac) img.setTemplateImage(true)
  return img
}

function createTray() {
  tray = new Tray(trayIcon())
  tray.setToolTip('nxt.')
  if (isMac) tray.setTitle(' nxt.')
  tray.on('click', togglePopover)
  tray.on('right-click', togglePopover)
}

let lastTray = ''
ipcMain.on('tray:set', (_e, title, tooltip) => {
  if (!tray || lastTray === title + tooltip) return
  lastTray = title + tooltip
  // Windows 트레이는 텍스트를 표시할 수 없어 툴팁으로 대신한다
  if (isMac) tray.setTitle(' ' + title)
  tray.setToolTip(isMac ? tooltip : `${title}\n${tooltip}`)
})

ipcMain.on('main:open', (_e, target) => {
  popover?.hide()
  showMain()
  mainWindow?.webContents.send('open', target)
})

ipcMain.on('popover:hide', () => popover?.hide())

// ── OS 알림 ────────────────────────────────────────────────
// macOS 알림 API 는 코드 서명된 앱에서만 동작한다. 서명 없는 개발 빌드/설치본은
// 'failed'(UNErrorDomain 1) 가 나므로, 그때부터는 osascript 알림으로 대신 보낸다.
// (osascript 알림은 '스크립트 편집기' 이름으로 뜨고, 눌러도 앱으로 이동하지 않는다)
let notifyVia = 'native'

function scriptNotify(title, body) {
  return new Promise((resolve) => {
    // 제목/본문은 argv 로 넘겨 AppleScript 문자열 이스케이프 문제를 피한다
    execFile(
      'osascript',
      ['-e', 'on run argv', '-e', 'display notification (item 2 of argv) with title (item 1 of argv) sound name "default"', '-e', 'end run', title, body],
      (err) => resolve(err ? { ok: false, via: 'script', error: err.message } : { ok: true, via: 'script' }),
    )
  })
}

function nativeNotify(title, body, target) {
  return new Promise((resolve) => {
    const n = new Notification({ title, body })
    let done = false
    const finish = (r) => {
      if (done) return
      done = true
      resolve(r)
    }
    n.on('show', () => finish({ ok: true, via: 'native' }))
    n.on('failed', (_e, error) => finish({ ok: false, via: 'native', error }))
    n.on('click', () => {
      showMain()
      if (target) mainWindow?.webContents.send('open', target)
    })
    n.show()
    // show/failed 이벤트가 오지 않는 플랫폼도 있어 잠시 뒤 성공으로 본다
    setTimeout(() => finish({ ok: true, via: 'native' }), 1500)
  })
}

ipcMain.handle('notify', async (_e, title, body, target) => {
  if (notifyVia === 'native' && Notification.isSupported()) {
    const r = await nativeNotify(title, body, target)
    if (r.ok || !isMac) return r
    notifyVia = 'script'
    const fallback = await scriptNotify(title, body)
    return { ...fallback, nativeError: r.error }
  }
  if (isMac) return scriptNotify(title, body)
  return { ok: false, via: 'none', error: 'OS 알림을 지원하지 않습니다' }
})

ipcMain.on('app:quit', () => {
  quitting = true
  app.quit()
})

app.on('second-instance', showMain)
app.on('activate', showMain)
app.on('before-quit', () => {
  quitting = true
})
app.on('window-all-closed', (e) => e.preventDefault())

app.whenReady().then(() => {
  if (process.platform === 'win32') app.setAppUserModelId('app.nxt.desktop')
  // 설치본은 로그인 시 자동 실행(창은 숨긴 채 메뉴바에만 상주)
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: true, args: ['--hidden'] })
  createMainWindow()
  createPopover()
  createTray()
})
