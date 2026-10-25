import { useState } from 'react'
import { BellOff, BellRing } from 'lucide-react'
import { format, isSameDay } from 'date-fns'
import { ko } from 'date-fns/locale'
import { updateSchedule, updateSettings, useDB } from '../lib/store'
import { go, openSchedule } from '../lib/ui'
import { useNow } from '../lib/useNow'
import { displayTitle, liveSchedules, overdueSchedules, relativeLabel, targetOf, timeLabel } from '../lib/schedule'
import { reminderLabel } from '../lib/labels'
import { Check, Mark, Toggle } from '../components/ui'
import { sendNotification } from '../lib/engine'
import { desktop, type NotifyResult } from '../lib/desktop'

const isMac = navigator.userAgent.includes('Mac')

// 테스트 결과를 사용자에게 설명하는 문구
function describe(r: NotifyResult) {
  if (!r.ok) return `알림을 보내지 못했어요: ${r.error ?? '알 수 없는 오류'}`
  if (r.via === 'script')
    return '서명되지 않은 앱이라 macOS가 앱 알림을 막아서 \'스크립트 편집기\' 알림으로 대신 보냈어요. 안 보이면 시스템 설정 › 알림 › 스크립트 편집기를 허용하세요.'
  return isMac ? '알림을 보냈어요. 안 보이면 시스템 설정 › 알림에서 허용 여부와 집중 모드를 확인하세요.' : '알림을 보냈어요.'
}

export function Alerts() {
  const db = useDB()
  const now = useNow()
  const [result, setResult] = useState<NotifyResult | null>(null)
  const overdue = overdueSchedules(db, now)
  const fired = new Set(db.firedReminders)

  // 앞으로 울릴 알림 목록
  const queue = liveSchedules(db)
    .flatMap((s) =>
      s.reminders.map((m) => ({ s, m, at: new Date(+targetOf(s) - m * 60_000), key: `${s.id}:${s.start}:${s.end ?? ''}:${m}` })),
    )
    .filter((r) => r.at > now && !fired.has(r.key))
    .sort((a, b) => +a.at - +b.at)
    .slice(0, 30)

  function test() {
    sendNotification('nxt.', '알림이 이렇게 표시돼요.').then(setResult)
  }

  return (
    <div className="page">
      <h1 className="page-title">알림 센터</h1>
      <p className="page-sub">알림을 보냈다고 끝이 아니에요. 완료 표시를 해야 남은 알림이 꺼집니다.</p>

      <div className="hero" style={{ cursor: 'default' }}>
        {db.settings.notifications && result?.ok !== false ? <BellRing size={20} /> : <BellOff size={20} />}
        <div className="grow">
          <div style={{ fontWeight: 600 }}>OS 알림 {db.settings.notifications ? '켜짐' : '꺼짐'}</div>
          <div className="muted" style={{ fontSize: 13 }}>
            {result ? describe(result) : !desktop ? '웹/모바일에서는 앱을 열어 둔 동안에만 알림이 와요. 테스트 알림으로 권한을 허용하세요.' : '앱 창을 닫아도 메뉴바에 상주하며 알림을 보냅니다. 테스트 알림으로 확인해 보세요.'}
          </div>
        </div>
        <button className="btn outline" onClick={test}>
          테스트 알림
        </button>
        <Toggle on={db.settings.notifications} onChange={(notifications) => updateSettings({ notifications })} />
      </div>

      <div className="section">
        <div className="section-head">
          <span className="h2 grow">미완료 · 확인 필요</span>
          <span className="faint">{overdue.length}</span>
        </div>
        {overdue.length === 0 && <div className="empty">놓친 일정이 없어요.</div>}
        {overdue.map((s) => (
          <div key={s.id} className="list-item" onClick={() => openSchedule(s.id)}>
            <Check on={false} onChange={() => updateSchedule(s.id, { status: 'done' })} title="완료 표시" />
            <Mark type={s.type} />
            <div className="grow">
              <div style={{ fontWeight: 500 }}>{displayTitle(db, s)}</div>
              <div className="muted tabular" style={{ fontSize: 12 }}>
                {timeLabel(s)}
              </div>
            </div>
            <button className="btn sm" onClick={(e) => (e.stopPropagation(), updateSchedule(s.id, { status: 'canceled' }))}>
              취소 처리
            </button>
          </div>
        ))}
      </div>

      <div className="section">
        <div className="section-head">
          <span className="h2 grow">예약된 알림</span>
          <button className="btn sm" onClick={() => go('settings')}>
            기본값 설정
          </button>
        </div>
        {queue.length === 0 && <div className="empty">예약된 알림이 없어요.</div>}
        {queue.map((r) => (
          <div key={r.key} className="list-item" onClick={() => openSchedule(r.s.id)}>
            <span className="time tabular" style={{ width: 120 }}>
              {isSameDay(r.at, now) ? `오늘 ${format(r.at, 'HH:mm')}` : format(r.at, 'M/d (EEE) HH:mm', { locale: ko })}
            </span>
            <div className="grow">
              <div className="ellipsis" style={{ fontWeight: 500 }}>
                {displayTitle(db, r.s)}
              </div>
              <div className="muted" style={{ fontSize: 12 }}>
                {r.m === 0 ? '정각 알림' : reminderLabel(r.m)} · 일정 {relativeLabel(r.s, now)}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
