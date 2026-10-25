import { useEffect, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays, differenceInMinutes, format, isToday, startOfDay } from 'date-fns'
import type { Schedule } from '../types'
import { useDB } from '../lib/store'
import { openDrawer, openSchedule } from '../lib/ui'
import { useNow } from '../lib/useNow'
import { endOf, effectiveStatus, startOf } from '../lib/schedule'
import { CATEGORY_LABEL } from '../lib/labels'
import { ResultBadge } from '../components/ui'

const DAY_W = 34
const SPAN = 56 // 보여줄 일수 (8주)

interface Lane {
  key: string
  label: React.ReactNode
  group?: boolean
  onClick?: () => void
  items: Schedule[]
}

export function TimelineView() {
  const db = useDB()
  const now = useNow()
  const [from, setFrom] = useState(() => addDays(startOfDay(new Date()), -14))
  const [showClosed, setShowClosed] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)

  // 처음 열면 오늘이 왼쪽에서 조금 떨어진 위치에 오도록 스크롤
  useEffect(() => {
    scroller.current?.scrollTo({ left: 10 * DAY_W })
  }, [])

  const days = Array.from({ length: SPAN }, (_, i) => addDays(from, i))
  const x = (d: Date) => (differenceInMinutes(d, from) / 1440) * DAY_W
  const width = SPAN * DAY_W

  const lanes: Lane[] = []
  const apps = db.applications.filter((a) => showClosed || (a.status !== 'rejected' && a.status !== 'withdrawn'))
  for (const app of apps) {
    const appSchedules = db.schedules.filter((s) => s.applicationId === app.id)
    lanes.push({
      key: app.id,
      group: true,
      label: (
        <>
          <span className="ellipsis grow">{app.company}</span>
          <span className="faint ellipsis" style={{ fontSize: 11.5, fontWeight: 400, maxWidth: 90 }}>
            {app.position}
          </span>
        </>
      ),
      onClick: () => openDrawer({ kind: 'app', appId: app.id }),
      items: appSchedules,
    })
    const stages = db.stages.filter((s) => s.applicationId === app.id).sort((a, b) => a.order - b.order)
    for (const st of stages) {
      lanes.push({
        key: st.id,
        label: (
          <>
            <span className="faint" style={{ fontSize: 11, width: 30, flexShrink: 0 }}>
              {CATEGORY_LABEL[st.category]}
            </span>
            <span className="ellipsis grow">{st.name}</span>
            <ResultBadge result={st.result} />
          </>
        ),
        onClick: () => openDrawer({ kind: 'app', appId: app.id, stageId: st.id }),
        items: appSchedules.filter((s) => s.stageId === st.id),
      })
    }
  }
  const personal = db.schedules.filter((s) => !s.applicationId)
  if (personal.length) {
    lanes.push({ key: 'personal', group: true, label: <span className="grow">개인 일정</span>, items: personal })
  }

  return (
    <>
      <div className="cal-head">
        <span className="cal-title tabular">
          {format(from, 'M월 d일')} – {format(addDays(from, SPAN - 1), 'M월 d일')}
        </span>
        <button className="icon-btn" onClick={() => setFrom(addDays(from, -14))}>
          <ChevronLeft size={16} />
        </button>
        <button className="btn sm outline" onClick={() => (setFrom(addDays(startOfDay(new Date()), -14)), scroller.current?.scrollTo({ left: 10 * DAY_W }))}>
          오늘
        </button>
        <button className="icon-btn" onClick={() => setFrom(addDays(from, 14))}>
          <ChevronRight size={16} />
        </button>
        <div className="legend">
          <span>▬ 기간형</span>
          <span>◆ 시점형</span>
          <span>◇ 준비</span>
          <span>│ 오늘</span>
        </div>
        <label className="row" style={{ fontSize: 13, color: 'var(--text-2)', cursor: 'pointer' }}>
          <input type="checkbox" checked={showClosed} onChange={(e) => setShowClosed(e.target.checked)} /> 종료된 지원 포함
        </label>
      </div>

      <div className="tl">
        <div className="tl-left">
          <div className="tl-head">기업 · 전형</div>
          {lanes.map((l) => (
            <div key={l.key} className={`tl-row ${l.group ? 'group' : 'sub'}`} onClick={l.onClick}>
              {l.label}
            </div>
          ))}
        </div>

        <div className="tl-right" ref={scroller}>
          <div style={{ width, position: 'relative' }}>
            <div className="tl-days">
              {days.map((d, i) => (
                <div key={i} className={`tl-day${d.getDay() === 1 ? ' wk' : ''}${isToday(d) ? ' today' : ''}`} style={{ width: DAY_W }}>
                  <span className="m">{i === 0 || d.getDate() === 1 ? format(d, 'M월') : ''}</span>
                  {format(d, 'd')}
                </div>
              ))}
            </div>
            <div className="tl-grid">
              {days.map((d, i) => (
                <div key={i} className={`tl-col${d.getDay() === 0 || d.getDay() === 6 ? ' weekend' : ''}${d.getDay() === 1 ? ' mon' : ''}`} style={{ width: DAY_W }} />
              ))}
            </div>
            {now >= from && now <= addDays(from, SPAN) && <div className="tl-today" style={{ left: x(now) }} />}

            {lanes.map((l) => (
              <div key={l.key} className={`tl-lane${l.group ? ' group' : ''}`}>
                {l.group ? <GroupSpan items={l.items} x={x} /> : null}
                {(!l.group || l.key === 'personal') && l.items.map((s) => <Item key={s.id} s={s} x={x} now={now} />)}
              </div>
            ))}
          </div>
        </div>
      </div>
      {lanes.length === 0 && <div className="empty">표시할 지원 내역이 없어요.</div>}
    </>
  )
}

// 지원 건 전체 기간(첫 일정 ~ 마지막 일정)을 옅은 막대로 표시
function GroupSpan({ items, x }: { items: Schedule[]; x: (d: Date) => number }) {
  if (items.length < 2) return null
  const a = Math.min(...items.map((s) => +startOf(s)))
  const b = Math.max(...items.map((s) => +endOf(s)))
  const left = x(new Date(a))
  const w = Math.max(x(new Date(b)) - left, 2)
  return <div className="tl-bar span" style={{ left, width: w }} />
}

function Item({ s, x, now }: { s: Schedule; x: (d: Date) => number; now: Date }) {
  const st = effectiveStatus(s, now)
  const done = st === 'done' || st === 'canceled'
  if (s.kind === 'range' && s.end) {
    const left = x(startOf(s))
    const w = Math.max(x(endOf(s)) - left, 10)
    return (
      <div className={`tl-bar${done ? ' done' : ''}`} style={{ left, width: w }} title={s.title} onClick={() => openSchedule(s.id)}>
        {s.title}
      </div>
    )
  }
  const cls = done ? 'done' : st === 'overdue' ? 'overdue' : s.type === 'task' ? 'task' : ''
  return (
    <div className={`tl-ms ${cls}`} style={{ left: x(startOf(s)) }} title={s.title} onClick={() => openSchedule(s.id)}>
      <span className="lbl">{s.title}</span>
    </div>
  )
}
