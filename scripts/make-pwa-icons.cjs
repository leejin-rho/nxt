// PWA 아이콘 생성(public/): 흰 배경 전체를 채운 정사각형 + 검정 nxt.
// 홈 화면 아이콘은 OS가 모서리를 깎으므로 투명/둥근 모서리를 쓰지 않는다.
// 실행: npx electron scripts/make-pwa-icons.cjs
const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const SIZE = 512
const html = `<!doctype html><html><body style="margin:0;background:#fff">
<div style="width:${SIZE}px;height:${SIZE}px;display:flex;align-items:center;justify-content:center">
  <span style="font:800 150px -apple-system,'Helvetica Neue',Arial,sans-serif;letter-spacing:-0.05em;color:#000;margin-top:-14px">nxt.</span>
</div></body></html>`
const OUT = [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 180]]

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: SIZE, height: SIZE, show: false, frame: false, useContentSize: true })
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
  await new Promise((r) => setTimeout(r, 300))
  const img = await win.webContents.capturePage()
  const dir = path.join(__dirname, '..', 'public')
  fs.mkdirSync(dir, { recursive: true })
  for (const [name, px] of OUT) {
    fs.writeFileSync(path.join(dir, name), img.resize({ width: px, height: px, quality: 'best' }).toPNG())
    console.log('wrote', name, px)
  }
  app.exit(0)
})
