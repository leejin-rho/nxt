import { useState } from 'react'
import { AlertCircle, Plus } from 'lucide-react'
import { addDays, differenceInCalendarDays, format, isSameDay, startOfDay } from 'date-fns'
import { ko } from 'date-fns/locale'
import type { DB, Schedule } from '../types'
import { updateSchedule, useDB } from '../lib/store'
import { openDrawer, openSchedule, setView } from '../lib/ui'
import { useNow } from '../lib/useNow'
import {
  clockLabel,
  ctxOf,
  displayTitle,
  effectiveStatus,
  nextForApplication,
  nextSchedule,
  overdueSchedules,
  pivotOf,
  relativeLabel,
  schedulesOn,
  timeLabel,
  upcomingSchedules,
} from '../lib/schedule'
import { Check, Mark, ResultBadge, StatusBadge } from '../components/ui'
import { NewScheduleModal } from '../components/Modals'

export function Dashboard() {
  const db = useDB()
  const now = useNow()
  const [adding, setAdding] = useState(false)
  const today = startOfDay(now)
  const next = nextSchedule(db, now)
  const overdue = overdueSchedules(db, now)
  const upcoming = upcomingSchedules(db, now)
  const week = upcoming.filter((s) => {
    const d = differenceInCalendarDays(pivotOf(s, now), today)
    return d >= 2 && d <= 7
  })
  const active = db.applications.filter((a) => a.status === 'active')
  const passed = db.stages.filter((s) => s.result === 'pass' && active.some((a) => a.id === s.applicationId)).length
  const inWeek = upcoming.filter((s) => differenceInCalendarDays(pivotOf(s, now), today) <= 7).length

  return (
    <div className="page">
      <h1 className="page-title">{format(now, 'M월 d일 EEEE', { locale: ko })}</h1>
      <p className="page-sub">오늘 챙겨야 할 일정부터 확인하세요.</p>

      {next ? (
        <div className="hero" onClick={() => openSchedule(next.id)}>
          <span className="when tabular">{relativeLabel(next, now)}</span>
          <div className="grow">
            <div className="faint" style={{ fontSize: 12, fontWeight: 600 }}>
              다음 일정
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.01em' }}>{displayTitle(db, next)}</div>
            <div className="muted tabular" style={{ fontSize: 13 }}>
              {timeLabel(next)}
              {ctxOf(db, next).stage && ` · ${ctxOf(db, next).stage!.name}`}
            </div>
          </div>
          <Mark type={next.type} />
        </div>
      ) : (
        <div className="hero" style={{ cursor: 'default' }}>
          <div className="muted">예정된 일정이 없어요. 지원 현황에서 전형 일정을 추가해 보세요.</div>
        </div>
      )}

      <div className="stats">
        <Stat n={active.length} l="진행 중인 지원" onClick={() => setView('table')} />
        <Stat n={inWeek} l="7일 내 일정" onClick={() => setView('calendar')} />
        <Stat n={passed} l="통과한 전형" onClick={() => setView('timeline')} />
        <Stat n={overdue.length} l="확인 필요" strong={overdue.length > 0} />
      </div>

      {overdue.length > 0 && (
        <div className="section">
          <div className="section-head">
            <AlertCircle size={16} />
            <span className="h2 grow">확인이 필요한 일정</span>
            <span className="muted" style={{ fontSize: 12.5 }}>
              시간이 지났지만 완료 표시가 없어요
            </span>
          </div>
          {overdue.map((s) => (
            <Item key={s.id} db={db} s={s} now={now} />
          ))}
        </div>
      )}

      <div className="grid2">
        <DayList title="오늘" db={db} day={today} now={now} onAdd={() => setAdding(true)} />
        <DayList title="내일" db={db} day={addDays(today, 1)} now={now} />
      </div>

      <div className="section">
        <div className="section-head">
          <span className="h2 grow">다가오는 7일</span>
        </div>
        {week.length === 0 ? <div className="empty">이번 주 남은 일정이 없어요.</div> : week.map((s) => <Item key={s.id} db={db} s={s} now={now} showDate />)}
      </div>

      <div className="section">
        <div className="section-head">
          <span className="h2 grow">진행 중인 지원</span>
          <button className="btn sm" onClick={() => setView('table')}>
            전체 보기
          </button>
        </div>
        {active.length === 0 && <div className="empty">진행 중인 지원이 없어요.</div>}
        {active.map((a) => {
          const stages = db.stages.filter((s) => s.applicationId === a.id).sort((x, y) => x.order - y.order)
          const current = stages.find((s) => s.result === 'pending' || s.result === 'progress')
          const done = stages.filter((s) => s.result === 'pass' || s.result === 'skip').length
          const n = nextForApplication(db, a.id, now)
          return (
            <div key={a.id} className="list-item" onClick={() => openDrawer({ kind: 'app', appId: a.id, stageId: current?.id })}>
              <span className="avatar">{a.company.slice(0, 1)}</span>
              <div className="grow">
                <div style={{ fontWeight: 600 }}>
                  {a.company} <span className="muted" style={{ fontWeight: 400, fontSize: 12.5 }}>{a.position}</span>
                </div>
                <div className="muted" style={{ fontSize: 12.5 }}>
                  {current ? `${current.name} 단계` : '모든 전형 완료'} · {done}/{stages.length} 통과
                  {n && ` · 다음: ${n.title} (${relativeLabel(n, now)})`}
                </div>
              </div>
              {current && <ResultBadge result={current.result} />}
            </div>
          )
        })}
      </div>

      {adding && <NewScheduleModal date={format(today, 'yyyy-MM-dd')} onClose={() => setAdding(false)} />}
    </div>
  )
}

