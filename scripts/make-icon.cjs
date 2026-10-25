// 앱 아이콘(build/icon.png, 1024px) 생성: 흰 배경 + 검정 nxt.
// 실행: npx electron scripts/make-icon.cjs
const { app, BrowserWindow } = require('electron')
const fs = require('node:fs')
const path = require('node:path')

const SIZE = 1024
const html = `<!doctype html><html><body style="margin:0;background:transparent">
<div style="position:absolute;left:100px;top:100px;width:824px;height:824px;border-radius:186px;background:#fff;
  box-shadow:inset 0 0 0 4px #e6e6e6;display:flex;align-items:center;justify-content:center">
  <span style="font:800 300px -apple-system,'Helvetica Neue',Arial,sans-serif;letter-spacing:-0.05em;color:#000;margin-top:-30px">nxt.</span>
</div></body></html>`

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: SIZE, height: SIZE, show: false, frame: false, transparent: true, useContentSize: true })
  await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html))
  await new Promise((r) => setTimeout(r, 300))
  const img = (await win.webContents.capturePage()).resize({ width: SIZE, height: SIZE, quality: 'best' })
  const out = path.join(__dirname, '..', 'build', 'icon.png')
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, img.toPNG())
  console.log('wrote', out, img.getSize())
  app.exit(0)
})
