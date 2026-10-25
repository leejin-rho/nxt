import { getDB, markFired } from './store'
import { desktop, type NotifyResult } from './desktop'
import { displayTitle, liveSchedules, nextSchedule, overdueSchedules, targetOf, timeLabel, whenLabel } from './schedule'
import { reminderLabel } from './labels'
import { openSchedule } from './ui'

// 알림 엔진: 메인 창에서만 돈다. 창을 닫아도 숨김 처리라 백그라운드에서 계속 동작한다.
//  - 일정 시간을 바꾸면 key 에 start 가 들어가 있어 자동으로 재예약된다.
//  - 완료/취소/삭제된 일정은 대상에서 빠지므로 남은 알림이 취소된다.
//  - 앱이 꺼져 있는 동안 지난 알림은 재실행 시 가장 최근 것 하나만 보내고 나머지는 건너뛴다.

const TICK = 20_000

function trim(text: string, max: number) {
  return text.length > max ? text.slice(0, max - 1) + '…' : text
}

// 메뉴바 제목: `네이버 코딩테스트 · 내일 14:00`. 시각은 항상 들어간다.
// 기한이 지난 미완료 일정은 글자 대신 아이콘 모양(alert)으로 알린다.
// 다가오는 일정도 확인할 일정도 없으면 메뉴바에 띄우지 않는다(visible: false).
export function trayText(now = new Date()) {
  const db = getDB()
  const next = nextSchedule(db, now)
  const overdue = overdueSchedules(db, now).filter((s) => s.required).length
  const alert = overdue > 0
  const warn = alert ? `\n확인이 필요한 일정 ${overdue}건` : ''
  const mode = db.settings.trayMode
  if (!next) return { title: '', tooltip: '다가오는 일정이 없습니다' + warn, alert, visible: alert }
  const name = displayTitle(db, next)
  const title = `${trim(name, 30)} · ${whenLabel(next, now)}`
  const tooltip = `${name}\n${timeLabel(next)}${warn}`
  return { title: mode === 'icon' ? '' : title, tooltip, alert, visible: true }
}

// 데스크톱에서는 메인 프로세스가 OS 알림을 보낸다(실패 감지 + macOS 대체 경로).
// 브라우저에서는 웹 Notification API 를 쓴다.
export async function sendNotification(title: string, body: string, scheduleId?: string): Promise<NotifyResult> {
  if (desktop) return desktop.notify(title, body, scheduleId ? `schedule:${scheduleId}` : undefined)
  if (!('Notification' in window)) {
    // iOS 는 홈 화면에 추가한 앱에서만 알림 API 가 열린다
    return { ok: false, via: 'none', error: '이 브라우저에서는 알림을 쓸 수 없어요. iPhone은 공유 › 홈 화면에 추가로 설치한 앱에서만 가능해요' }
  }
  const perm = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission
  if (perm !== 'granted') return { ok: false, via: 'native', error: '브라우저 권한이 없습니다' }
  const options = { body, tag: scheduleId, data: { scheduleId } }
  // 설치형 웹앱(특히 iOS)은 서비스 워커를 거쳐야 알림이 뜬다
  const reg = await navigator.serviceWorker?.getRegistration()
  if (reg) {
    await reg.showNotification(title, options)
    return { ok: true, via: 'native' }
  }
  const n = new Notification(title, options)
  n.onclick = () => {
    window.focus()
    if (scheduleId) openSchedule(scheduleId)
  }
  return { ok: true, via: 'native' }
}

function checkReminders(now: Date) {
  const db = getDB()
  if (!db.settings.notifications) return
  const fired = new Set(db.firedReminders)
  const newly: string[] = []

  for (const s of liveSchedules(db)) {
    const target = targetOf(s)
    if (target <= now) continue
    // 가장 큰 offset(가장 이른 알림)부터 본다
    const due = [...s.reminders]
      .sort((a, b) => b - a)
      .filter((m) => +target - m * 60_000 <= +now)
      .map((m) => ({ m, key: `${s.id}:${s.start}:${s.end ?? ''}:${m}` }))
      .filter((r) => !fired.has(r.key))
    if (!due.length) continue
    // 여러 개가 밀려 있으면 가장 임박한 것 하나만 보낸다
    const latest = due[due.length - 1]
    const when = latest.m === 0 ? '지금' : reminderLabel(latest.m).replace(' 전', ' 후')
    sendNotification(displayTitle(db, s), `${when} · ${timeLabel(s)}`, s.id)
    newly.push(...due.map((r) => r.key))
  }
  markFired(newly)
}

// 웹/PWA: 서비스 워커를 등록하고 알림 클릭 → 일정 열기를 연결한다. 데스크톱 앱과 개발 서버에서는 쓰지 않는다.
export function registerPwa() {
  if (desktop || !import.meta.env.PROD || !('serviceWorker' in navigator)) return
  navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {})
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.type === 'open-schedule') openSchedule(e.data.id)
  })
}

export function startEngine() {
  registerPwa()
  if (!desktop && 'Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission()
  }
  const tick = () => {
    const now = new Date()
    checkReminders(now)
    const { title, tooltip, alert, visible } = trayText(now)
    desktop?.setTray(title, tooltip, alert, visible)
    document.title = title ? `${title} — nxt.` : 'nxt.'
  }
  tick()
  const timer = window.setInterval(tick, TICK)
  window.addEventListener('storage', tick)
  return { tick, stop: () => window.clearInterval(timer) }
}