function Stat({ n, l, onClick, strong }: { n: number; l: string; onClick?: () => void; strong?: boolean }) {
  return (
    <div className="stat" style={{ cursor: onClick ? 'pointer' : undefined, borderColor: strong ? 'var(--ink)' : undefined }} onClick={onClick}>
      <div className="n tabular">{n}</div>
      <div className="l">{l}</div>
    </div>
  )
}

function DayList({ title, db, day, now, onAdd }: { title: string; db: DB; day: Date; now: Date; onAdd?: () => void }) {
  const list = schedulesOn(db, day).filter((s) => s.status !== 'canceled')
  return (
    <div className="section">
      <div className="section-head">
        <span className="h2 grow">
          {title} <span className="faint" style={{ fontWeight: 400, fontSize: 13 }}>{format(day, 'M/d (EEE)', { locale: ko })}</span>
        </span>
        {onAdd && (
          <button className="icon-btn" onClick={onAdd} title="일정 추가">
            <Plus size={15} />
          </button>
        )}
      </div>
      {list.length === 0 ? <div className="empty">일정 없음</div> : list.map((s) => <Item key={s.id} db={db} s={s} now={now} day={day} />)}
    </div>
  )
}

function Item({ db, s, now, day, showDate }: { db: DB; s: Schedule; now: Date; day?: Date; showDate?: boolean }) {
  const { stage } = ctxOf(db, s)
  const st = effectiveStatus(s, now)
  return (
    <div className="list-item" onClick={() => openSchedule(s.id)}>
      <Check on={s.status === 'done'} onChange={(v) => updateSchedule(s.id, { status: v ? 'done' : 'planned' })} title="완료 표시" />
      <span className="time tabular">
        {showDate || (day && !isSameDay(pivotOf(s, now), day) && st === 'overdue') ? format(pivotOf(s, now), 'M/d (EEE)', { locale: ko }) : clockLabel(s, day)}
      </span>
      <div className="grow">
        <div className="ellipsis" style={{ fontWeight: 500, textDecoration: s.status === 'done' ? 'line-through' : undefined, color: s.status === 'done' ? 'var(--text-3)' : undefined }}>
          {displayTitle(db, s)}
        </div>
        <div className="muted" style={{ fontSize: 12 }}>
          {stage ? stage.name : s.applicationId ? '전형 미지정' : '개인 일정'}
          {st !== 'done' && ` · ${relativeLabel(s, now)}`}
        </div>
      </div>
      <StatusBadge status={st} />
    </div>
  )
}
