import { addMinutes, differenceInCalendarDays, differenceInMinutes, endOfDay, format, isSameDay, parseISO } from 'date-fns'
import { ko } from 'date-fns/locale'
import type { Application, DB, Schedule, Stage } from '../types'

export type EffectiveStatus = 'planned' | 'ongoing' | 'done' | 'canceled' | 'overdue'

export const startOf = (s: Schedule) => parseISO(s.start)

// 로컬 시각 문자열(yyyy-MM-ddTHH:mm)에 분을 더한다
export const shiftLocal = (v: string, minutes: number) => format(addMinutes(parseISO(v), minutes), "yyyy-MM-dd'T'HH:mm")

// 새 일정은 기간형이 기본이다. 종료는 시작 1시간 뒤.
export const DEFAULT_DURATION = 60

export function endOf(s: Schedule) {
  if (s.kind === 'range' && s.end) return parseISO(s.end)
  return s.allDay ? endOfDay(parseISO(s.start)) : parseISO(s.start)
}

// 놓치면 안 되는 기준 시각. 기간형 마감(접수 기간 등)은 끝나는 시각, 나머지는 시작 시각이다.
export function targetOf(s: Schedule) {
  if (s.kind === 'range' && s.type === 'deadline') return endOf(s)
  return s.allDay ? endOfDay(startOf(s)) : startOf(s)
}

// 메뉴바/정렬에서 쓰는 "다음에 일어날 시각". 진행 중인 기간형은 종료 시각을 본다.
export function pivotOf(s: Schedule, now: Date) {
  const start = startOf(s)
  if (s.kind === 'range' && start <= now) return endOf(s)
  return s.allDay ? endOfDay(start) : start
}

export function effectiveStatus(s: Schedule, now: Date): EffectiveStatus {
  if (s.status === 'done') return 'done'
  if (s.status === 'canceled') return 'canceled'
  if (endOf(s) < now) return 'overdue'
  if (s.kind === 'range' && startOf(s) <= now) return 'ongoing'
  return 'planned'
}

export const STATUS_LABEL: Record<EffectiveStatus, string> = {
  planned: '예정',
  ongoing: '진행 중',
  done: '완료',
  canceled: '취소',
  overdue: '확인 필요',
}

export interface Ctx {
  app: Application | null
  stage: Stage | null
}

export function ctxOf(db: DB, s: Schedule): Ctx {
  return {
    app: db.applications.find((a) => a.id === s.applicationId) ?? null,
    stage: db.stages.find((x) => x.id === s.stageId) ?? null,
  }
}

export function displayTitle(db: DB, s: Schedule) {
  const { app } = ctxOf(db, s)
  if (!app || s.title.includes(app.company)) return s.title
  return `${app.company} ${s.title}`
}

// 종료된 지원(불합격/철회)의 일정은 메뉴바·알림 대상에서 뺀다.
function isLive(db: DB, s: Schedule) {
  const app = db.applications.find((a) => a.id === s.applicationId)
  return !app || app.status === 'active' || app.status === 'hold' || app.status === 'offer'
}

export function liveSchedules(db: DB) {
  return db.schedules.filter((s) => s.status === 'planned' && isLive(db, s))
}

export function overdueSchedules(db: DB, now: Date) {
  return liveSchedules(db)
    .filter((s) => effectiveStatus(s, now) === 'overdue')
    .sort((a, b) => +endOf(a) - +endOf(b))
}

export function upcomingSchedules(db: DB, now: Date) {
  return liveSchedules(db)
    .filter((s) => effectiveStatus(s, now) !== 'overdue')
    .sort((a, b) => +pivotOf(a, now) - +pivotOf(b, now))
}

// 메뉴바 우선순위: 가장 가까운 미완료 필수 일정 → 없으면 가장 가까운 아무 일정.
// 기한 초과 항목은 다음 일정을 가리지 않도록 별도 경고 카운트로만 노출한다.
export function nextSchedule(db: DB, now: Date) {
  const upcoming = upcomingSchedules(db, now)
  return upcoming.find((s) => s.required) ?? upcoming[0] ?? null
}

