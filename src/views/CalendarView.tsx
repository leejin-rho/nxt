import { useState } from 'react'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { ko } from 'date-fns/locale'
import type { DB, Schedule } from '../types'
import { useDB } from '../lib/store'
import { openSchedule } from '../lib/ui'
import { useNow } from '../lib/useNow'
import { clockLabel, ctxOf, displayTitle, effectiveStatus, schedulesOn } from '../lib/schedule'
import { Mark, Seg, StatusBadge } from '../components/ui'
import { NewScheduleModal } from '../components/Modals'

const MAX_PER_DAY = 4

function evClass(s: Schedule, now: Date) {
  const st = effectiveStatus(s, now)
  if (st === 'done' || st === 'canceled') return 'ev done'
  if (st === 'overdue') return 'ev overdue'
  return s.type === 'deadline' ? 'ev solid' : 'ev'
}

export function CalendarView() {
  const db = useDB()
  const now = useNow()
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const [mode, setMode] = useState<'month' | 'list'>('month')
  const [selected, setSelected] = useState(() => new Date())
  const [adding, setAdding] = useState<string | null>(null)

  const gridStart = startOfWeek(startOfMonth(month))
  const gridEnd = endOfWeek(endOfMonth(month))
  const days: Date[] = []
  for (let d = gridStart; d <= gridEnd; d = addDays(d, 1)) days.push(d)

  return (
    <>
      <div className="cal-head">
        <span className="cal-title tabular">{format(month, 'yyyy년 M월')}</span>
        <button className="icon-btn" onClick={() => setMonth(addMonths(month, -1))}>
          <ChevronLeft size={16} />
        </button>
        <button className="btn sm outline" onClick={() => (setMonth(startOfMonth(new Date())), setSelected(new Date()))}>
          오늘
        </button>
        <button className="icon-btn" onClick={() => setMonth(addMonths(month, 1))}>
          <ChevronRight size={16} />
        </button>
        <div className="legend">
          <span><Mark type="deadline" /> 마감·응시</span>
          <span><Mark type="event" /> 면접·참석</span>
          <span><Mark type="result" /> 결과 발표</span>
          <span><Mark type="task" /> 준비</span>
        </div>
        <Seg
          value={mode}
          onChange={setMode}
          options={[
            { value: 'month', label: '월' },
            { value: 'list', label: '목록' },
          ]}
        />
        <button className="btn primary" onClick={() => setAdding(format(selected, 'yyyy-MM-dd'))}>
          <Plus size={14} /> 일정
        </button>
      </div>

      {mode === 'month' ? (
        <div className="cal">
          {['일', '월', '화', '수', '목', '금', '토'].map((d) => (
            <div key={d} className="cal-dow">
              {d}
            </div>
          ))}
          {days.map((day) => {
            const list = schedulesOn(db, day)
            const extra = list.length - MAX_PER_DAY
            return (
              <div
                key={day.toISOString()}
                className={`cal-day${isSameMonth(day, month) ? '' : ' out'}${isToday(day) ? ' today' : ''}`}
                style={isSameDay(day, selected) ? { boxShadow: 'inset 0 0 0 1.5px var(--ink)' } : undefined}
                onClick={() => setSelected(day)}
                onDoubleClick={() => setAdding(format(day, 'yyyy-MM-dd'))}
              >
                <button
                  className="icon-btn cal-plus"
                  title="일정 추가"
                  onClick={(e) => {
                    e.stopPropagation()
                    setAdding(format(day, 'yyyy-MM-dd'))
                  }}
                >
                  <Plus size={13} />
                </button>
                <span className="cal-num tabular">{format(day, 'd')}</span>
                {list.slice(0, MAX_PER_DAY).map((s) => (
                  <button
                    key={s.id}
                    className={evClass(s, now)}
                    title={`${displayTitle(db, s)}`}
                    onClick={(e) => {
                      e.stopPropagation()
                      openSchedule(s.id)
                    }}
                  >
                    <span className="t tabular">{clockLabel(s, day)}</span>
                    <span className="ellipsis">{displayTitle(db, s)}</span>
                  </button>
                ))}
                {extra > 0 && <span className="cal-more">+{extra}개 더</span>}
              </div>
            )
          })}
        </div>
      ) : (
        <MonthList db={db} month={month} now={now} />
      )}

      {mode === 'month' && <DayPanel db={db} day={selected} now={now} onAdd={() => setAdding(format(selected, 'yyyy-MM-dd'))} />}
      {adding && <NewScheduleModal date={adding} onClose={() => setAdding(null)} />}
    </>
  )
}

function Row({ db, s, now, day }: { db: DB; s: Schedule; now: Date; day?: Date }) {
  const { stage } = ctxOf(db, s)
  return (
    <div className="list-item" onClick={() => openSchedule(s.id)}>
      <span className="time tabular">{clockLabel(s, day)}</span>
      <Mark type={s.type} />
      <div className="grow">
        <div className="ellipsis" style={{ fontWeight: 500, textDecoration: s.status === 'done' ? 'line-through' : undefined }}>
          {displayTitle(db, s)}
        </div>
        <div className="muted" style={{ fontSize: 12 }}>
          {stage ? stage.name : s.applicationId ? '전형 미지정' : '개인 일정'}
        </div>
      </div>
      <StatusBadge status={effectiveStatus(s, now)} />
    </div>
  )
}

function DayPanel({ db, day, now, onAdd }: { db: DB; day: Date; now: Date; onAdd: () => void }) {
  const list = schedulesOn(db, day)
  return (
    <div className="section" style={{ marginTop: 20 }}>
      <div className="section-head">
        <span className="h2 grow">{format(day, 'M월 d일 EEEE', { locale: ko })}</span>
        <button className="btn sm" onClick={onAdd}>
          <Plus size={13} /> 일정 추가
        </button>
      </div>
      {list.length === 0 ? <div className="empty">이 날은 일정이 없어요.</div> : list.map((s) => <Row key={s.id} db={db} s={s} now={now} day={day} />)}
    </div>
  )
}

function MonthList({ db, month, now }: { db: DB; month: Date; now: Date }) {
  const days: Date[] = []
  for (let d = startOfMonth(month); d <= endOfMonth(month); d = addDays(d, 1)) days.push(d)
  const groups = days.map((d) => ({ d, list: schedulesOn(db, d) })).filter((g) => g.list.length)
  if (!groups.length) return <div className="empty">이번 달 일정이 없어요.</div>
  return (
    <div>
      {groups.map(({ d, list }) => (
        <div key={d.toISOString()} className="section" style={{ marginTop: 18 }}>
          <div className="section-head">
            <span className="h2">{format(d, 'M월 d일 (EEE)', { locale: ko })}</span>
            {isToday(d) && <span className="badge overdue">오늘</span>}
          </div>
          {list.map((s) => (
            <Row key={s.id} db={db} s={s} now={now} day={d} />
          ))}
        </div>
      ))}
    </div>
  )
}
