import { useEffect, useState } from 'react'
import { AlertTriangle, BriefcaseBusiness, Clock, ExternalLink, Power } from 'lucide-react'
import { addDays, differenceInCalendarDays, format, startOfDay } from 'date-fns'
import { ko } from 'date-fns/locale'
import type { Schedule } from '../types'
import { updateSchedule, useDB } from '../lib/store'
import { desktop } from '../lib/desktop'
import { useNow } from '../lib/useNow'
import { clockLabel, ctxOf, displayTitle, nextSchedule, overdueSchedules, relativeLabel, schedulesOn, timeLabel } from '../lib/schedule'
import { Check, Seg } from '../components/ui'

type Range = 'today' | 'tomorrow' | 'week'

// 메뉴바 아이콘을 누르면 뜨는 작은 창. 메인 창과 같은 localStorage 를 구독한다.
export function MenubarPopover() {
  const db = useDB()
  const now = useNow(15_000)
  const [range, setRange] = useState<Range>('today')
  const [showDone, setShowDone] = useState(false)
  const next = nextSchedule(db, now)
  const overdue = overdueSchedules(db, now)
  const today = startOfDay(now)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && desktop?.hidePopover()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const open = (target: string) => {
    if (desktop) desktop.openMain(target)
    else window.open('./', '_blank')
  }

  const offsets = range === 'today' ? [0] : range === 'tomorrow' ? [1] : [0, 1, 2, 3, 4, 5, 6]
  const groups = offsets.map((o) => {
    const day = addDays(today, o)
    return {
      day,
      list: schedulesOn(db, day).filter((s) => s.status !== 'canceled' && (showDone || s.status !== 'done')),
    }
  })

  return (
    <div className="pop">
      <div className="pop-head">
        <BriefcaseBusiness size={16} />
        <span style={{ fontWeight: 600 }} className="grow">
          다가오는 채용 일정
        </span>
        <button className="icon-btn" title="nxt 열기" onClick={() => open('page:dashboard')}>
          <ExternalLink size={14} />
        </button>
      </div>

      {next ? (
        <div className="pop-next" onClick={() => open(`schedule:${next.id}`)}>
          <div className="row">
            <span className="muted grow" style={{ fontSize: 12 }}>
              다음 일정
            </span>
            <span className="badge overdue tabular">{relativeLabel(next, now)}</span>
          </div>
          <div style={{ fontWeight: 700, fontSize: 15 }}>{displayTitle(db, next)}</div>
          <div className="row muted tabular" style={{ fontSize: 12.5, gap: 6 }}>
            <Clock size={12} /> {timeLabel(next)}
            {ctxOf(db, next).stage && ` · ${ctxOf(db, next).stage!.name}`}
          </div>
        </div>
      ) : (
        <div className="pop-next" style={{ cursor: 'default' }}>
          <span className="muted">예정된 일정이 없어요.</span>
        </div>
      )}

      {overdue.length > 0 && (
        <div className="pop-warn" onClick={() => open('page:alerts')}>
          <AlertTriangle size={14} />
          <span className="grow">
            완료 확인이 필요한 일정 <b>{overdue.length}건</b>
          </span>
          <span className="faint ellipsis" style={{ maxWidth: 140 }}>
            {displayTitle(db, overdue[0])}
          </span>
        </div>
      )}

      <div style={{ padding: '10px 12px 2px' }}>
        <Seg
          block
          value={range}
          onChange={setRange}
          options={[
            { value: 'today', label: '오늘' },
            { value: 'tomorrow', label: '내일' },
            { value: 'week', label: '7일' },
          ]}
        />
      </div>

      <div className="pop-body">
        {groups.every((g) => g.list.length === 0) && <div className="empty">일정 없음</div>}
        {groups.map(({ day, list }) =>
          list.length === 0 ? null : (
            <div key={day.toISOString()}>
              {range === 'week' && (
                <div className="pop-day">
                  {differenceInCalendarDays(day, today) === 0 ? '오늘' : differenceInCalendarDays(day, today) === 1 ? '내일' : format(day, 'M/d (EEE)', { locale: ko })}
                </div>
              )}
              {list.map((s) => (
                <PopItem key={s.id} s={s} day={day} company={ctxOf(db, s).app?.company ?? '개인 일정'} onOpen={() => open(`schedule:${s.id}`)} />
              ))}
            </div>
          ),
        )}
      </div>

      <div className="pop-foot">
        <label className="row grow" style={{ gap: 6, cursor: 'pointer' }}>
          <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} />
          완료한 일정도 표시
        </label>
        {desktop && (
          <button className="icon-btn" title="nxt 종료" onClick={() => desktop?.quit()}>
            <Power size={14} />
          </button>
        )}
      </div>
    </div>
  )
}

function PopItem({ s, day, company, onOpen }: { s: Schedule; day: Date; company: string; onOpen: () => void }) {
  return (
    <div className={`pop-item${s.status === 'done' ? ' is-done' : ''}`} onClick={onOpen}>
      <span className="time tabular">{clockLabel(s, day)}</span>
      <span className={`bar ${s.type}`} />
      <div className="grow" style={{ minWidth: 0 }}>
        <div className="ttl ellipsis" style={{ fontWeight: 500, fontSize: 13.5 }}>
          {s.title}
        </div>
        <div className="muted ellipsis" style={{ fontSize: 12 }}>
          {company}
        </div>
      </div>
      <Check on={s.status === 'done'} onChange={(v) => updateSchedule(s.id, { status: v ? 'done' : 'planned' })} title="완료 표시" />
    </div>
  )
}