// 메뉴바 남은 시간 표기 규칙
export function relativeLabel(s: Schedule, now: Date) {
  if (effectiveStatus(s, now) === 'overdue') return '마감 확인 필요'
  const pivot = pivotOf(s, now)
  const ongoing = s.kind === 'range' && startOf(s) <= now
  const prefix = ongoing ? '마감 ' : ''
  const mins = differenceInMinutes(pivot, now)
  const days = differenceInCalendarDays(pivot, now)
  if (days >= 2) return `${prefix}D-${days}`
  if (days === 1) return `${prefix}내일`
  if (s.allDay && !ongoing) return '오늘'
  if (mins < 1) return ongoing ? '곧 마감' : '지금'
  if (mins < 60) return `${prefix}${mins}분 후`
  return `${prefix}${Math.floor(mins / 60)}시간 후`
}

export function timeLabel(s: Schedule) {
  const start = startOf(s)
  if (s.kind === 'range' && s.end) {
    const end = parseISO(s.end)
    const f = (d: Date) => format(d, s.allDay ? 'M/d' : 'M/d HH:mm')
    return `${f(start)} – ${isSameDay(start, end) && !s.allDay ? format(end, 'HH:mm') : f(end)}`
  }
  return format(start, s.allDay ? 'M월 d일 (EEE) 종일' : 'M월 d일 (EEE) HH:mm', { locale: ko })
}

// 메뉴바 "언제" 표기. 남은 시간과 실제 시각을 항상 함께 보여 준다(종일 일정은 날짜까지만).
//   오늘 14:00 · 3시간 후 / 내일 14:00 / D-3 · 10/28(화) 14:00 / 마감 내일 18:00
export function whenLabel(s: Schedule, now: Date) {
  const rel = relativeLabel(s, now)
  if (effectiveStatus(s, now) === 'overdue') return rel
  const pivot = pivotOf(s, now)
  const days = differenceInCalendarDays(pivot, now)
  const clock = s.allDay ? '' : ' ' + format(pivot, 'HH:mm')
  if (days >= 2) return `${rel} · ${format(pivot, 'M/d(EEE)', { locale: ko })}${clock}`
  if (days === 1 || s.allDay) return rel + clock
  return `오늘${clock} · ${rel}`
}

export function clockLabel(s: Schedule, day?: Date) {
  if (s.allDay) return '종일'
  if (s.kind === 'range' && s.end && day) {
    const start = startOf(s)
    const end = parseISO(s.end)
    if (!isSameDay(start, day) && isSameDay(end, day)) return `~${format(end, 'HH:mm')}`
    if (!isSameDay(start, day)) return '진행'
  }
  return format(startOf(s), 'HH:mm')
}

// 해당 날짜의 일정. 기간형은 시작일과 종료일에만 잡아 매일 반복되어 보이지 않게 한다.
export function schedulesOn(db: DB, day: Date) {
  return db.schedules
    .filter((s) => {
      if (s.kind === 'range' && s.end) return isSameDay(startOf(s), day) || isSameDay(parseISO(s.end), day)
      return isSameDay(startOf(s), day)
    })
    .sort((a, b) => +startOf(a) - +startOf(b))
}

// 테이블 "다음 일정" 컬럼: 해당 지원 건의 가장 가까운 미완료 일정
export function nextForApplication(db: DB, applicationId: string, now: Date) {
  const list = db.schedules.filter((s) => s.applicationId === applicationId && s.status === 'planned')
  const overdue = list.filter((s) => effectiveStatus(s, now) === 'overdue')
  if (overdue.length) return overdue.sort((a, b) => +endOf(a) - +endOf(b))[0]
  return list.sort((a, b) => +pivotOf(a, now) - +pivotOf(b, now))[0] ?? null
}
