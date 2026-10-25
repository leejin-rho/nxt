// nxt. 데스크톱 셸
// - 메인 창: 닫아도 숨김 처리 → 백그라운드에서 알림 엔진이 계속 돈다.
// - 메뉴바(macOS) / 시스템 트레이(Windows): 가장 가까운 일정을 제목으로 표시, 클릭 시 팝오버.
// 화면은 배포된 웹앱(APP_URL)을 감싼다. 데이터는 그 origin 의 localStorage(userData 폴더)에만
// 저장되고, 서버로는 정적 파일만 받아 온다.
const { app, BrowserWindow, Notification, Tray, ipcMain, nativeImage, screen, shell } = require('electron')
const path = require('node:path')
const zlib = require('node:zlib')
const { execFile } = require('node:child_process')

const DEV_URL = 'http://localhost:5173'
const isDev = !!process.env.NXT_DEV
// NXT_URL 로 다른 배포 주소를 띄울 수 있다
const APP_URL = (isDev ? DEV_URL : process.env.NXT_URL || 'https://nxt-ro.vercel.app').replace(/\/$/, '')
const APP_ORIGIN = new URL(APP_URL).origin
const RETRY_MS = 5000
const isMac = process.platform === 'darwin'

let mainWindow = null
let popover = null
let tray = null
let quitting = false

if (!app.requestSingleInstanceLock()) app.quit()

// 오프라인 등으로 못 불러오면 안내 화면을 띄우고 주기적으로 다시 시도한다
const offlinePage =
  'data:text/html;charset=utf-8,' +
  encodeURIComponent(
    '<body style="margin:0;height:100vh;display:grid;place-items:center;font:13px -apple-system,sans-serif;color:#000;background:#fff">' +
      '<div style="text-align:center"><div style="font-size:28px;font-weight:700;letter-spacing:-0.04em">nxt.</div>' +
      '<p style="color:#777">서버에 연결할 수 없습니다. 다시 시도하는 중…</p></div></body>',
  )

function load(win, hash = '') {
  const wc = win.webContents
  if (!wc.nxtRetry) {
    wc.nxtRetry = true
    wc.on('did-fail-load', (_e, code, _desc, url, isMainFrame) => {
      // -3(ABORTED) 는 페이지 이동 중 이전 요청이 취소된 것이라 무시
      if (!isMainFrame || code === -3 || !url.startsWith(APP_ORIGIN)) return
      wc.loadURL(offlinePage)
      setTimeout(() => !win.isDestroyed() && wc.loadURL(APP_URL + '/' + hash), RETRY_MS)
    })
  }
  wc.loadURL(APP_URL + '/' + hash)
}

// 원격 페이지에 IPC 를 열어 두므로, 우리 앱 origin 에서 온 요청만 받는다
function trusted(e) {
  try {
    return new URL(e.senderFrame.url).origin === APP_ORIGIN
  } catch {
    return false
  }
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
  // 앱 밖 주소로의 이동은 창 안에서 열지 않고 브라우저로 넘긴다
  win.webContents.on('will-navigate', (e, url) => {
    if (url.startsWith(APP_ORIGIN + '/')) return
    e.preventDefault()
    if (/^https?:/.test(url)) shell.openExternal(url)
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
  if (!popover || !tray) return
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

// 외부 이미지 파일 없이 트레이 아이콘을 그린다. 32px @2x.
// 평소: 점 + 링 / 확인이 필요한 일정이 있을 때(alert): 꽉 찬 원
function trayIcon(alert = false) {
  const size = 32
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const d = Math.hypot(x - 15.5, y - 15.5)
      const a = alert ? (d <= 13 ? 255 : 0) : d <= 5 ? 255 : d > 10 && d <= 13 ? 255 : 0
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

const icons = {}
const iconFor = (alert) => (icons[alert] ??= trayIcon(alert))

function createTray() {
  tray = new Tray(iconFor(false))
  tray.on('click', togglePopover)
  tray.on('right-click', togglePopover)
}

// 다가오는 일정도, 확인할 일정도 없으면 메뉴바에서 아예 빠진다. macOS 트레이는 숨길 수 없어 없앤다.
// 트레이는 화면이 처음 상태를 알려 줄 때 만든다(시작 직후 잠깐 떴다 사라지지 않도록).
// visible 을 보내지 않는 예전 배포본은 항상 보인다.
let lastTray = ''
ipcMain.on('tray:set', (e, title, tooltip, alert, visible) => {
  if (!trusted(e)) return
  const key = `${title}|${tooltip}|${alert}|${visible}`
  if (lastTray === key) return
  lastTray = key
  if (visible === false) {
    popover?.hide()
    tray?.destroy()
    tray = null
    return
  }
  if (!tray) createTray()
  tray.setImage(iconFor(!!alert))
  // Windows 트레이는 텍스트를 표시할 수 없어 툴팁으로 대신한다
  if (isMac) tray.setTitle(title ? ' ' + title : '')
  tray.setToolTip(isMac || !title ? tooltip : `${title}\n${tooltip}`)
})

ipcMain.on('main:open', (e, target) => {
  if (!trusted(e)) return
  popover?.hide()
  showMain()
  mainWindow?.webContents.send('open', target)
})

ipcMain.on('popover:hide', (e) => trusted(e) && popover?.hide())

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

ipcMain.handle('notify', async (e, title, body, target) => {
  if (!trusted(e)) return { ok: false, via: 'none', error: '허용되지 않은 페이지' }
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

ipcMain.on('app:quit', (e) => {
  if (!trusted(e)) return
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
})
